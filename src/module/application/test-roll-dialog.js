import _ from 'lodash-es';
import { openRollDialog } from './roll-dialog.js';
import { withConditionalChoices } from '../utils/effect-contributions.js';

/**
 * Asks for the difficulty, the other modifiers and the message mode of a test roll, and which of its conditional
 * choices apply. The choices start unticked every time and are stored nowhere but in the result. The dialog also shows
 * the test's reminders.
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
  });
  if (!formData) return null;

  const { difficulty, mod, messageMode } = formData;
  const selected = choices.filter((choice, index) => formData[`choices.${index}`]);
  return {
    difficulty: toDifficulty(difficulty),
    mod,
    messageMode,
    ...withConditionalChoices(rollData, selected),
  };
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
