import { openRollDialog } from './roll-dialog.js';
import { openTestDialog } from './test-roll-dialog.js';

/**
 * @typedef {object} SpellCastData
 * @property {string} entityName
 * @property {string|undefined} skillName
 * @property {number|undefined} value  The casting skill value
 * @property {boolean} rollable       Whether the casting needs a skill test
 * @property {boolean} variant        Whether the caster chooses the magnitude
 * @property {number} maxMagnitude    The highest magnitude the spell can be cast at
 */

/**
 * Asks for the magnitude of a spell and, for spells that need a casting test, the options of the test
 * (`openTestDialog`). Spells that need no test only get a confirmation.
 * @param {SpellCastData} castData  With the casting test's roll data, when it needs one
 * @returns {Promise<({magnitude: number, messageMode: string} & Partial<TestOptions>)|null>} null if the dialog was
 *   cancelled or closed, or the chosen magnitude is out of range
 */
export async function promptSpellCast(castData) {
  const { rollable, variant, maxMagnitude } = castData;
  const dialog = {
    title: `${game.i18n.localize('OQ.Dialog.Cast')}: ${castData.entityName}`,
    template: 'systems/oq/templates/applications/spell-cast-dialog.hbs',
  };
  const result = rollable ? await openTestDialog(castData, dialog) : await confirmCast(castData, dialog);
  if (!result) return null;

  const magnitude = variant ? result.formData.magnitude : maxMagnitude;
  if (!Number.isInteger(magnitude) || magnitude < 1 || magnitude > maxMagnitude) {
    ui.notifications.warn(game.i18n.format('OQ.Warnings.InvalidMagnitude', { max: maxMagnitude }));
    return null;
  }
  return { magnitude, ...result.testOptions };
}

/** The dialog of a cast without a test, in the shape `openTestDialog` returns. */
async function confirmCast(castData, dialog) {
  const formData = await openRollDialog({
    ...dialog,
    context: castData,
    button: { label: 'OQ.Dialog.Cast', icon: 'fas fa-hand-sparkles' },
  });
  return formData && { formData, testOptions: { messageMode: formData.messageMode } };
}
