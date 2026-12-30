/**
 * Which effects supply which conditions, decided over plain data. The palette is `ConditionPalette`; the records come
 * from `OQActiveEffect#conditionRecord`.
 *
 * @typedef {object} EffectRecord
 * @property {string} id
 * @property {string} name
 * @property {string} img
 * @property {string} sourceName where the effect came from, '' when not recorded
 * @property {string} rulesText the stored rules text, HTML
 * @property {string[]} statuses
 * @property {boolean} hasChanges whether it has OpenQuest changes
 * @property {number} showIcon the stored show-icon setting, a value of `SHOW_ICON`
 * @property {boolean} isTemporary
 * @property {boolean} active
 * @property {boolean} disabled whether its switch is off; it may be inactive for another reason too
 * @property {'disabled'|'suppressed'|'expired'|undefined} inactiveReason
 * @property {{kind: 'actor'}|{kind: 'item', id: string, name: string}} owner
 *
 * @typedef {EffectRecord & {kind: 'standalone'|'actorEffect'|'itemPassive'}} ConditionCarrier an effect carrying the
 *   condition; while active, it is a condition source
 *
 * @typedef {object} ConditionInfo
 * @property {string} id the status ID
 * @property {string} label localization key; the status ID itself outside the palette
 * @property {string} rulesSummary localization key; '' outside the palette
 * @property {string} img
 */

/** Core's `CONST.ACTIVE_EFFECT_SHOW_ICON`. */
const SHOW_ICON = Object.freeze({ never: 0, conditional: 1, always: 2 });

/**
 * What to show for a status: the palette's data, or the stored status ID and the icon of the effect carrying it, if
 * any.
 * @returns {ConditionInfo}
 */
function conditionInfo(palette, statusId, record) {
  const entry = palette.find(({ id }) => id === statusId);
  return entry
    ? { id: entry.id, label: entry.name, rulesSummary: entry.description, img: entry.img }
    : { id: statusId, label: statusId, rulesSummary: '', img: record?.img ?? '' };
}

/** Whether the condition is in the palette. Only then does it have a standalone marker. */
export function isPaletteCondition(palette, statusId) {
  return palette.some(({ id }) => id === statusId);
}

/** Only the actor's effect with the palette's fixed ID is the standalone marker: it alone is what core toggles. */
function isStandalone(palette, statusId, record) {
  return record.owner.kind === 'actor' && palette.some(({ id, _id }) => id === statusId && _id === record.id);
}

function sourceKind(palette, statusId, record) {
  if (record.owner.kind === 'item') return 'itemPassive';
  return isStandalone(palette, statusId, record) ? 'standalone' : 'actorEffect';
}

/** Whether the actor has the condition's standalone marker, active or not. */
export function hasStandaloneMarker(palette, records, statusId) {
  return records.some((record) => isStandalone(palette, statusId, record));
}

/** Where an effect is shown to come from: the item of an item passive, else the recorded source, '' when none. */
function recordOrigin({ owner, sourceName }) {
  return owner.name ?? sourceName;
}

/**
 * One condition with what supplies it, also when nothing carries it.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @param {string} statusId
 * @returns {ConditionInfo & {sources: ConditionCarrier[], inactive: ConditionCarrier[]}} `sources` are active;
 *   `inactive` records carry the status without supplying it, for their `inactiveReason`
 */
export function conditionOf(palette, records, statusId) {
  const carriers = records
    .filter(({ statuses }) => statuses.includes(statusId))
    .map((record) => ({ ...record, kind: sourceKind(palette, statusId, record) }));
  const sources = carriers.filter(({ active }) => active);
  return {
    ...conditionInfo(palette, statusId, sources[0] ?? carriers[0]),
    sources,
    inactive: carriers.filter(({ active }) => !active),
  };
}

/**
 * Every palette condition in palette order, then every other status the records carry, with what supplies it.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @returns {Array<ReturnType<typeof conditionOf>>}
 */
export function conditionSources(palette, records) {
  const statusIds = new Set([...palette.map(({ id }) => id), ...records.flatMap(({ statuses }) => statuses)]);
  return [...statusIds].map((statusId) => conditionOf(palette, records, statusId));
}

/**
 * The conditions with an active source, for display.
 * @param {ReturnType<typeof conditionSources>} conditions
 * @returns {Array<ConditionInfo & {sources: Array<{name: string, origin: string, kind: string}>}>} `origin` is the
 *   item of an item passive and the recorded source of an actor effect, '' when there is none
 */
export function conditionSummary(conditions) {
  return conditions
    .filter(({ sources }) => sources.length)
    .map(({ id, label, rulesSummary, img, sources }) => ({
      id,
      label,
      rulesSummary,
      img,
      sources: sources.map((source) => ({ name: source.name, origin: recordOrigin(source), kind: source.kind })),
    }));
}

/**
 * The conditions one effect carries, whether or not it is active: palette conditions in palette order, then other
 * stored statuses.
 * @param {readonly object[]} palette
 * @param {{statuses: string[], img: string}} record an `EffectRecord`, or a cast snapshot's template
 * @returns {ConditionInfo[]}
 */
export function effectMarkers(palette, record) {
  const inPalette = palette.map(({ id }) => id).filter((id) => record.statuses.includes(id));
  return [...new Set([...inPalette, ...record.statuses])].map((statusId) => conditionInfo(palette, statusId, record));
}

/**
 * The show-icon setting core draws an effect by. Under "conditional" core shows only temporary effects; OpenQuest also
 * shows those that carry a status and reminders (no OpenQuest changes), so for them it becomes "always". Core still
 * decides whether an effect is temporary and leaves out inactive ones.
 * @param {EffectRecord} record
 * @returns {number} a value of `SHOW_ICON`
 */
export function widenedShowIcon({ showIcon, statuses, hasChanges }) {
  const widened = showIcon === SHOW_ICON.conditional && (statuses.length > 0 || !hasChanges);
  return widened ? SHOW_ICON.always : showIcon;
}

/**
 * Whether the token and the combat tracker show an effect's icon.
 * @param {EffectRecord} record
 * @returns {boolean}
 */
export function showsIcon(record) {
  if (!record.active) return false;
  const showIcon = widenedShowIcon(record);
  return showIcon === SHOW_ICON.always || (showIcon === SHOW_ICON.conditional && record.isTemporary);
}

/**
 * The effect icons of a combatant, with what the tooltip of each shows. A standalone marker is created with its
 * condition's name and rules summary, so the condition is listed only once the marker is renamed, and without the
 * summary, which is the marker's rules text.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @param {string} defeatedStatus the status shown as defeated instead of by an icon
 * @param {(key: string) => string} localize the text of a localization key
 * @returns {Array<{name: string, img: string, origin: string, rulesText: string,
 *   markers: Array<{label: string, rulesSummary: string}>}>}
 */
export function effectIcons(palette, records, defeatedStatus, localize) {
  return records
    .filter((record) => showsIcon(record) && !record.statuses.includes(defeatedStatus))
    .map((record) => ({
      name: record.name,
      img: record.img,
      origin: recordOrigin(record),
      rulesText: record.rulesText,
      markers: effectMarkers(palette, record).flatMap(({ id, label, rulesSummary }) => {
        if (!isStandalone(palette, id, record)) return [{ label, rulesSummary }];
        return record.name === localize(label) ? [] : [{ label, rulesSummary: '' }];
      }),
    }));
}

/**
 * What toggling a condition's standalone marker does, matching core's `Actor#toggleStatusEffect`, and which other
 * sources still supply the condition after it is switched off.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @param {string} statusId
 * @param {boolean} [active] forces the marker on or off, as the tracker's defeated toggle does; flips it by default
 * @returns {{action: 'create'|'remove'|'none', remaining: ConditionCarrier[]}|undefined} undefined for a status outside
 *   the palette, which has no standalone marker
 */
export function standaloneTogglePlan(palette, records, statusId, active) {
  if (!isPaletteCondition(palette, statusId)) return undefined;
  const marked = hasStandaloneMarker(palette, records, statusId);
  const switchOn = active ?? !marked;
  if (switchOn) return { action: marked ? 'none' : 'create', remaining: [] };
  const { sources } = conditionOf(palette, records, statusId);
  return { action: marked ? 'remove' : 'none', remaining: sources.filter(({ kind }) => kind !== 'standalone') };
}

/**
 * How the token HUD shows a palette condition.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @param {string} statusId
 * @returns {{state: 'off'|'standalone'|'sourceBacked', count: number}} `standalone`: the standalone marker is the
 *   only active source; `sourceBacked`: another effect supplies the condition; `count` is of the active sources, the
 *   marker included
 */
export function hudState(palette, records, statusId) {
  const { sources } = conditionOf(palette, records, statusId);
  const count = sources.length;
  if (!count) return { state: 'off', count };
  return { state: sources.every(({ kind }) => kind === 'standalone') ? 'standalone' : 'sourceBacked', count };
}

/**
 * What a click on a palette condition in the token HUD does: adds or removes the standalone marker, or opens the
 * condition sources view. The view also opens for a marker that is there but inactive, which cannot be added again and
 * whose reason only the view shows.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @param {string} statusId
 * @returns {'create'|'remove'|'openSources'}
 */
export function hudClickAction(palette, records, statusId) {
  const { state } = hudState(palette, records, statusId);
  const { inactive } = conditionOf(palette, records, statusId);
  if (state === 'sourceBacked' || inactive.some(({ kind }) => kind === 'standalone')) return 'openSources';
  return standaloneTogglePlan(palette, records, statusId).action;
}
