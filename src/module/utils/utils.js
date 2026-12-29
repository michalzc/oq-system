import _ from 'lodash-es';

/**
 * `foundry.applications.handlebars.renderTemplate`, resolved at call time so modules using it can be imported in tests,
 * where the `foundry` global doesn't exist.
 */
export const renderTemplate = (...args) => foundry.applications.handlebars.renderTemplate(...args);

/**
 * The reminders of a test (`skillTestOptions`) with their rules text enriched, for a dialog or a chat card to show.
 * @param {Array<{rulesText: string}>} [reminders]
 * @returns {Promise<Array<{rulesText: string, enrichedRulesText: string}>>}
 */
export function enrichReminders(reminders = []) {
  return Promise.all(
    reminders.map(async (reminder) => ({
      ...reminder,
      enrichedRulesText: await foundry.applications.ux.TextEditor.implementation.enrichHTML(reminder.rulesText),
    })),
  );
}

/**
 * Number as string with sign. In case of 0 it returns empty string.
 * @param {number} num
 * @returns {string} string representation with sing
 */
export function signedNumberOrEmpty(num) {
  if (!num) return '';
  else return num > 0 ? `+${num}` : `${num}`;
}

/**
 * Clamps a skill value to the range allowed by the rules: never below 0, and not above 100 while the skill cap is on.
 * @param {number} value
 * @param {object} [rules] the Rule Options; `CONFIG.OQ.Rules` by default
 * @returns {number}
 */
export const minMaxValue = (value, rules = CONFIG.OQ.Rules) => inRangeValue(0, rules.skillCap ? 100 : Infinity, value);

/**
 * The effective skill as one test uses it: multiplied by the skill multiplier of effects and rounded down (Demoralise:
 * 65 × 0.5 → 32). Floating point noise is dropped first, so 100 × 0.29 gives 29.
 * @param {number} value the effective skill
 * @param {{value: number}|undefined} multiplier from `skillTestMultiplier`; none leaves the value as it is
 * @returns {number}
 */
export function multipliedSkill(value, multiplier) {
  if (!multiplier || multiplier.value === 1) return value;
  return Math.floor(withoutNoise(value * multiplier.value));
}

/** Drops floating point noise such as 100 × 0.29 = 28.999999999999996. */
export function withoutNoise(value) {
  return Math.round(value * 1e9) / 1e9;
}

export const inRangeValue = (minimum, maximum, value) => Math.max(minimum, Math.min(maximum, value));

export const mostSignificantModifier = (left, right) =>
  Math.abs(left) === Math.abs(right) ? 0 : Math.abs(left) > Math.abs(right) ? left : right;

export const makeSlug = (name) => name.slugify().replace(/\(/g, '').replace(/\)/g, '');

/**
 * A skill's identity for effect matching and display: its item id, name and name slug, falling back to the name slug
 * when preparation has not set `system.slug` yet.
 * @param {{id?: string, name: string, system?: {slug?: string}}} skill
 * @returns {{id: string|undefined, name: string, slug: string}}
 */
export function skillIdentity(skill) {
  return { id: skill.id, name: skill.name, slug: skill.system?.slug ?? makeSlug(skill.name) };
}

export function flattenItemsFromFolder(folder) {
  return _.concat(
    folder.contents ?? [],
    _.flatMap(
      _.map(folder.children ?? [], (f) => f.folder),
      flattenItemsFromFolder,
    ),
  );
}

export async function asyncFlattenItemsFromFolder(folder) {
  const content = flattenItemsFromFolder(folder) ?? [];
  const retrieved = await Promise.all(content.map((elem) => (elem.uuid ? fromUuid(elem.uuid) : elem)));
  return _.map(retrieved, (item) => (item.toObject ? item.toObject(true) : item));
}

export function formatString(format, ...values) {
  return values.reduce((acc, value, index) => acc.replace(`{${index}}`, value), format);
}

/**
 * Copies of the characteristics with `label` and `abbr` localization keys, for rendering only.
 */
export const withCharacteristicLabels = (characteristics) =>
  withLabels(characteristics, 'OQ.Labels.CharacteristicsNames');

/**
 * Copies of the attributes with `label` and `abbr` localization keys, for rendering only.
 */
export const withAttributeLabels = (attributes) => withLabels(attributes, 'OQ.Labels.AttributesNames');

function withLabels(values, localizationPrefix) {
  return _.mapValues(values, (value, key) => ({
    ...value,
    label: `${localizationPrefix}.${key}.label`,
    abbr: `${localizationPrefix}.${key}.abbr`,
  }));
}

/**
 * Moves a legacy field to its new key in `migrateData` source. Legacy keys stay in the database until the document is
 * rewritten, so the new key wins once it is set - otherwise every load would overwrite later edits.
 */
export function renameLegacyField(source, oldKey, newKey, convert = (value) => value) {
  if (!(oldKey in source)) return;
  const value = source[oldKey];
  if (source[newKey] === undefined && value != null) source[newKey] = convert(value);
  delete source[oldKey];
}
