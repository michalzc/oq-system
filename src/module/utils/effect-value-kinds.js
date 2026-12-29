/**
 * The kinds of value an effect change may carry, each defined in one place. A change target names its kind in the
 * vocabulary (`EFFECT_TARGETS` in `effect-vocabulary.js`), so another kind of value is another entry here. One thing
 * more to check: a contribution names no kind, so `formatContribution` tells the kinds apart by value (`holds`), and no
 * value may be held by two of them.
 *
 * Pure, without Foundry calls or imports.
 */

const DAMAGE_TERM = /^[+-]?(\d*D\d+|\d+)([+-](\d*D\d+|\d+))*$/;
// Changes nothing, such as the 0 of a new row kept when its target is changed to a damage formula.
const ZERO_TERM = /^[+-]0+$/;

/**
 * A damage formula term as it is added to a damage formula: signed, without spaces, dice in capitals (`+1D4`, `-1`,
 * `+2D6+1`). Undefined for anything else, such as a blank value or a formula with references.
 * @param {*} value
 * @returns {string|undefined}
 */
export function damageTerm(value) {
  const term = String(value ?? '')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (!DAMAGE_TERM.test(term)) return undefined;
  return /^[+-]/.test(term) ? term : `+${term}`;
}

/** A number that leaves its target as it is, such as that of a row just added in the editor. */
function changesNothing(type, value) {
  return (type === 'add' && value === 0) || (type === 'multiply' && value === 1);
}

/**
 * The kinds of change value.
 * @type {Readonly<Object<string, ValueKind>>}
 *
 * @typedef {object} ValueKind
 * @property {number|string} blank the value of a change nobody has given one yet. It may be saved and recorded by a
 *   cast even where `isGiven` refuses it, as it changes nothing
 * @property {(value: *) => number|string} toSaved the value saved for one typed in the editor
 * @property {(value: *) => boolean} canSave whether the editor accepts a typed value
 * @property {string} [refusal] localization key of the message for values `canSave` refuses, given as `terms`; absent
 *   when it refuses none
 * @property {(value: *) => boolean} isGiven whether a stored value is one this kind can apply, as pack content needs
 * @property {(value: number|string, magnitude: number) => number|string} atMagnitude the value counted once per point
 *   of magnitude
 * @property {(value: *, type: string) => number|string|undefined} applied what a stored value applies under an
 *   operation; undefined if it changes nothing
 * @property {(value: *) => boolean} holds whether a contribution's value is of this kind
 * @property {(value: number|string, type: string) => string} format an operation and its value, for people to read
 * @property {{type: string, step?: string, placeholder?: string, tooltip?: string}} input the editor's input: its HTML
 *   attributes, and the localization key of its tooltip
 */
export const VALUE_KINDS = Object.freeze({
  number: Object.freeze({
    blank: 0,
    toSaved: (value) => Number(value) || 0,
    // Whatever is no number is saved as 0.
    canSave: () => true,
    isGiven: (value) => Number.isFinite(value),
    atMagnitude: (value, magnitude) => value * magnitude,
    applied: (value, type) => {
      const number = Number(value);
      return Number.isFinite(number) && !changesNothing(type, number) ? number : undefined;
    },
    holds: (value) => typeof value !== 'string',
    format: (value, type) => {
      switch (type) {
        case 'multiply':
          return `×${value}`;
        case 'override':
          return `= ${value}`;
        default:
          return value < 0 ? `−${-value}` : `+${value}`;
      }
    },
    input: Object.freeze({ type: 'number', step: 'any' }),
  }),
  // A term added to a damage formula, such as 1D4 or -1; see `damageTerm`.
  damageTerm: Object.freeze({
    blank: '',
    toSaved: (value) => String(value ?? '').trim(),
    canSave: (value) => !String(value ?? '').trim() || damageTerm(value) !== undefined,
    refusal: 'OQ.Effects.InvalidDamageTerms',
    isGiven: (value) => damageTerm(value) !== undefined,
    // The dice and numbers are multiplied: `1D6+1` at magnitude 3 is `+3D6+3`. A blank or unreadable term stays as it
    // is.
    atMagnitude: (value, magnitude) => {
      const multiplied = (dice, count, faces, number) =>
        faces ? `${(count === '' ? 1 : Number(count)) * magnitude}D${faces}` : `${Number(number) * magnitude}`;
      return damageTerm(value)?.replace(/(\d*)D(\d+)|(\d+)/g, multiplied) ?? value;
    },
    applied: (value) => {
      const term = damageTerm(value);
      return ZERO_TERM.test(term) ? undefined : term;
    },
    holds: (value) => typeof value === 'string',
    // As the damage formula writes it.
    format: (value) => damageTerm(value) ?? value,
    input: Object.freeze({ type: 'text', placeholder: '1D4', tooltip: 'OQ.Effects.DamageTermHint' }),
  }),
});

/**
 * One contribution's operation and amount as the contributions tooltip and the Apply dialog show it. A contribution
 * does not name its target, so its kind is the one that holds its value.
 * @param {{type: string, value: number|string}} contribution
 * @returns {string}
 */
export function formatContribution({ type, value }) {
  return Object.values(VALUE_KINDS)
    .find((kind) => kind.holds(value))
    .format(value, type);
}
