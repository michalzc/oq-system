import assert from 'node:assert/strict';
import {
  applyConfirmation,
  confirmationAllowed,
  PENDING_APPLICATION_FLAG,
  recoverPendingApplication,
} from '../src/module/utils/apply-transaction.js';

const newEffect = (id, name = 'Applied') => ({
  _id: id,
  name,
  img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
  description: '<p>Applied rules.</p>',
  disabled: false,
  system: {
    sourceName: 'Spell (Caster)',
    changes: [],
    applied: {
      templateKey: `Item.spell000000001.ActiveEffect.${id}`,
      sourceName: 'Spell',
      sourceUuid: 'Item.spell000000001',
      sourceType: 'spell',
      messageId: 'message000000001',
      applicationId: 'application00001',
      magnitude: 1,
      duration: { clock: 'none' },
      start: { worldTime: 0 },
    },
  },
});

const oldEffect = (id, name = 'Old') => ({
  _id: id,
  name,
  img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
  description: '<p>Old rules.</p>',
  disabled: false,
  transfer: false,
  system: {
    sourceName: 'Old (Caster)',
    changes: [],
    applied: {
      templateKey: `Item.old0000000001.ActiveEffect.${id}`,
      sourceName: 'Old',
      sourceUuid: 'Item.old0000000001',
      sourceType: 'spell',
      messageId: 'message000000000',
      applicationId: 'application00000',
      magnitude: 1,
      duration: { clock: 'none' },
      start: { worldTime: 0 },
    },
  },
});

const receipt = (effectId, applicationId = 'application00001') => ({
  applicationId,
  messageId: 'message000000001',
  templateKey: `Item.spell000000001.ActiveEffect.${effectId}`,
  sourceName: 'Spell',
  confirmedTime: 100,
});

function makeState({ effects = [], receipts = {} } = {}) {
  return { effects: structuredClone(effects), receipts: structuredClone(receipts), pending: undefined, calls: [] };
}

function makePort(state, { fail = {}, partial = {}, after = {}, deleteTime = 1000 } = {}) {
  const counts = {};
  const ruleMatches = (name, count, args) => {
    const rule = fail[name];
    if (!rule) return false;
    if (rule === true) return true;
    if (typeof rule === 'number') return rule === count;
    if (typeof rule === 'function') return Boolean(rule({ count, args, state }));
    return false;
  };
  const begin = (name, args) => {
    const count = (counts[name] = (counts[name] ?? 0) + 1);
    state.calls.push({ name, args: structuredClone(args ?? null), count });
    if (ruleMatches(name, count, args)) throw new Error(`${name} failed on call ${count}`);
    return count;
  };
  const done = async (name) => {
    if (after[name]) await after[name]({ state });
  };
  return {
    pending: () => (state.pending === undefined ? undefined : structuredClone(state.pending)),
    effects: () => structuredClone(state.effects),
    receipts: () => structuredClone(state.receipts),
    async writePending(record) {
      const count = begin('writePending', record);
      state.pending = structuredClone(record);
      await done('writePending', count);
    },
    async clearPending() {
      const count = begin('clearPending');
      delete state.pending;
      await done('clearPending', count);
    },
    async createEffects(effects) {
      const count = begin('createEffects', effects);
      const partialRule = partial.createEffects;
      const create = partialRule?.call === count ? effects.slice(0, partialRule.after) : effects;
      state.effects.push(...structuredClone(create));
      await done('createEffects', count);
      if (partialRule?.call === count) throw new Error(`createEffects partial failure on call ${count}`);
    },
    async deleteEffects(ids) {
      const count = begin('deleteEffects', ids);
      const partialRule = partial.deleteEffects;
      const deleteIds = partialRule?.call === count ? ids.slice(0, partialRule.after) : ids;
      state.effects = state.effects.filter((effect) => !deleteIds.includes(effect._id));
      for (const id of deleteIds) {
        const stored = state.receipts[id];
        if (stored && (stored.endedTime ?? null) === null) {
          state.receipts[id] = { ...stored, endedTime: deleteTime };
        }
      }
      await done('deleteEffects', count);
      if (partialRule?.call === count) throw new Error(`deleteEffects partial failure on call ${count}`);
    },
    async updateReceipts(changes) {
      const count = begin('updateReceipts', changes);
      for (const [id, value] of Object.entries(changes)) {
        if (value === null) delete state.receipts[id];
        else state.receipts[id] = structuredClone(value);
      }
      await done('updateReceipts', count);
    },
  };
}

const callNames = (state) => state.calls.map(({ name }) => name);

describe('apply-transaction', function () {
  describe('confirmationAllowed', function () {
    it('requires readiness, the same session and GM or owner role', function () {
      const allowed = { ready: true, userId: 'user1', expectedUserId: 'user1', isGM: false, isOwner: true };
      assert.strictEqual(confirmationAllowed(allowed), true);
      assert.strictEqual(confirmationAllowed({ ...allowed, isGM: true, isOwner: false }), true);
      assert.strictEqual(confirmationAllowed({ ...allowed, ready: false }), false);
      assert.strictEqual(confirmationAllowed({ ...allowed, userId: 'user2' }), false);
      assert.strictEqual(confirmationAllowed({ ...allowed, userId: undefined }), false);
      assert.strictEqual(confirmationAllowed({ ...allowed, isOwner: false }), false);
    });
  });

  describe('applyConfirmation', function () {
    const old = oldEffect('oldEffect0000001');
    const oldReceipt = receipt('oldEffect0000001', 'application00000');
    const newEffects = [newEffect('newEffect0000001'), newEffect('newEffect0000002')];
    const newReceipts = Object.fromEntries(newEffects.map((effect) => [effect._id, receipt(effect._id)]));

    it('writes pending, creates effects and receipts, ends old effects and clears pending', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      const port = makePort(state);
      let guardCalls = 0;
      const result = await applyConfirmation({
        port,
        guard: () => {
          guardCalls++;
          return true;
        },
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });

      assert.deepEqual(result, { status: 'applied' });
      assert.deepEqual(state.effects.map(({ _id }) => _id).sort(), ['newEffect0000001', 'newEffect0000002']);
      assert.deepEqual(Object.keys(state.receipts).sort(), [
        'newEffect0000001',
        'newEffect0000002',
        'oldEffect0000001',
      ]);
      assert.equal(state.receipts.oldEffect0000001.endedTime, 1000);
      assert.equal(state.pending, undefined);
      assert.deepEqual(callNames(state), [
        'writePending',
        'createEffects',
        'updateReceipts',
        'deleteEffects',
        'clearPending',
      ]);
      assert.equal(guardCalls, 5);
      assert.equal(state.calls[0].args.version, 1);
      assert.equal(state.calls[0].args.applicationId, 'application00001');
      assert.equal(PENDING_APPLICATION_FLAG, 'pendingApplication');
    });

    it('rolls back created effects and receipts when receipt persistence fails partway through', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      const port = makePort(state, { fail: { updateReceipts: 1 } });
      const result = await applyConfirmation({
        port,
        guard: () => true,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });

      assert.equal(result.status, 'failed');
      assert.equal(result.pending, false);
      assert.deepEqual(state.effects, [old]);
      assert.deepEqual(state.receipts, { [old._id]: oldReceipt });
      assert.equal(state.pending, undefined);
      assert.ok(
        !state.calls.some(({ name, args }) => name === 'createEffects' && args.some(({ _id }) => _id === old._id)),
        'old effect was recreated although it was never displaced',
      );
      assert.ok(
        !state.calls.some(({ name, args }) => name === 'deleteEffects' && args.includes(old._id)),
        'old effect was deleted although creation/receipts failed before deletion',
      );
    });

    it('cleans up a partial creation and leaves the old effect untouched', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      const port = makePort(state, { partial: { createEffects: { call: 1, after: 1 } } });
      const result = await applyConfirmation({
        port,
        guard: () => true,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });

      assert.equal(result.status, 'failed');
      assert.equal(result.pending, false);
      assert.deepEqual(state.effects, [old]);
      assert.deepEqual(state.receipts, { [old._id]: oldReceipt });
      assert.equal(state.pending, undefined);
      assert.deepEqual(
        state.calls.filter(({ name }) => name === 'deleteEffects').map(({ args }) => args),
        [['newEffect0000001']],
      );
    });

    it('restores only the displaced old effect and recovers a failed restoration after reload', async function () {
      const second = oldEffect('oldEffect0000002', 'Second');
      const secondReceipt = receipt('oldEffect0000002', 'application00000');
      const state = makeState({
        effects: [old, second],
        receipts: { [old._id]: oldReceipt, [second._id]: secondReceipt },
      });
      const port = makePort(state, {
        partial: { deleteEffects: { call: 1, after: 1 } },
        fail: { createEffects: 2 },
      });
      const result = await applyConfirmation({
        port,
        guard: () => true,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id, second._id],
      });

      assert.equal(result.status, 'failed');
      assert.equal(result.pending, true);
      assert.ok(state.pending);
      // oldEffect0000001 was restored first, failed, so oldEffect0000002 stays untouched and no new effects remain.
      assert.deepEqual(
        state.effects.map(({ _id }) => _id),
        [second._id],
      );
      assert.equal(state.receipts[second._id].endedTime, undefined);
      assert.ok(!state.receipts.newEffect0000001);
      assert.ok(!state.receipts.newEffect0000002);

      // A reload keeps the persisted world state and pending record, while the temporary failure is gone.
      const reloadedState = {
        effects: structuredClone(state.effects),
        receipts: structuredClone(state.receipts),
        pending: structuredClone(state.pending),
        calls: [],
      };
      const reloadedPort = makePort(reloadedState);
      const recovery = await recoverPendingApplication({ port: reloadedPort, guard: () => true });

      assert.equal(recovery.status, 'cleared');
      assert.equal(recovery.completed, false);
      assert.deepEqual(reloadedState.effects.map(({ _id }) => _id).sort(), [old._id, second._id]);
      assert.deepEqual(
        [...reloadedState.effects].sort((a, b) => a._id.localeCompare(b._id)),
        [old, second],
      );
      assert.deepEqual(reloadedState.receipts, {
        [old._id]: oldReceipt,
        [second._id]: secondReceipt,
      });
      assert.equal(reloadedState.pending, undefined);
      assert.deepEqual(
        reloadedState.calls
          .filter(({ name }) => name === 'createEffects')
          .map(({ args }) => args.map(({ _id }) => _id)),
        [[old._id]],
      );
      assert.deepEqual(await recoverPendingApplication({ port: reloadedPort, guard: () => true }), {
        status: 'none',
      });
    });

    it('stops before the next write when the session changes mid-operation and recovers later', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      let sessionOpen = true;
      const port = makePort(state, {
        after: {
          createEffects: () => {
            sessionOpen = false;
          },
        },
      });
      const guard = () => sessionOpen;
      const result = await applyConfirmation({
        port,
        guard,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });

      assert.equal(result.status, 'failed');
      assert.equal(result.pending, true);
      assert.ok(state.pending);
      assert.deepEqual(callNames(state), ['writePending', 'createEffects']);
      assert.ok(!state.receipts.newEffect0000001);
      assert.equal(state.receipts[old._id].endedTime, undefined);

      sessionOpen = true;
      const recovery = await recoverPendingApplication({ port, guard });
      assert.equal(recovery.status, 'cleared');
      assert.equal(recovery.completed, false);
      assert.deepEqual(state.effects, [old]);
      assert.deepEqual(state.receipts, { [old._id]: oldReceipt });
      assert.equal(state.pending, undefined);
      assert.ok(!state.calls.some(({ name, args }) => name === 'deleteEffects' && args.includes(old._id)));
    });

    it('clears a completed transaction on recovery when the session changes before clearing pending', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      let sessionOpen = true;
      const port = makePort(state, {
        after: {
          deleteEffects: () => {
            sessionOpen = false;
          },
        },
      });
      const result = await applyConfirmation({
        port,
        guard: () => sessionOpen,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });

      assert.equal(result.status, 'failed');
      assert.equal(result.pending, true);
      assert.ok(state.pending);
      assert.deepEqual(callNames(state), ['writePending', 'createEffects', 'updateReceipts', 'deleteEffects']);

      sessionOpen = true;
      const recovery = await recoverPendingApplication({ port, guard: () => sessionOpen });
      assert.equal(recovery.status, 'cleared');
      assert.equal(recovery.completed, true);
      assert.equal(state.pending, undefined);
      assert.deepEqual(state.effects.map(({ _id }) => _id).sort(), ['newEffect0000001', 'newEffect0000002']);
      assert.deepEqual(state.receipts.newEffect0000001, receipt('newEffect0000001'));
      assert.equal(state.receipts.newEffect0000002.messageId, 'message000000001');
    });

    it('recovers an already persisted pending record before starting a new confirmation', async function () {
      const state = makeState({ effects: [old], receipts: { [old._id]: oldReceipt } });
      const port = makePort(state);
      const first = await applyConfirmation({
        port,
        guard: () => true,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        endIds: [old._id],
      });
      assert.equal(first.status, 'applied');
      // Simulate a stale pending record left over from an interrupted write, with no new state.
      state.pending = {
        version: 1,
        applicationId: 'application00001',
        messageId: 'message000000001',
        effects: newEffects,
        receipts: newReceipts,
        displaced: [old],
        previousReceipts: { [old._id]: oldReceipt },
      };
      const another = newEffect('newEffect0000003', 'Another');
      const anotherReceipt = receipt('newEffect0000003', 'application00002');
      const result = await applyConfirmation({
        port,
        guard: () => true,
        applicationId: 'application00002',
        messageId: 'message000000002',
        effects: [another],
        receipts: { [another._id]: anotherReceipt },
      });
      assert.equal(result.status, 'applied');
      assert.equal(state.pending, undefined);
    });
  });
});
