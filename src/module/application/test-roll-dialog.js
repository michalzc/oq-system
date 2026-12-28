import _ from 'lodash-es';
import { openRollDialog } from './roll-dialog.js';
import { withConditionalChoices } from '../utils/effect-contributions.js';
import { renderTemplate } from '../utils/utils.js';

const ModifiersTemplate = 'systems/oq/templates/chat/parts/magic-modifier.hbs';

/**
 * Asks for the difficulty, the other modifiers and the message mode of a test roll, and which of its conditional
 * choices apply. The choices start unticked every time and are stored nowhere but in the result. The dialog also shows
 * the test's reminders. The modifiers it shows follow the ticked choices, so a tie shows before the roll.
 * @param {RollData} rollData
 * @returns {Promise<{difficulty: Difficulty|undefined, mod: number|null, messageMode: string, magicModifier: object,
 *   skillMultiplier: object|undefined, selectedChoices: object[]}|null>} the magic modifier and skill multiplier with
 *   the ticked choices; null if the dialog was cancelled or closed
 */
export async function promptTestRoll(rollData) {
  const choices = rollData.choices ?? [];
  const reminders = await Promise.all((rollData.reminders ?? []).map(withEnrichedRulesText));
  const formData = await openRollDialog({
    title: `${game.i18n.localize('OQ.Labels.Roll')}: ${rollData.entityName}`,
    template: 'systems/oq/templates/applications/test-roll-dialog.hbs',
    context: { ...rollData, choices, reminders, ...difficultyContext() },
    onRender: (form) => showChosenModifiers(form, rollData, choices),
  });
  if (!formData) return null;

  const { difficulty, mod, messageMode } = formData;
  return {
    difficulty: toDifficulty(difficulty),
    mod,
    messageMode,
    ...withConditionalChoices(rollData, tickedChoices(choices, formData)),
  };
}

/** The choices whose `choices.<index>` checkbox is ticked in the form data. */
function tickedChoices(choices, formData) {
  return choices.filter((choice, index) => formData[`choices.${index}`]);
}

/** Redraws the dialog's magic modifier and skill multiplier whenever a conditional choice is ticked or unticked. */
function showChosenModifiers(form, rollData, choices) {
  let latest = 0;
  form.querySelector('.conditional-choices')?.addEventListener('change', async () => {
    const drawing = ++latest;
    const formData = new foundry.applications.ux.FormDataExtended(form).object;
    const contributions = withConditionalChoices(rollData, tickedChoices(choices, formData));
    const html = await renderTemplate(ModifiersTemplate, contributions);
    // Another box may have been ticked while this rendered; that change draws the newer state.
    if (drawing === latest) form.querySelector('.chosen-modifiers').innerHTML = html;
  });
}

async function withEnrichedRulesText(reminder) {
  const enrichedRulesText = await foundry.applications.ux.TextEditor.implementation.enrichHTML(reminder.rulesText);
  return { ...reminder, enrichedRulesText };
}

/**
 * The difficulty options of a test roll dialog template, labelled with their signed modifiers, e.g. "Easy (+50%)".
 * @returns {{difficulties: Object<string, string>, defaultDifficulty: string}}
 */
export function difficultyContext() {
  const difficulties = _.mapValues(difficultyLevels(), (value, key) => difficultyLabel(key, value));
  return { difficulties, defaultDifficulty: 'normal' };
}

/**
 * @param {string|undefined} difficultyKey The difficulty selected in the dialog
 * @returns {Difficulty|undefined} labelled as in the dialog, for the chat card
 */
export function toDifficulty(difficultyKey) {
  const value = difficultyKey && difficultyLevels()[difficultyKey];
  return difficultyKey && { key: difficultyKey, value, label: difficultyLabel(difficultyKey, value) };
}

/**
 * @param {string} key The difficulty level
 * @param {number} value Its modifier
 * @returns {string} e.g. "Easy (+50%)"
 */
function difficultyLabel(key, value) {
  return `${game.i18n.localize(`OQ.Labels.DifficultyLevels.${key}`)} (${value > 0 ? '+' : ''}${value}%)`;
}

/**
 * The difficulty levels in dialog order, from Easy to Hard, with their modifiers from the difficulty Rule Options.
 * Normal is always 0.
 * @returns {{easy: number, simple: number, normal: number, difficult: number, hard: number}}
 */
function difficultyLevels() {
  const { easy, simple, difficult, hard } = CONFIG.OQ.Rules.difficulty;
  return { easy, simple, normal: 0, difficult, hard };
}
