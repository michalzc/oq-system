import { ConditionPalette } from '../consts/conditions-config.js';

/**
 * Replaces the core status list with the condition palette. Must run during `init`, before world documents are
 * prepared.
 *
 * Blinded and Invisible are reminders, so their special status mappings are removed: core then applies no vision,
 * detection or visibility behaviour for them, on stored effects either. Dead stays the defeated status; burrow, hover
 * and fly keep core's mapping, though no palette condition uses them.
 */
export function registerConditions() {
  CONFIG.statusEffects.length = 0;
  CONFIG.statusEffects.push(...ConditionPalette.map((condition) => ({ ...condition })));
  delete CONFIG.specialStatusEffects.BLIND;
  delete CONFIG.specialStatusEffects.INVISIBLE;
}
