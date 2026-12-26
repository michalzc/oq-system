/**
 * Which effects supply which conditions, decided over plain data. The palette is `ConditionPalette`; the records come
 * from `OQActiveEffect#conditionRecord`.
 *
 * @typedef {object} EffectRecord
 * @property {string} id
 * @property {string} name
 * @property {string} img
 * @property {string} sourceName where the effect came from, '' when not recorded
 * @property {string[]} statuses
 * @property {boolean} hasChanges whether it has OpenQuest changes
 * @property {number} showIcon core's show-icon setting
 * @property {boolean} isTemporary
 * @property {boolean} active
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

/**
 * What to show for a status an effect carries: the palette's data, or the stored status ID and the effect's own icon.
 * @returns {ConditionInfo}
 */
function conditionInfo(palette, statusId, record) {
  const entry = palette.find(({ id }) => id === statusId);
  return entry
    ? { id: entry.id, label: entry.name, rulesSummary: entry.description, img: entry.img }
    : { id: statusId, label: statusId, rulesSummary: '', img: record.img };
}

/** Only the actor's effect with the palette's fixed ID is the standalone marker: it alone is what core toggles. */
function isStandalone(palette, statusId, record) {
  return record.owner.kind === 'actor' && palette.some(({ id, _id }) => id === statusId && _id === record.id);
}

function sourceKind(palette, statusId, record) {
  if (record.owner.kind === 'item') return 'itemPassive';
  return isStandalone(palette, statusId, record) ? 'standalone' : 'actorEffect';
}

/**
 * Every palette condition in palette order, then every other status the records carry, with what supplies it.
 * @param {readonly object[]} palette
 * @param {EffectRecord[]} records
 * @returns {Array<ConditionInfo & {sources: ConditionCarrier[], inactive: ConditionCarrier[]}>} `sources` are active;
 *   `inactive` records carry the status without supplying it, for their `inactiveReason`
 */
export function conditionSources(palette, records) {
  const statusIds = new Set([...palette.map(({ id }) => id), ...records.flatMap(({ statuses }) => statuses)]);
  return [...statusIds].map((statusId) => {
    const carriers = records
      .filter(({ statuses }) => statuses.includes(statusId))
      .map((record) => ({ ...record, kind: sourceKind(palette, statusId, record) }));
    const sources = carriers.filter(({ active }) => active);
    return {
      ...conditionInfo(palette, statusId, sources[0] ?? carriers[0]),
      sources,
      inactive: carriers.filter(({ active }) => !active),
    };
  });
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
      sources: sources.map(({ name, kind, owner, sourceName }) => ({ name, origin: owner.name ?? sourceName, kind })),
    }));
}

/**
 * The conditions one effect carries, whether or not it is active: palette conditions in palette order, then other
 * stored statuses.
 * @param {readonly object[]} palette
 * @param {EffectRecord} record
 * @returns {ConditionInfo[]}
 */
export function effectMarkers(palette, record) {
  const inPalette = palette.map(({ id }) => id).filter((id) => record.statuses.includes(id));
  return [...new Set([...inPalette, ...record.statuses])].map((statusId) => conditionInfo(palette, statusId, record));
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
  if (!palette.some(({ id }) => id === statusId)) return undefined;
  const isMarker = (record) => isStandalone(palette, statusId, record);
  const marked = records.some(isMarker);
  const switchOn = active ?? !marked;
  if (switchOn) return { action: marked ? 'none' : 'create', remaining: [] };
  const { sources } = conditionSources(palette, records).find(({ id }) => id === statusId);
  return { action: marked ? 'remove' : 'none', remaining: sources.filter((source) => !isMarker(source)) };
}
