import { activeEffectChanges } from '../../src/module/utils/effect-calculations.js';

/** An effect as the pure effect modules read it. */
export function effect(id, name, changes, { sourceName = '', ...extra } = {}) {
  return { _id: id, name, disabled: false, description: '', system: { sourceName, changes }, ...extra };
}

export function ap(type, value) {
  return { key: '', target: 'ap', type, value, phase: 'initial', priority: null };
}

export function mr(type, value, minimum) {
  return { key: '', target: 'mr', type, value, ...(minimum === undefined ? {} : { minimum }), phase: 'initial' };
}

export function weaponDamageChange(value) {
  return { key: '', target: 'weaponDamage', type: 'add', value, phase: 'initial' };
}

/** A definition on a weapon that changes only that weapon. */
export function thisItem(id, name, changes, extra = {}) {
  const definition = effect(id, name, changes, extra);
  return { ...definition, transfer: false, system: { ...definition.system, role: 'thisItem' } };
}

/** A definition on an item that applies to the item's owner while the item is in an eligible state. */
export function passive(id, name, changes, { eligibleStates, ...extra } = {}) {
  const definition = effect(id, name, changes, extra);
  return {
    ...definition,
    transfer: true,
    system: { ...definition.system, role: 'ownerWhileActive', ...(eligibleStates && { eligibleStates }) },
  };
}

/** A test modifier on the skill with the given item ID. */
export function skillTest(skillId, value) {
  return {
    key: '',
    target: 'skillTest',
    type: 'add',
    value,
    selector: { type: 'skill', value: skillId },
    phase: 'initial',
  };
}

/** A test modifier or multiplier on tests matching the selector, such as `{type: 'group', value: 'combat'}`. */
export function selectedTest(selector, value, type = 'add') {
  return { key: '', target: 'skillTest', type, value, selector, phase: 'initial' };
}

/** A conditional test change on tests matching the selector: offered in the test dialog, never applied by itself. */
export function conditionalTest(selector, value, condition, type = 'add') {
  return { ...selectedTest(selector, value, type), conditional: true, condition };
}

/** The selector of tests of skills based on the characteristic. */
export const onCharacteristic = (value) => ({ type: 'characteristic', value });

/** The selector of tests of the standard skill Athletics. */
export const onAthletics = { type: 'standard', value: 'athletics' };

/**
 * Gives an actor stub, or an actor built without Foundry, what its items read of the effects changing it. Extend this
 * when items read more of their actor, so that every test's actor has it.
 * @param {object} actor
 * @param {object[]} effects
 * @param {object} [data] more of what `getDataForItems` returns, such as characteristics
 * @returns {object} the actor
 */
export function withEffects(actor, effects, data = {}) {
  const effectChanges = activeEffectChanges(effects);
  // Defined, not assigned: on a real actor class `changingEffects` is a getter.
  return Object.defineProperties(actor, {
    changingEffects: { value: effects, configurable: true },
    getDataForItems: { value: () => ({ ...data, effectChanges }), configurable: true },
  });
}
