/**
 * @typedef {Object} Difficulty
 * @property {string} key
 * @property {number} value
 * @property {string} label The localized level with its signed modifier, e.g. "Easy (+50%)"
 */

import { enrichReminders, minMaxValue, multipliedSkill, renderTemplate } from './utils.js';
import { createChatMessage, evaluateRoll } from './chat.js';
import { CriticalRules, FumbleRules } from '../consts/rules-config.js';

/**
 * @typedef {Object} RollData
 * @property {'skill'|'weapon'} rollType
 * @property {string|undefined} skillName
 * @property {string|undefined} img
 * @property {boolean} mastered
 * @property {Difficulty|undefined} difficulty
 * @property {number|undefined} mod
 * @property {Object} speaker
 * @property {string} rollType
 * @property {string} entityName
 * @property {number} value The skill as tested: its effective value
 * @property {number|undefined} learnedValue The skill without effects, which Master eligibility reads; `value` when
 *   absent
 * @property {object|undefined} skillMultiplier The skill multiplier of effects, from `skillTestMultiplier`: the factor
 *   in `value` applied to `value` (rounded down) before difficulty, with its sources in `contributions`
 * @property {object|undefined} magicModifier The magic modifier of effects, from `skillTestModifier`: the applied
 *   `value`, its source in `applied`, or a `tie` of equal and opposite modifiers, of which neither applies
 * @property {object[]|undefined} choices The conditional choices matching the test, from `skillTestOptions`, for its
 *   dialog to offer; none counts by being listed here
 * @property {object[]|undefined} reminders The reminders relevant to the test, from `skillTestOptions`, for its dialog
 *   and card
 * @property {object[]|undefined} selectedChoices The choices ticked in the dialog, already counted in `magicModifier`
 *   and `skillMultiplier` (`withConditionalChoices`), for the card
 * @property {string|undefined} messageMode Defaults to the mode selected in the chat log.
 */

const MAX_VALUE = 100;

const TestRollTemplates = {
  skill: 'systems/oq/templates/chat/parts/skill-ability-roll.hbs',
  specialAbility: 'systems/oq/templates/chat/parts/skill-ability-roll.hbs',
  weapon: 'systems/oq/templates/chat/parts/weapon-roll.hbs',
  spell: 'systems/oq/templates/chat/parts/spell-cast.hbs',
};

/**
 * @typedef {Object} TestRollResult
 * @property {Roll} roll
 * @property {string} rollResult One of the `CONFIG.OQ.RollConfig.rollResults` values
 * @property {number} totalValue
 * @property {boolean} mastered
 */

/**
 * Whether any conditional choice matches the test, so that a roll asked to skip its dialog opens it anyway: only the
 * person rolling can tell whether the choice applies. Unconditional modifiers and reminders need no decision.
 * @param {RollData} rollData
 * @returns {boolean}
 */
export function hasMatchingChoice({ choices }) {
  return !!choices?.length;
}

/**
 * Performs test roll
 * @param {RollData} rollData
 * @returns {Promise<void>}
 */
export async function testRoll(rollData) {
  await postTestRoll(rollData, await evaluateTestRoll(rollData));
}

/**
 * Rolls the test dice and works out the result, without posting anything.
 * @param {RollData} rollData
 * @returns {Promise<TestRollResult>}
 */
export async function evaluateTestRoll(rollData) {
  const roll = await evaluateRoll(new Roll(CONFIG.OQ.RollConfig.baseRollFormula), rollData.messageMode);
  const resultFeatures = getResultFeatures(roll);
  // The Modified skill: the effective skill after any skill multiplier, difficulty, the single strongest magic modifier
  // and the other modifiers.
  const totalValue = minMaxValue(
    multipliedSkill(rollData.value ?? 0, rollData.skillMultiplier) +
      (rollData.difficulty?.value ?? 0) +
      (rollData.magicModifier?.value ?? 0) +
      (rollData.mod ?? 0),
  );

  const learnedValue = rollData.learnedValue ?? rollData.value;
  const rollResult = getResult(resultFeatures, roll.total, { value: learnedValue, totalValue });
  const mastered = !!rollData.mastered && isMaster(learnedValue, totalValue, CONFIG.OQ.Rules);
  return { roll, rollResult, totalValue, mastered };
}

/**
 * Posts the chat message of an evaluated test roll.
 * @param {RollData} rollData
 * @param {TestRollResult} testRollResult
 * @param {object} [extraContext] Additional data for the chat template
 * @param {object} [systemFlags] More flags of the message in the system's scope, such as a cast snapshot
 * @returns {Promise<void>}
 */
export async function postTestRoll(rollData, testRollResult, extraContext = {}, systemFlags = {}) {
  const { roll, rollResult } = testRollResult;
  const rollTypeLabel = `TYPES.Item.${rollData.rollType}`;
  const rollResults = CONFIG.OQ.RollConfig.rollResults;
  const showDamageButton =
    rollData.hasDamage && [rollResults.success, rollResults.criticalSuccess].includes(rollResult);
  const renderData = {
    ...rollData,
    ...testRollResult,
    ...extraContext,
    reminders: await enrichReminders(rollData.reminders),
    rollTypeLabel,
    showDamageButton,
  };

  const template = TestRollTemplates[rollData.rollType];
  const messageContent = await renderTemplate(template, renderData);
  const messageFlags = CONFIG.OQ.ChatConfig.MessageFlags;
  const flags = {
    [messageFlags.scope]: {
      ...(showDamageButton ? { [messageFlags.key]: messageFlags.hasRollDamage } : {}),
      ...systemFlags,
    },
  };
  const messageData = {
    speaker: rollData.speaker,
    rolls: [roll],
    content: messageContent,
    flags: flags,
  };
  await createChatMessage(messageData, rollData.messageMode);
}

/**
 * Determines the result of a roll under the active Rule Options (`CONFIG.OQ.Rules`).
 *
 * @param {object} resultFeatures - The features of the result.
 * @param {boolean} resultFeatures.double - Indicates if the result can be a double.
 * @param {boolean} resultFeatures.possibleFumble - Indicates if the result can be a fumble.
 * @param {number} rollValue - The value against which the roll is compared.
 * @param {object} rollData - The data of the roll.
 * @param {number} rollData.totalValue - The Modified skill.
 * @param {number} rollData.value - The learned skill, without modifiers or effects.
 *
 * @returns {string} - The result of the roll. Possible values are:
 *   - "criticalSuccess" if the roll is a critical success.
 *   - "success" if the roll is a success.
 *   - "fumble" if the roll is a fumble.
 *   - "failure" if the roll is a failure.
 */
export function getResult(resultFeatures, rollValue, rollData) {
  const rollResults = CONFIG.OQ.RollConfig.rollResults;
  const rules = CONFIG.OQ.Rules;
  const modifiedSkill = rollData.totalValue;
  const mastered = isMaster(rollData.value, modifiedSkill, rules);

  if (mastered) return rollResults.criticalSuccess;
  else if (resultFeatures.possibleFumble) return rollResults.fumble;
  else if (rollValue <= modifiedSkill)
    return isCritical(resultFeatures, rollValue, modifiedSkill, rules)
      ? rollResults.criticalSuccess
      : rollResults.success;
  else return isFumble(resultFeatures, rules) ? rollResults.fumble : rollResults.failure;
}

/**
 * Whether a skill makes its owner a Master: Mastery is on, the learned skill is at least 100% and the Modified skill
 * is still at least 100%.
 * @param {number} value - The learned skill, without modifiers or effects.
 * @param {number} modifiedSkill - The Modified skill; the unmodified skill when there are no modifiers.
 * @param {object} rules - The Rule Options, usually `CONFIG.OQ.Rules`.
 * @returns {boolean}
 */
export function isMaster(value, modifiedSkill, rules) {
  return rules.mastery && value >= MAX_VALUE && modifiedSkill >= MAX_VALUE;
}

/**
 * Whether a failed roll is a fumble under the fumble rule. A roll of 100 is handled by `getResult`.
 * @param {RollFeatures} resultFeatures - The features of the roll.
 * @param {object} rules - The Rule Options.
 * @returns {boolean}
 */
function isFumble(resultFeatures, rules) {
  return rules.fumbleRule === FumbleRules.doubles && resultFeatures.double;
}

/**
 * Whether a successful roll is a critical success under the critical rule.
 * @param {RollFeatures} resultFeatures - The features of the roll.
 * @param {number} rollValue - The D100 roll.
 * @param {number} modifiedSkill - The Modified skill.
 * @param {object} rules - The Rule Options.
 * @returns {boolean}
 */
function isCritical(resultFeatures, rollValue, modifiedSkill, rules) {
  if (rules.criticalRule === CriticalRules.tenth) return rollValue <= Math.ceil(modifiedSkill / 10);
  else return resultFeatures.double;
}

/**
 * @typedef RollFeatures
 * @property {boolean} double
 * @property {boolean} possibleFumble
 */

/**
 * Determines the possible features of a given roll result.
 *
 * @param {object} roll - The roll object representing the result.
 * @param {number} roll.total - Total roll result.
 * @returns {RollFeatures} - An object containing the possible features of the roll result.
 * @property {boolean} possibleFumble - Indicates whether the roll result is a possible fumble (total equals 100).
 * @property {boolean} double - Indicates whether the roll result is a double (left digit equals right digit).
 */
export function getResultFeatures(roll) {
  const [left, right] = roll.total.toString();
  const possibleFumble = roll.total === 100;
  const double = possibleFumble || left === right;
  return {
    possibleFumble,
    double,
  };
}

/**
 * @typedef {Object} DamageRollData
 * @property {string|undefined} img
 * @property {Object} speaker
 * @property {Object|undefined} actorRollData
 * @property {string|undefined} damageFormula
 * @property {string|undefined} formula the whole damage formula as written, with the Damage Modifier and the terms of
 *   effects; the damage roll dialog starts from it
 * @property {string|undefined} finalDamageFormula
 * @property {object|undefined} effects the damage terms effects add, from `weaponDamage`
 * @property {string} entityName
 * @property {boolean} includeDM
 * @property {Object|undefined} customFormula
 * @property {string|undefined} messageMode Defaults to the mode selected in the chat log.
 */

/**
 *  @param {DamageRollData} rollData
 * @return {Promise<void>}
 */
export async function damageRoll(rollData) {
  const damageFormula = rollData.customFormula ? rollData.customFormula : rollData.finalDamageFormula;
  const roll = await evaluateRoll(new Roll(damageFormula, rollData.actorRollData), rollData.messageMode);
  const renderedRoll = await roll.render();
  const content = await renderTemplate('systems/oq/templates/chat/parts/damage-roll.hbs', {
    ...rollData,
    roll,
    dm: rollData.actorRollData.dm,
    renderedRoll,
  });

  const messageData = {
    speaker: rollData.speaker,
    content: content,
    rolls: [roll],
    flags: {
      [CONFIG.OQ.ChatConfig.MessageFlags.scope]: {
        [CONFIG.OQ.ChatConfig.MessageFlags.key]: CONFIG.OQ.ChatConfig.MessageFlags.updateFromChat,
      },
    },
  };
  await createChatMessage(messageData, rollData.messageMode);
}
