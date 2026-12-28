import { receiptsToAdd, writeOutcome } from './applied-effects.js';

/**
 * The actor flag key holding a confirmation whose writes are still in progress or need recovery.
 */
export const PENDING_APPLICATION_FLAG = 'pendingApplication';

const PENDING_VERSION = 1;

const effectId = (effect) => effect.id ?? effect._id;

/**
 * Whether the current session may still write a confirmation: Foundry is ready, the same user session is active and
 * the user is still a GM or the recipient's owner.
 * @param {object} state
 * @param {boolean} state.ready
 * @param {string|undefined} state.userId
 * @param {string|undefined} state.expectedUserId
 * @param {boolean} state.isGM
 * @param {boolean} state.isOwner
 * @returns {boolean}
 */
export function confirmationAllowed({ ready, userId, expectedUserId, isGM, isOwner }) {
  return Boolean(ready && userId && userId === expectedUserId && (isGM || isOwner));
}

/**
 * The pending record to persist before a confirmation touches the recipient: the effects it creates with their
 * receipts, the effects it displaces and the receipts they had before. It is plain JSON data for an actor flag.
 * @param {object} confirmation
 * @param {string} confirmation.applicationId
 * @param {string} confirmation.messageId
 * @param {object[]} confirmation.effects the new effect creation data
 * @param {Object<string, object>} confirmation.receipts the new receipts, by effect id
 * @param {string[]} [confirmation.endIds] the old effects marked to end or replace
 * @param {object[]} [confirmation.effectsNow] the recipient's effects, as plain data
 * @param {Object<string, object>} [confirmation.receiptsNow] the recipient's receipts before the confirmation
 * @returns {object}
 */
export function pendingApplication({
  applicationId,
  messageId,
  effects,
  receipts,
  endIds = [],
  effectsNow = [],
  receiptsNow = {},
}) {
  const liveById = new Map(effectsNow.map((effect) => [effectId(effect), effect]));
  const displaced = endIds
    .map((id) => liveById.get(id))
    .filter(Boolean)
    .map((effect) => ({ ...structuredClone(effect), _id: effectId(effect) }));
  const newEffects = effects.map((effect) => ({ ...structuredClone(effect), _id: effect._id ?? effect.id }));
  const affectedIds = [...new Set([...newEffects.map(({ _id }) => _id), ...displaced.map(({ _id }) => _id)])];
  const previousReceipts = Object.fromEntries(
    affectedIds.map((id) => [id, receiptsNow[id] ? structuredClone(receiptsNow[id]) : null]),
  );
  return {
    version: PENDING_VERSION,
    applicationId,
    messageId,
    effects: newEffects,
    receipts: structuredClone(receipts),
    displaced,
    previousReceipts,
  };
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * What recovery does with a pending confirmation, from the recipient's current state. A confirmation whose effects all
 * exist, whose receipts are stored and whose displaced effects are gone is complete; recovery only clears its pending
 * record. Otherwise recovery rolls the recipient back: remove its new receipts and effects, restore only displaced
 * effects that are actually missing, and restore the receipts they had before.
 * @param {object} record a pending record
 * @param {object} state
 * @param {object[]} state.effectsNow the recipient's effects, as plain data
 * @param {Object<string, object>} state.receiptsNow the recipient's receipts
 * @returns {{complete: boolean, deleteEffectIds: string[], restoreEffects: object[],
 *   receiptChanges: Object<string, object|null>}}
 */
export function pendingRecovery(record, { effectsNow = [], receiptsNow = {} }) {
  const liveIds = new Set(effectsNow.map(effectId));
  const complete =
    record.effects.every(({ _id }) => liveIds.has(_id)) &&
    record.effects.every(({ _id }) => receiptsNow[_id]?.applicationId === record.applicationId) &&
    record.displaced.every(({ _id }) => !liveIds.has(_id));
  if (complete) return { complete: true, deleteEffectIds: [], restoreEffects: [], receiptChanges: {} };

  const deleteEffectIds = record.effects.map(({ _id }) => _id).filter((id) => liveIds.has(id));
  const restoreEffects = record.displaced
    .filter(({ _id }) => !liveIds.has(_id))
    .map((effect) => structuredClone(effect));
  const receiptChanges = {};
  for (const [id, previous] of Object.entries(record.previousReceipts ?? {})) {
    const current = receiptsNow[id] ?? null;
    if (previous === null) {
      if (current !== null) receiptChanges[id] = null;
    } else if (current === null || !sameJson(current, previous)) {
      receiptChanges[id] = structuredClone(previous);
    }
  }
  return { complete: false, deleteEffectIds, restoreEffects, receiptChanges };
}

function guardBlocked() {
  const error = new Error('The session changed before the write');
  error.guardBlocked = true;
  return error;
}

async function writeWithGuard(guard, operation) {
  if (!guard()) throw guardBlocked();
  await operation();
}

function hasRollbackActions(recovery) {
  return (
    recovery.deleteEffectIds.length > 0 ||
    recovery.restoreEffects.length > 0 ||
    Object.keys(recovery.receiptChanges).length > 0
  );
}

async function clearPending(port, guard) {
  await writeWithGuard(guard, () => port.clearPending());
  if (port.pending()) throw new Error('The pending application was not cleared');
}

/**
 * Recovers a recipient's pending confirmation after a failed or interrupted write. It is idempotent, checks the guard
 * before every write and keeps the pending record until recovery succeeds.
 * @param {object} options
 * @param {object} options.port the recipient's storage operations
 * @param {() => boolean} options.guard rechecked before every write
 * @returns {Promise<{status: 'none'|'blocked'|'failed'|'cleared', completed?: boolean, pending?: boolean,
 *   error?: Error}>}
 */
export async function recoverPendingApplication({ port, guard }) {
  const record = port.pending();
  if (!record) return { status: 'none' };
  if (!guard()) return { status: 'blocked', pending: true };
  try {
    const actions = pendingRecovery(record, { effectsNow: port.effects(), receiptsNow: port.receipts() });
    if (actions.complete) {
      await clearPending(port, guard);
      return { status: 'cleared', completed: true };
    }
    if (Object.keys(actions.receiptChanges).length) {
      await writeWithGuard(guard, () => port.updateReceipts(actions.receiptChanges));
    }
    if (actions.deleteEffectIds.length) {
      await writeWithGuard(guard, () => port.deleteEffects(actions.deleteEffectIds));
      const liveIds = new Set(port.effects().map(effectId));
      if (actions.deleteEffectIds.some((id) => liveIds.has(id))) {
        throw new Error('Created applied effects were not removed');
      }
    }
    if (actions.restoreEffects.length) {
      await writeWithGuard(guard, () => port.createEffects(actions.restoreEffects));
      const liveIds = new Set(port.effects().map(effectId));
      if (actions.restoreEffects.some(({ _id }) => !liveIds.has(_id))) {
        throw new Error('Displaced effects were not restored');
      }
    }
    const remaining = pendingRecovery(record, { effectsNow: port.effects(), receiptsNow: port.receipts() });
    if (hasRollbackActions(remaining)) throw new Error('Pending application changes remain after recovery');
    await clearPending(port, guard);
    return { status: 'cleared', completed: false };
  } catch (error) {
    if (error?.guardBlocked) return { status: 'blocked', pending: true };
    return { status: 'failed', pending: true, error };
  }
}

/**
 * Applies one confirmation transactionally through the recipient's port. It persists a pending record before the first
 * change, rechecks the guard before every write, creates effects and receipts before ending displaced effects, and
 * clears the pending record only when all writes succeed. On any failure or lost guard it recovers through
 * `recoverPendingApplication`, leaving the pending record until recovery succeeds.
 * @param {object} options
 * @param {object} options.port the recipient's storage operations
 * @param {() => boolean} options.guard rechecked before every write
 * @param {string} options.applicationId
 * @param {string} options.messageId
 * @param {object[]} options.effects the new effect creation data
 * @param {Object<string, object>} options.receipts the new receipts, by effect id
 * @param {string[]} [options.endIds] the old effects marked to end or replace
 * @returns {Promise<{status: 'applied'|'failed', reason?: string, error?: Error, pending?: boolean,
 *   recovery?: object}>}
 */
export async function applyConfirmation({ port, guard, applicationId, messageId, effects, receipts, endIds = [] }) {
  if (port.pending()) {
    const recovered = await recoverPendingApplication({ port, guard });
    if (recovered.status !== 'cleared') {
      return { status: 'failed', reason: 'pending', pending: true, recovery: recovered };
    }
  }
  const record = pendingApplication({
    applicationId,
    messageId,
    effects,
    receipts,
    endIds,
    effectsNow: port.effects(),
    receiptsNow: port.receipts(),
  });
  try {
    await writeWithGuard(guard, () => port.writePending(record));
    await writeWithGuard(guard, () => port.createEffects(record.effects));
    const created = writeOutcome({
      plannedEffectIds: record.effects.map(({ _id }) => _id),
      effectIdsNow: port.effects().map(effectId),
    });
    if (created !== 'applied') throw new Error('Not all applied effects were created');
    const additions = receiptsToAdd(port.receipts(), record.receipts);
    if (Object.keys(additions).length) {
      await writeWithGuard(guard, () => port.updateReceipts(additions));
      const stored = port.receipts();
      if (record.effects.some(({ _id }) => !stored[_id])) throw new Error('Application receipts were not stored');
    }
    const liveIds = new Set(port.effects().map(effectId));
    const deleteIds = record.displaced.map(({ _id }) => _id).filter((id) => liveIds.has(id));
    if (deleteIds.length) {
      await writeWithGuard(guard, () => port.deleteEffects(deleteIds));
      const remainingIds = new Set(port.effects().map(effectId));
      if (deleteIds.some((id) => remainingIds.has(id))) throw new Error('Ended effects were not deleted');
    }
    await clearPending(port, guard);
    return { status: 'applied' };
  } catch (error) {
    const recovery = await recoverPendingApplication({ port, guard });
    return {
      status: 'failed',
      reason: error?.guardBlocked ? 'guard' : 'write',
      error,
      pending: recovery.status !== 'cleared',
      recovery,
    };
  }
}
