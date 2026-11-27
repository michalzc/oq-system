/**
 * Pure application logic over plain data: effect templates, cast snapshots, recipients and application plans. No
 * Foundry calls, so it is tested in plain Node. Dialogs, cards and hooks gather plain data, call it and perform the
 * writes it describes.
 *
 * A template is read as its plain effect fields (`_id`, `name`, `img`, `description`, `system`), so effect documents'
 * `toObject()` copies fit.
 */

import { ACTOR_TARGETS, effectListEntry } from './effect-contributions.js';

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
 * did not come from a compendium, plus the template's id. Copies of one SRD spell therefore share their templates' keys.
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
 * @returns {{key: string|undefined, name: string, img: string, rulesText: string,
 *   changes: Array<{target: string, type: string, value: number, minimum?: number}>,
 *   duration: ReturnType<typeof resolveDuration>}}
 */
export function resolveTemplate(template, magnitude, item) {
  const { name, img, rulesText, changes } = effectListEntry(template, ACTOR_TARGETS);
  return {
    key: item && templateKey(item, template._id),
    name,
    img,
    rulesText,
    changes: changes.map(({ perMagnitude, ...change }) =>
      perMagnitude ? { ...change, value: change.value * magnitude } : change,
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
    Array.isArray(entry.changes) &&
    entry.changes.every((change) => isObject(change) && isText(change.target) && Number.isFinite(change.value)) &&
    isObject(entry.duration) &&
    DURATION_CLOCKS.includes(entry.duration.clock)
  );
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
 * @param {{tokenUuid?: string|null, actorUuid: string, linked?: boolean, name: string, owned: boolean}|null} options.self
 *   the speaker as it is now, or null when it is gone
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
 * The creation data of the effect one snapshot entry gives its recipient: the recorded changes, rules text and icon,
 * and where it came from. It is an ordinary actor effect, without a role, whose lifecycle is its own.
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
 * @param {number} templateIndex the entry's index in the snapshot's `templates`
 * @returns {string} 16 letters and digits, a valid document id
 */
export function appliedEffectId(applicationId, recipientKey, templateIndex) {
  const text = `${applicationId}|${recipientKey}|${templateIndex}`;
  let id = '';
  for (let i = 0; i < 16; i++) id += ID_ALPHABET[fnv1a(text, Math.imul(i + 1, 0x9e3779b9)) % ID_ALPHABET.length];
  return id;
}

/**
 * The state of the effect an application receipt refers to, among the recipient's current effects.
 * @returns {'active'|'disabled'|'expired'|'ended'}
 */
function receiptState(receipt, effects) {
  if (receipt.endedTime !== undefined && receipt.endedTime !== null) return 'ended';
  const effect = effects.find((candidate) => (candidate.id ?? candidate._id) === receipt.effectId);
  if (!effect) return 'ended';
  if (effect.duration?.expired) return 'expired';
  return effect.disabled ? 'disabled' : 'active';
}

/**
 * What a confirmation does to one recipient, from the application receipts the recipient keeps. A recipient with an
 * earlier application from this card is kept as it is unless its "new application" is ticked; one this confirmation
 * already wrote (a double submission, a retry) is reported as applied and written again by nothing.
 * @param {object} options
 * @param {object[]} options.receipts the recipient's application receipts
 * @param {object[]} options.effects the recipient's effects: `id` or `_id`, `disabled`, `duration.expired`
 * @param {string} options.messageId the card applied from
 * @param {string} options.applicationId this confirmation
 * @param {boolean} options.newApplication whether the recipient's "new application" is ticked
 * @returns {{earlier: Array<object>, requiresNewApplication: boolean, action: 'apply'|'keep'|'alreadyApplied'}}
 *   `earlier`: this card's receipts, each with the `state` of its effect
 */
export function applicationPlan({ receipts, effects, messageId, applicationId, newApplication }) {
  const earlier = receipts
    .filter((receipt) => receipt.messageId === messageId)
    .map((receipt) => ({ ...receipt, state: receiptState(receipt, effects) }));
  const requiresNewApplication = earlier.some((receipt) => receipt.applicationId !== applicationId);
  let action = 'apply';
  if (earlier.some((receipt) => receipt.applicationId === applicationId)) action = 'alreadyApplied';
  else if (requiresNewApplication && !newApplication) action = 'keep';
  return { earlier, requiresNewApplication, action };
}

/**
 * The receipts with the new ones added, each application's effect once.
 * @param {object[]} receipts
 * @param {object[]} added
 * @returns {object[]}
 */
export function withReceipts(receipts, added) {
  const known = (candidate) =>
    receipts.some(
      (receipt) => receipt.applicationId === candidate.applicationId && receipt.effectId === candidate.effectId,
    );
  return [...receipts, ...added.filter((receipt) => !known(receipt))];
}

/**
 * The receipts with the one of a deleted effect marked ended at the given time. An ended receipt keeps its time.
 * @param {object[]} receipts
 * @param {string} effectId
 * @param {number} time world time
 * @returns {object[]} the same array when no receipt changes
 */
export function endReceipts(receipts, effectId, time) {
  const ending = (receipt) => receipt.effectId === effectId && (receipt.endedTime ?? null) === null;
  if (!receipts.some(ending)) return receipts;
  return receipts.map((receipt) => (ending(receipt) ? { ...receipt, endedTime: time } : receipt));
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
