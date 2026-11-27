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

/** The units of a world-time duration. */
export const TIME_UNITS = Object.freeze(['seconds', 'minutes', 'hours', 'days']);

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
