import assert from 'assert';
import {
  activeEffectChanges,
  skillTestOptions,
  withConditionalChoices,
} from '../src/module/utils/effect-calculations.js';
import {
  evaluateTestRoll,
  getResult,
  getResultFeatures,
  hasMatchingChoice,
  isMaster,
} from '../src/module/utils/roll.js';
import { RollConfig } from '../src/module/consts/rolls-config.js';
import { CriticalRules, FumbleRules, SrdRules } from '../src/module/consts/rules-config.js';

const { criticalSuccess, success, failure, fumble } = RollConfig.rollResults;

function stubRules(rules = {}) {
  globalThis.CONFIG = { OQ: { RollConfig, Rules: { ...SrdRules, ...rules } } };
}

/**
 * @param {number} rollValue the D100 roll
 * @param {number} value the unmodified skill
 * @param {number} [modifiedSkill] the Modified skill
 */
function resultOf(rollValue, value, modifiedSkill = value) {
  return getResult(getResultFeatures({ total: rollValue }), rollValue, { value, totalValue: modifiedSkill });
}

describe('roll.js', function () {
  beforeEach(function () {
    stubRules();
  });

  describe('#getResult() for non-mastered skill', function () {
    const value50NonMasteredSkillRollData = {
      masterNeverThrows: true,
      mastered: false,
      totalValue: 50,
    };

    function makeRowData(rollValue, skillValue, skillTotalValue, expectedResult) {
      return {
        rollValue,
        skillValue,
        skillTotalValue,
        expectedResult,
      };
    }

    const rollsAndResults = [
      makeRowData(10, 50, 50, RollConfig.rollResults.success),
      makeRowData(60, 50, 50, RollConfig.rollResults.failure),
      makeRowData(22, 50, 50, RollConfig.rollResults.criticalSuccess),
      makeRowData(77, 50, 50, RollConfig.rollResults.fumble),
      makeRowData(85, 80, 100, RollConfig.rollResults.success),
      makeRowData(88, 80, 100, RollConfig.rollResults.criticalSuccess),
      makeRowData(100, 80, 100, RollConfig.rollResults.fumble),
    ];

    rollsAndResults.forEach((data) => {
      it(`should return ${data.expectedResult} for non-mastered roll ${data.rollValue} against skill of ${data.skillValue} and total ${data.skillTotalValue}`, function () {
        const updatedRollData = {
          ...value50NonMasteredSkillRollData,
          value: data.skillValue,
          totalValue: data.skillTotalValue,
        };
        const roll = { total: data.rollValue };
        const rollFeatures = getResultFeatures(roll);
        const result = getResult(rollFeatures, data.rollValue, updatedRollData);
        assert.equal(result, data.expectedResult);
      });
    });
  });

  describe('#getResult() for mastered skills of value 100', function () {
    const masteredSkillRollData = {
      mastered: true,
      value: 100,
      totalValue: 100,
    };

    function makeDataRow(rollValue, skillTotalValue, expectedResult) {
      return {
        rollValue,
        skillTotalValue,
        expectedResult,
      };
    }

    const rollsResultsAndData = [
      makeDataRow(51, 100, RollConfig.rollResults.criticalSuccess),
      makeDataRow(55, 100, RollConfig.rollResults.criticalSuccess),
      makeDataRow(99, 90, RollConfig.rollResults.fumble),
      makeDataRow(91, 90, RollConfig.rollResults.failure),
      makeDataRow(81, 90, RollConfig.rollResults.success),
      makeDataRow(100, 90, RollConfig.rollResults.fumble),
    ];

    rollsResultsAndData.forEach((data) => {
      it(`should return ${data.expectedResult} for roll of ${
        data.rollValue
      } against mastered skill of modified value of ${data.skillTotalValue} ${
        (data.masterNeverThrows && 'when masterNeverThrows') || ''
      }`, function () {
        const updatedRollData = {
          ...masteredSkillRollData,
          totalValue: data.skillTotalValue,
        };
        const roll = { total: data.rollValue };
        const rollFeatures = getResultFeatures(roll);
        const result = getResult(rollFeatures, roll.total, updatedRollData);
        assert.equal(result, data.expectedResult);
      });
    });
  });

  describe('#getResult() with the tenth critical rule', function () {
    beforeEach(function () {
      stubRules({ criticalRule: CriticalRules.tenth });
    });

    it('criticals on 01-03 for 47% at Difficult -20 (27%)', function () {
      assert.deepEqual(
        [1, 2, 3].map((roll) => resultOf(roll, 47, 27)),
        [criticalSuccess, criticalSuccess, criticalSuccess],
      );
    });

    it('succeeds on 04-27 for 47% at Difficult -20 (27%)', function () {
      assert.deepEqual(
        [4, 11, 22, 27].map((roll) => resultOf(roll, 47, 27)),
        [success, success, success, success],
      );
    });

    it('criticals on 01 for 5%', function () {
      assert.deepEqual([resultOf(1, 5), resultOf(2, 5)], [criticalSuccess, success]);
    });

    it('never criticals with a Modified skill of 0', function () {
      assert.equal(resultOf(1, 30, 0), failure);
    });

    it('treats a successful 22 against 50% as a plain success', function () {
      assert.equal(resultOf(22, 50), success);
    });

    it('still fumbles on a failed double with the doubles fumble rule', function () {
      assert.equal(resultOf(77, 50), fumble);
    });
  });

  describe('#getResult() with the hundred fumble rule', function () {
    beforeEach(function () {
      stubRules({ fumbleRule: FumbleRules.hundred });
    });

    it('treats a failed 66 as a failure', function () {
      assert.equal(resultOf(66, 50), failure);
    });

    it('fumbles on 100', function () {
      assert.equal(resultOf(100, 50), fumble);
    });

    it('keeps doubles criticals with the doubles critical rule', function () {
      assert.equal(resultOf(22, 50), criticalSuccess);
    });
  });

  describe('#getResult() with Mastery off', function () {
    it('fumbles when a 100% skill rolls 100', function () {
      stubRules({ mastery: false });
      assert.equal(resultOf(100, 100), fumble);
    });

    it('criticals when a 100% skill rolls 05 with the tenth critical rule', function () {
      stubRules({ mastery: false, criticalRule: CriticalRules.tenth });
      assert.equal(resultOf(5, 100), criticalSuccess);
    });

    it('succeeds when a 100% skill rolls 50', function () {
      stubRules({ mastery: false });
      assert.equal(resultOf(50, 100), success);
    });

    it('fumbles on 100 against an uncapped Modified skill of 1000 with the tenth critical rule', function () {
      stubRules({ mastery: false, criticalRule: CriticalRules.tenth, fumbleRule: FumbleRules.hundred });
      assert.equal(resultOf(100, 1000), fumble);
    });
  });

  describe('#getResult() with Mastery on', function () {
    it('makes a Master roll an automatic critical, even 100', function () {
      assert.deepEqual([resultOf(50, 100), resultOf(100, 120, 100)], [criticalSuccess, criticalSuccess]);
    });

    it('fumbles on 100 for a skill modified up to 100%', function () {
      stubRules({ criticalRule: CriticalRules.tenth });
      assert.equal(resultOf(100, 50, 1000), fumble);
    });
  });

  describe('#isMaster()', function () {
    const masteryOn = { ...SrdRules, mastery: true };
    const masteryOff = { ...SrdRules, mastery: false };

    it('makes a 100% skill still at 100% after modifiers a Master while Mastery is on', function () {
      assert.equal(isMaster(100, 100, masteryOn), true);
    });

    it('makes nobody a Master while Mastery is off', function () {
      assert.equal(isMaster(120, 120, masteryOff), false);
    });

    it('does not make a Master of a 100% skill modified below 100%', function () {
      assert.equal(isMaster(100, 80, masteryOn), false);
    });

    it('does not make a Master of a skill only modified up to 100%', function () {
      assert.equal(isMaster(90, 110, masteryOn), false);
    });

    it('reads Mastery from the given rules, not CONFIG.OQ.Rules', function () {
      stubRules({ mastery: false });
      assert.equal(isMaster(100, 100, masteryOn), true);
    });
  });

  describe('#evaluateTestRoll() Mastery flag', function () {
    let savedRoll;

    before(function () {
      savedRoll = globalThis.Roll;
      globalThis.Roll = class {
        async evaluate() {
          this.total = 50;
          return this;
        }
      };
    });

    after(function () {
      if (savedRoll === undefined) delete globalThis.Roll;
      else globalThis.Roll = savedRoll;
    });

    const masterRollData = { value: 100, mastered: true, messageMode: 'public' };

    it('marks a Master with Mastery on', async function () {
      const { mastered, rollResult } = await evaluateTestRoll(masterRollData);
      assert.deepEqual({ mastered, rollResult }, { mastered: true, rollResult: criticalSuccess });
    });

    it('marks nobody a Master with Mastery off', async function () {
      stubRules({ mastery: false });
      const { mastered, rollResult } = await evaluateTestRoll(masterRollData);
      assert.deepEqual({ mastered, rollResult }, { mastered: false, rollResult: success });
    });

    it('rolls a skill raised to 100 only by an effect normally: learned 98, effective 100', async function () {
      const { mastered, rollResult } = await evaluateTestRoll({
        value: 100,
        learnedValue: 98,
        mastered: false,
        messageMode: 'public',
      });
      assert.deepEqual({ mastered, rollResult }, { mastered: false, rollResult: success });
    });
  });

  describe('#evaluateTestRoll() Modified skill', function () {
    let savedGlobals;

    beforeEach(function () {
      savedGlobals = { CONFIG: globalThis.CONFIG, Roll: globalThis.Roll };
      globalThis.Roll = class {
        async evaluate() {
          this.total = 50;
          return this;
        }
      };
    });

    afterEach(function () {
      globalThis.CONFIG = savedGlobals.CONFIG;
      globalThis.Roll = savedGlobals.Roll;
    });

    const withSkillCap = (skillCap) => {
      globalThis.CONFIG = { OQ: { RollConfig, Rules: { ...SrdRules, skillCap } } };
    };

    const difficult = { key: 'difficult', value: -20 };

    const rows = [
      [false, 120, difficult, 100],
      [false, 150, undefined, 150],
      [true, 150, undefined, 100],
    ];

    const easy = { key: 'easy', value: 20 };

    it('adds difficulty, the magic modifier and the other modifier: 60 at +20, magic -30, other +5 → 55', async function () {
      withSkillCap(true);
      const { totalValue } = await evaluateTestRoll({
        value: 60,
        difficulty: easy,
        magicModifier: { value: -30 },
        mod: 5,
        messageMode: 'public',
      });
      assert.equal(totalValue, 55);
    });

    it('rolls skill 60 at difficulty +20 with +20 and -30 effects against 50', async function () {
      withSkillCap(true);
      const { totalValue } = await evaluateTestRoll({
        value: 60,
        difficulty: easy,
        magicModifier: { value: -30, applied: { name: 'Cursed', value: -30 } },
        messageMode: 'public',
      });
      assert.equal(totalValue, 50);
    });

    it('applies no magic modifier on a tie', async function () {
      withSkillCap(true);
      const { totalValue } = await evaluateTestRoll({
        value: 60,
        magicModifier: { value: 0, tie: [{ value: 20 }, { value: -20 }] },
        messageMode: 'public',
      });
      assert.equal(totalValue, 60);
    });

    it('rolls skill 95 with Enhance Skill +10 against 100, not as a Master', async function () {
      withSkillCap(true);
      const { totalValue, mastered, rollResult } = await evaluateTestRoll({
        value: 95,
        learnedValue: 95,
        // As if the skill were marked mastered: the learned 95 alone must keep the test from being a Master's.
        mastered: true,
        magicModifier: { value: 10 },
        messageMode: 'public',
      });
      assert.deepEqual({ totalValue, mastered, rollResult }, { totalValue: 100, mastered: false, rollResult: success });
    });

    it('counts a ticked conditional choice: skill 60 with conditional +20 is 60 unticked, 80 ticked', async function () {
      withSkillCap(true);
      const rollData = { value: 60, magicModifier: { value: 0 }, messageMode: 'public' };
      const choice = { effectId: 'str', name: 'Strength', type: 'add', value: 20, condition: 'STR-based' };
      const total = async (selected) =>
        (await evaluateTestRoll({ ...rollData, ...withConditionalChoices(rollData, selected) })).totalValue;

      assert.equal(await total([]), 60);
      assert.equal(await total([choice]), 80);
    });

    it('rolls 60 at +20 with +20 against a ticked conditional -30 against 50', async function () {
      withSkillCap(true);
      const rollData = {
        value: 60,
        difficulty: easy,
        magicModifier: { value: 20, applied: { name: 'Blessed', value: 20 } },
        messageMode: 'public',
      };
      const selected = [{ effectId: 'c', name: 'Cursed', type: 'add', value: -30, condition: 'At night' }];
      const { totalValue } = await evaluateTestRoll({ ...rollData, ...withConditionalChoices(rollData, selected) });

      assert.equal(totalValue, 50);
    });

    it('rolls Close Combat 65 under Demoralise ×0.5 against 32', async function () {
      withSkillCap(true);
      const { totalValue } = await evaluateTestRoll({
        value: 65,
        skillMultiplier: { value: 0.5, contributions: [{ name: 'Demoralise', value: 0.5 }] },
        messageMode: 'public',
      });
      assert.equal(totalValue, 32);
    });

    it('multiplies the skill before difficulty and the magic modifier: 65 ×0.5, +20, +10 → 62', async function () {
      withSkillCap(true);
      const { totalValue } = await evaluateTestRoll({
        value: 65,
        difficulty: easy,
        skillMultiplier: { value: 0.5 },
        magicModifier: { value: 10 },
        messageMode: 'public',
      });
      assert.equal(totalValue, 62);
    });

    rows.forEach(([skillCap, value, difficulty, expected]) => {
      it(`should roll a ${value}% skill${
        difficulty ? ' at Difficult' : ''
      } against ${expected} when skillCap is ${skillCap}`, async function () {
        withSkillCap(skillCap);
        const { totalValue } = await evaluateTestRoll({ value, difficulty, messageMode: 'public' });
        assert.equal(totalValue, expected);
      });
    });
  });

  describe('#hasMatchingChoice(), which makes a quick roll open its dialog', function () {
    const stealth = { id: 'stealth', slug: 'stealth', group: 'resistance', formula: '@dex+10' };
    const effect = (name, selector, more) => ({
      id: name,
      name,
      description: `<p>${name} rules.</p>`,
      disabled: false,
      system: { changes: selector ? [{ target: 'skillTest', type: 'add', value: -20, selector, ...more }] : [] },
    });
    const all = { type: 'all', value: '' };
    const combat = { type: 'group', value: 'combat' };
    const conditional = { conditional: true, condition: 'Next test' };
    const opens = (...effects) =>
      hasMatchingChoice({ value: 50, ...skillTestOptions(stealth, activeEffectChanges(effects), effects) });

    it('is true when a conditional change matches the test, also beside others', function () {
      assert.equal(opens(effect('Hinder', all, conditional)), true);
      assert.equal(opens(effect('Cursed', all), effect('Favour'), effect('Hinder', all, conditional)), true);
    });

    it('is false with only unconditional changes or reminders', function () {
      assert.equal(opens(effect('Cursed', all)), false);
      assert.equal(opens(effect('Favour')), false);
      assert.equal(opens(), false);
    });

    it('is false when the conditional change matches another test or its effect is disabled', function () {
      assert.equal(opens(effect('Grace', combat, conditional)), false);
      assert.equal(opens({ ...effect('Hinder', all, conditional), disabled: true }), false);
    });

    it('is false for an item without a test, which has no choices', function () {
      assert.equal(hasMatchingChoice({}), false);
    });
  });
});
