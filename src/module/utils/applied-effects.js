/**
 * Pure application logic over plain data: effect templates, cast snapshots, recipients and application plans. No
 * Foundry calls, so it is tested in plain Node. Dialogs, cards and hooks gather plain data, call it and perform the
 * writes it describes.
 *
 * A template is read as its plain effect fields (`_id`, `name`, `img`, `description`, `statuses`, `system`), so effect
 * documents' `toObject()` copies fit.
 */

import { isReadableValue, valueAtMagnitude } from './effect-calculations.js';
import { effectListEntry } from './effect-editing.js';
import { ACTOR_TARGETS } from './effect-vocabulary.js';

/** The clocks a template's duration may run on. Rounds are combat rounds; world time is counted in `TIME_UNITS`. */
export const DURATION_CLOCKS = Object.freeze(['none', 'rounds', 'worldTime']);

/** The units of a world-time duration, with their length in seconds. */
const UNIT_SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600, days: 86400 });

/** The units of a world-time duration. */
export const TIME_UNITS = Object.freeze(Object.keys(UNIT_SECONDS));

/**
 * A template's duration at a cast magnitude: its base amount plus the increase per magnitude.
 * @param {{clock: string, unit?: string, base?: number, perMagnitude?: number}|undefined} templateDuration
 * @param {number} magnitude
 * @returns {{clock: 'none'}|{clock: 'rounds', amount: number}|{clock: 'worldTime', unit: string, amount: number}}
 */
function resolveDuration(templateDuration, magnitude) {
  const { clock = 'none', unit, base, perMagnitude } = templateDuration ?? {};
  if (clock === 'none') return { clock };
  const amount = (Number(base) || 0) + (Number(perMagnitude) || 0) * magnitude;
  return clock === 'rounds' ? { clock, amount } : { clock, unit, amount };
}

/**
 * The key identifying a template across copies of its item: the item's compendium source, or the item itself when it
 * did not come from a compendium, plus the template's id. Copies of one SRD spell therefore share their templates'
 * keys.
 * @param {{uuid: string, compendiumSource?: string|null}} item the item bearing the template
 * @param {string} templateId
 * @returns {string} written like the template's UUID in that source
 */
export function templateKey(item, templateId) {
  return `${item.compendiumSource || item.uuid}.ActiveEffect.${templateId}`;
}

/**
 * A template resolved at a cast magnitude: what a cast snapshot records for it.
 * @param {object} template plain data of an "apply to recipient" effect
 * @param {number} magnitude the cast magnitude
 * @param {{uuid: string, compendiumSource?: string|null}} [item] the item bearing the template, for its key
 * @returns {{key: string|undefined, name: string, img: string, rulesText: string, statuses: string[],
 *   changes: Array<{target: string, type: string, value: number|string, minimum?: number}>,
 *   duration: ReturnType<typeof resolveDuration>}}
 */
export function resolveTemplate(template, magnitude, item) {
  const { name, img, rulesText, changes } = effectListEntry(template, ACTOR_TARGETS);
  return {
    key: item && templateKey(item, template._id),
    name,
    img,
    rulesText,
    statuses: [...(template.statuses ?? [])],
    changes: changes.map(({ perMagnitude, ...change }) =>
      perMagnitude ? { ...change, value: valueAtMagnitude(change, magnitude) } : change,
    ),
    duration: resolveDuration(template.system?.templateDuration, magnitude),
  };
}

/** The format version of cast snapshots this module writes and reads. */
export const SNAPSHOT_VERSION = 1;

/** The test outcomes that record a cast snapshot. */
const SUCCESSFUL_OUTCOMES = Object.freeze(['success', 'criticalSuccess']);

/**
 * The structured record of a successful cast that its chat card keeps, so applying it never reads the source again.
 * @param {object} cast
 * @param {{name: string, uuid: string, type: string}} cast.source the cast item
 * @param {string} [cast.spellType] the spell type, for spells
 * @param {{actorUuid: string, tokenUuid?: string|null}} cast.speaker who cast it, for Self
 * @param {number} cast.magnitude
 * @param {string} cast.outcome a `RollConfig.rollResults` value
 * @param {Array<{template: object, item: {uuid: string, compendiumSource?: string|null}}>} cast.templates the item's
 *   templates, with the item bearing them for their keys
 * @returns {object|undefined} undefined unless the test succeeded and the item has templates
 */
export function castSnapshot({ source, spellType, speaker, magnitude, outcome, templates }) {
  if (!SUCCESSFUL_OUTCOMES.includes(outcome) || !templates.length) return undefined;
  return {
    version: SNAPSHOT_VERSION,
    sourceName: source.name,
    sourceUuid: source.uuid,
    sourceType: source.type,
    ...(spellType ? { spellType } : {}),
    speaker: { actorUuid: speaker.actorUuid, tokenUuid: speaker.tokenUuid ?? null },
    magnitude,
    outcome,
    templates: templates.map(({ template, item }) => resolveTemplate(template, magnitude, item)),
  };
}

const isObject = (value) => typeof value === 'object' && value !== null;
const isText = (value) => typeof value === 'string' && value.length > 0;

function isValidTemplateEntry(entry) {
  return (
    isObject(entry) &&
    isText(entry.key) &&
    isText(entry.name) &&
    // Absent on cards made before snapshots recorded markers.
    (entry.statuses === undefined || (Array.isArray(entry.statuses) && entry.statuses.every(isText))) &&
    Array.isArray(entry.changes) &&
    entry.changes.every((change) => isObject(change) && isText(change.target) && isReadableValue(change)) &&
    isValidDuration(entry.duration)
  );
}

/** A recorded duration with what its clock needs: an amount for rounds, an amount and a unit for world time. */
function isValidDuration(duration) {
  if (!isObject(duration) || !DURATION_CLOCKS.includes(duration.clock)) return false;
  if (duration.clock === 'none') return true;
  if (!Number.isFinite(duration.amount)) return false;
  return duration.clock === 'rounds' || TIME_UNITS.includes(duration.unit);
}

/**
 * Whether a card's stored snapshot can be applied. A card with an invalid one offers Apply effect disabled, pointing at
 * the manual recipe; it never falls back to the current source.
 * @param {*} snapshot
 * @returns {{valid: true}|{valid: false, reason: 'version'|'fields'}}
 */
export function validateSnapshot(snapshot) {
  if (!isObject(snapshot)) return { valid: false, reason: 'fields' };
  if (snapshot.version !== SNAPSHOT_VERSION) return { valid: false, reason: 'version' };
  const valid =
    isText(snapshot.sourceName) &&
    isObject(snapshot.speaker) &&
    isText(snapshot.speaker.actorUuid) &&
    Number.isFinite(snapshot.magnitude) &&
    SUCCESSFUL_OUTCOMES.includes(snapshot.outcome) &&
    Array.isArray(snapshot.templates) &&
    snapshot.templates.length > 0 &&
    snapshot.templates.every(isValidTemplateEntry);
  return valid ? { valid: true } : { valid: false, reason: 'fields' };
}

/**
 * What a snapshot's templates offer the applier to choose from. A one-template snapshot has nothing to choose: its
 * only template is always applied. A snapshot with several templates is a set of alternatives, each listed for an
 * explicit choice and none preselected.
 * @param {{templates: object[]}} snapshot a valid cast snapshot
 * @returns {{alternatives: boolean, choices: Array<{index: number, name: string, selected: boolean}>}}
 */
export function templateChoices(snapshot) {
  const alternatives = snapshot.templates.length > 1;
  return {
    alternatives,
    choices: snapshot.templates.map((entry, index) => ({
      index,
      name: entry.name,
      selected: !alternatives,
    })),
  };
}

/**
 * The templates a confirmation applies, from the indices the applier ticked. A one-template snapshot always applies
 * its only template, with no selection needed. A snapshot with alternatives applies the ticked templates in snapshot
 * order, once each, and refuses an empty or unknown selection.
 * @param {{templates: object[]}} snapshot a valid cast snapshot
 * @param {Iterable<number>} [selected] the indices of the ticked templates
 * @returns {{entries: object[], indices: number[], complete: boolean}} `complete` false when nothing valid is chosen
 */
export function selectedTemplates(snapshot, selected = []) {
  const { templates } = snapshot;
  if (templates.length === 1) return { entries: [...templates], indices: [0], complete: true };
  const chosen = [...selected];
  const valid =
    chosen.length > 0 && chosen.every((index) => Number.isInteger(index) && index >= 0 && index < templates.length);
  if (!valid) return { entries: [], indices: [], complete: false };
  const indices = [...new Set(chosen)].sort((a, b) => a - b);
  return { entries: indices.map((index) => templates[index]), indices, complete: true };
}

/**
 * The key of a recipient: a linked token or a bare actor is its actor, an unlinked token its own synthetic actor.
 * @param {{tokenUuid?: string|null, actorUuid: string, linked?: boolean}} candidate
 * @returns {string}
 */
export function recipientKey({ tokenUuid, actorUuid, linked }) {
  return tokenUuid && !linked ? tokenUuid : actorUuid;
}

/**
 * The recipients the review dialog offers: the user's targeted tokens, then Self (the cast's speaker). Only a GM or
 * the recipient's owner may apply to it; owning the caster or authoring the card grants nothing. The first permitted
 * targeted recipient is selected.
 * @param {object} options
 * @param {Array<{tokenUuid: string, actorUuid: string, linked: boolean, name: string, owned: boolean}>} options.targets
 *   the targeted tokens, `owned` when the user owns the token's actor
 * @param {{tokenUuid?: string|null, actorUuid: string, linked?: boolean, name: string, owned: boolean}|null}
 *   options.self the speaker as it is now, or null when it is gone
 * @param {boolean} options.isGM
 * @returns {{choices: Array<{key: string, name: string, tokenUuid: string|null, actorUuid: string, self: boolean,
 *   targeted: boolean, permitted: boolean}>, selected: string|undefined}}
 */
export function recipientChoices({ targets, self, isGM }) {
  const choices = new Map();
  const add = (candidate, role) => {
    const key = recipientKey(candidate);
    const choice = choices.get(key) ?? {
      key,
      name: candidate.name,
      tokenUuid: candidate.tokenUuid ?? null,
      actorUuid: candidate.actorUuid,
      self: false,
      targeted: false,
      permitted: isGM || candidate.owned,
    };
    choice[role] = true;
    choices.set(key, choice);
  };
  for (const target of targets) add(target, 'targeted');
  if (self) add(self, 'self');
  const list = [...choices.values()];
  return { choices: list, selected: list.find(({ targeted, permitted }) => targeted && permitted)?.key };
}

/**
 * When an application starting now would start and end. A world-time duration ends that many seconds later. A round
 * duration starts in the current combat round and ends at the start of the round after its last; outside combat it
 * has no deadline and won't expire by itself. The declaration-phase rule and the GM's elapsed correction come with the
 * clocks (Clk1).
 * @param {{clock: string, unit?: string, amount?: number}} duration a recorded duration
 * @param {{worldTime: number, combat: {id: string, round: number}|null}} now
 * @returns {{start: {worldTime: number, combatId?: string, round?: number},
 *   deadline: {worldTime: number}|{combatId: string, round: number}|null, outsideCombat?: true}}
 */
export function proposedTiming(duration, { worldTime, combat }) {
  if (duration.clock === 'worldTime') {
    return { start: { worldTime }, deadline: { worldTime: worldTime + duration.amount * UNIT_SECONDS[duration.unit] } };
  }
  if (duration.clock === 'rounds') {
    if (!combat) return { start: { worldTime }, deadline: null, outsideCombat: true };
    return {
      start: { worldTime, combatId: combat.id, round: combat.round },
      deadline: { combatId: combat.id, round: combat.round + duration.amount },
    };
  }
  return { start: { worldTime }, deadline: null };
}

/**
 * The creation data of the effect one snapshot entry gives its recipient: the recorded changes, markers, rules
 * text and icon, and where it came from. It is an ordinary actor effect, without a role, whose lifecycle is its own.
 * @param {object} snapshot a valid cast snapshot
 * @param {object} entry one of its `templates`
 * @param {object} application
 * @param {string} application.sourceName what the effect's Source shows, such as the spell and its caster
 * @param {string} application.messageId the card applied from
 * @param {string} application.applicationId the confirmation
 * @param {object} application.start from `proposedTiming`
 * @returns {object}
 */
export function appliedEffectData(snapshot, entry, { sourceName, messageId, applicationId, start }) {
  return {
    name: entry.name,
    img: entry.img,
    description: entry.rulesText ?? '',
    disabled: false,
    statuses: [...(entry.statuses ?? [])],
    system: {
      sourceName,
      changes: entry.changes.map((change) => ({ key: '', ...change, phase: 'initial' })),
      applied: {
        templateKey: entry.key,
        sourceName: snapshot.sourceName,
        sourceUuid: snapshot.sourceUuid,
        sourceType: snapshot.sourceType,
        messageId,
        applicationId,
        magnitude: snapshot.magnitude,
        duration: entry.duration,
        start,
      },
    },
  };
}

const ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** A 32-bit FNV-1a hash of the text, started from the seed. */
function fnv1a(text, seed) {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * The document id of the effect one confirmation gives one recipient for one template. Derived, not random, so a
 * double submission or a retry of an already-written recipient cannot create a second effect: the second write of the
 * same id is refused.
 * @param {string} applicationId the confirmation
 * @param {string} recipientKey from `recipientKey`
 * @param {string} templateKey the template's key, from `templateKey` or the snapshot entry's `key`
 * @returns {string} 16 letters and digits, a valid document id
 */
export function appliedEffectId(applicationId, recipientKey, templateKey) {
  const text = `${applicationId}|${recipientKey}|${templateKey}`;
  let id = '';
  for (let i = 0; i < 16; i++) id += ID_ALPHABET[fnv1a(text, Math.imul(i + 1, 0x9e3779b9)) % ID_ALPHABET.length];
  return id;
}

/**
 * The state of the effect an application receipt refers to, among the recipient's current effects.
 * @returns {'active'|'disabled'|'expired'|'ended'}
 */
function receiptState(receipt, effects) {
  if ((receipt.endedTime ?? null) !== null) return 'ended';
  const effect = effects.find((candidate) => (candidate.id ?? candidate._id) === receipt.effectId);
  return effectState(effect);
}

function effectState(effect) {
  if (!effect) return 'ended';
  if (effect.duration?.expired) return 'expired';
  return effect.disabled ? 'disabled' : 'active';
}

/**
 * What a confirmation does to one recipient, from the application receipts the recipient keeps. A recipient with an
 * earlier application from this card is kept as it is unless its "new application" is ticked; one this confirmation
 * already wrote (a double submission, a retry) is reported as applied and written again by nothing.
 * @param {object} options
 * @param {Object<string, object>} options.receipts the recipient's application receipts, by effect id
 * @param {object[]} options.effects the recipient's effects: `id` or `_id`, `disabled`, `duration.expired`
 * @param {string} options.messageId the card applied from
 * @param {string} options.applicationId this confirmation
 * @param {boolean} options.newApplication whether the recipient's "new application" is ticked
 * @param {object[]} [options.templates] incoming snapshot entries
 * @param {object} [options.decisions] conflict choices by effect id
 * @returns {object} review and proposed writes
 *   `earlier`: this card's receipts, each with its `effectId` and the `state` of its effect
 */
export function applicationPlan({
  receipts,
  effects,
  messageId,
  applicationId,
  newApplication,
  templates = [],
  decisions = {},
}) {
  const earlier = Object.entries(receipts)
    .map(([effectId, receipt]) => ({ ...receipt, effectId }))
    .filter((receipt) => receipt.messageId === messageId)
    .map((receipt) => ({ ...receipt, state: receiptState(receipt, effects) }));
  const requiresNewApplication = earlier.some((receipt) => receipt.applicationId !== applicationId);
  let action = 'apply';
  if (earlier.some((receipt) => receipt.applicationId === applicationId)) action = 'alreadyApplied';

  const existing = effects
    .filter((effect) => effect.system?.applied)
    .map((effect) => {
      const { templateKey, magnitude } = effect.system.applied;
      const id = effect.id ?? effect._id;
      return {
        id,
        templateKey,
        magnitude,
        name: effect.name,
        rulesText: effect.description ?? '',
        state: effectState(effect),
        source: reviewedSource(effect),
        duplicate: templates.some((entry) => (templateKey && templateKey === entry.key) || effect.name === entry.name),
      };
    });
  return decideApplication({ earlier, requiresNewApplication, existing, action }, newApplication, decisions);
}

export const DUPLICATE_CHOICES = Object.freeze({
  keep: 'OQ.Apply.Keep',
  replace: 'OQ.Apply.Replace',
  alongside: 'OQ.Apply.Alongside',
});

/** Evaluate form choices against the facts the user saw, without rereading the recipient. */
export function decideApplication({ earlier, requiresNewApplication, existing, action }, newApplication, decisions) {
  if (action !== 'alreadyApplied') action = requiresNewApplication && !newApplication ? 'keep' : 'apply';
  const duplicates = existing.filter((effect) => effect.duplicate);
  const complete = action !== 'apply' || duplicates.every(({ id }) => Object.hasOwn(DUPLICATE_CHOICES, decisions[id]));
  // Keep leaves the whole recipient untouched, including any other end marks.
  if (action === 'apply' && duplicates.some(({ id }) => decisions[id] === 'keep')) action = 'keep';
  const endIds =
    complete && action === 'apply'
      ? existing.filter(({ id, duplicate }) => decisions[id] === (duplicate ? 'replace' : 'end')).map(({ id }) => id)
      : [];
  return { earlier, requiresNewApplication, action, existing, complete, endIds };
}

/**
 * The application receipts of one write: one per applied effect, stored by the effect's id.
 * @param {object} write
 * @param {string} write.applicationId
 * @param {string} write.messageId
 * @param {string} write.sourceName the snapshot's source name
 * @param {number} write.confirmedTime world time
 * @param {Array<{_id: string, system: {applied: {templateKey: string}}}>} write.effects the written effects
 * @returns {Object<string, object>} by effect id
 */
export function applicationReceipts({ applicationId, messageId, sourceName, confirmedTime, effects }) {
  return Object.fromEntries(
    effects.map(({ _id, system }) => [
      _id,
      { applicationId, messageId, templateKey: system.applied.templateKey, sourceName, confirmedTime },
    ]),
  );
}

/**
 * The receipts not stored yet, so a write reported twice adds each once.
 * @param {Object<string, object>} receipts the stored receipts, by effect id
 * @param {Object<string, object>} added
 * @returns {Object<string, object>}
 */
export function receiptsToAdd(receipts, added) {
  return Object.fromEntries(Object.entries(added).filter(([effectId]) => !(effectId in receipts)));
}

/**
 * The end time to record on the receipt of a deleted effect: undefined when it has no receipt or one already ended.
 * @param {Object<string, object>} receipts by effect id
 * @param {string} effectId
 * @param {number} time world time
 * @returns {number|undefined}
 */
export function endedReceiptTime(receipts, effectId, time) {
  const receipt = receipts[effectId];
  return receipt && (receipt.endedTime ?? null) === null ? time : undefined;
}

/**
 * The outcome of writing one recipient: applied when every planned effect exists afterwards, whether this write made
 * it or an earlier submission of the same confirmation did.
 * @param {{plannedEffectIds: string[], effectIdsNow: string[]}} write
 * @returns {'applied'|'failed'}
 */
export function writeOutcome({ plannedEffectIds, effectIdsNow }) {
  return plannedEffectIds.every((id) => effectIdsNow.includes(id)) ? 'applied' : 'failed';
}

// Only duplicate decisions and explicit end-marks depend on an existing effect remaining unchanged.
// New effects always need review, since the user has not seen their rules yet.
export function revalidateApplication(confirmed, fresh, permitted) {
  if (!permitted || !fresh) return 'needsReview';
  const receipts = new Map(fresh.earlier.map((receipt) => [receipt.effectId, receipt]));
  if (
    receipts.size !== confirmed.earlier.length ||
    confirmed.earlier.some((receipt) => !sameDetails(receipt, receipts.get(receipt.effectId)))
  )
    return 'needsReview';

  const current = new Map(fresh.existing.map((effect) => [effect.id, effect]));
  for (const effect of confirmed.existing) {
    const now = current.get(effect.id);
    if (effect.duplicate || now?.duplicate || confirmed.endIds.includes(effect.id)) {
      if (!sameDetails(effect, now)) return 'needsReview';
    }
    current.delete(effect.id);
  }
  return current.size ? 'needsReview' : 'ready';
}

/**
 * All of an effect's plain data but its save statistics, for `sameDetails`: whatever changed after the review counts,
 * so a new field needs no entry here. A copy, as the actor may update the same objects in place.
 */
function reviewedSource(effect) {
  const source = structuredClone(effect);
  delete source._stats;
  return source;
}

function sameDetails(before, after) {
  return JSON.stringify(before) === JSON.stringify(after);
}
