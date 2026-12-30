import assert from 'assert';
import {
  activeEffectChanges,
  attributeContribution,
  effectiveCharacteristics,
  normalMaximums,
  skillTestModifier,
  skillTestMultiplier,
  skillValues,
  weaponDamage,
} from '../src/module/utils/effect-calculations.js';
import { ACTOR_TARGETS, eligibleStates, passiveInactiveReason } from '../src/module/utils/effect-vocabulary.js';
import { SrdRules } from '../src/module/consts/rules-config.js';
import { effect, ap, mr, weaponDamageChange, thisItem, passive, skillTest, selectedTest } from './helpers/effects.js';

function characteristic(target, type, value, minimum) {
  return { key: '', target, type, value, ...(minimum === undefined ? {} : { minimum }), phase: 'initial' };
}

describe('effect-calculations.js', function () {
  describe('#activeEffectChanges()', function () {
    it("carries the identity, name, source name and rules text of each change's effect", function () {
      const protection = effect('prot', 'Protection 3', [ap('add', 3)], {
        sourceName: 'Protection',
        description: '<p>+1 AP per magnitude.</p>',
      });

      assert.deepStrictEqual(activeEffectChanges([protection]), [
        {
          effectId: 'prot',
          name: 'Protection 3',
          sourceName: 'Protection',
          rulesText: '<p>+1 AP per magnitude.</p>',
          target: 'ap',
          type: 'add',
          value: 3,
        },
      ]);
    });

    it('leaves out "apply to recipient" templates, enabled or not: they wait for a cast to be applied', function () {
      const dormant = (disabled) =>
        effect('tmpl', 'Protection', [ap('add', 1)], {
          disabled,
          system: { role: 'applyToRecipient', changes: [ap('add', 1)] },
        });

      assert.deepStrictEqual(activeEffectChanges([dormant(false), dormant(true)]), []);
    });

    it('leaves out changes that change nothing: adding 0 or multiplying by 1', function () {
      const changes = activeEffectChanges([effect('new', 'New effect', [ap('add', 0), ap('multiply', 1)])]);

      assert.deepStrictEqual(changes, []);
    });
  });

  describe('#activeEffectChanges() for owner passives', function () {
    const ringOf = (id, definition) => ({ ...definition, parent: { id, name: `Ring ${id}` } });
    const ward = passive('ward', 'Protection', [ap('add', 2)], { sourceName: 'Temple' });

    it('names the item as the source and tells copies of one definition on two items apart', function () {
      const changes = activeEffectChanges([ringOf('A', ward), ringOf('B', ward)]);

      assert.deepStrictEqual(
        changes.map(({ effectId, sourceName }) => [effectId, sourceName]),
        [
          ['A.ward', 'Ring A'],
          ['B.ward', 'Ring B'],
        ],
      );
      assert.strictEqual(attributeContribution('ap', 1, changes).value, 5);
    });

    it('leaves out a suppressed passive', function () {
      assert.deepStrictEqual(activeEffectChanges([{ ...ringOf('A', ward), active: false }]), []);
    });

    it("applies an ability's passive by its switch alone", function () {
      const troll = { type: 'specialAbility', id: 'hide', name: 'Thick hide', system: {} };
      const apOf = (disabled) => {
        const hide = { ...passive('hide', 'Hide', [ap('add', 2)], { disabled }), parent: troll };
        assert.strictEqual(eligibleStates(hide, troll.type), undefined);
        assert.strictEqual(passiveInactiveReason(hide, troll), disabled ? 'disabled' : undefined);
        return attributeContribution('ap', 1, activeEffectChanges([hide])).value;
      };

      assert.deepStrictEqual([false, true, false].map(apOf), [3, 1, 3]);
    });

    it("adds a weapon's own passive to every weapon once, not again as its item-local term", function () {
      const fury = { ...passive('fury', 'Fury', [weaponDamageChange('+1')]), parent: { id: 'axe', name: 'Axe' } };
      const changes = activeEffectChanges([fury]);

      assert.strictEqual(weaponDamage({ formula: '1d8', dm: '' }, changes, [fury]).formula, '1d8 +1');
      assert.strictEqual(weaponDamage({ formula: '1d6', dm: '' }, changes, []).formula, '1d6 +1');
    });
  });

  describe('#attributeContribution()', function () {
    it('adds Protection 3 on top of 2 AP', function () {
      const changes = activeEffectChanges([
        effect('prot', 'Protection 3', [ap('add', 3)], { sourceName: 'Protection' }),
      ]);

      assert.deepStrictEqual(attributeContribution('ap', 2, changes), {
        value: 5,
        unmodified: 2,
        needsReview: false,
        contributions: [{ effectId: 'prot', name: 'Protection 3', sourceName: 'Protection', type: 'add', value: 3 }],
      });
    });

    it('ignores disabled effects, suppressed effects and changes not managed by OpenQuest', function () {
      const changes = activeEffectChanges([
        effect('off', 'Protection 3', [ap('add', 3)], { disabled: true }),
        // An effect document reports suppression through `active`.
        effect('sup', 'Shield ring', [ap('add', 2)], { active: false }),
        effect('macro', 'Old macro bonus', [{ key: 'system.attributes.ap.mod', type: 'add', value: 2 }]),
      ]);

      const result = attributeContribution('ap', 2, changes);

      assert.strictEqual(result.value, 2);
      assert.deepStrictEqual(result.contributions, []);
    });

    it('multiplies AP and rounds down: 5 AP halved is 2', function () {
      const changes = activeEffectChanges([effect('half', 'Weakened armour', [ap('multiply', 0.5)])]);

      const result = attributeContribution('ap', 5, changes);

      assert.strictEqual(result.value, 2);
      assert.deepStrictEqual(result.contributions, [
        { effectId: 'half', name: 'Weakened armour', sourceName: '', type: 'multiply', value: 0.5 },
      ]);
    });

    it('multiplies the unmodified value before adding, and lists mixed contributions for review', function () {
      // Listed out of application order on purpose.
      const changes = activeEffectChanges([
        effect('prot', 'Protection 3', [ap('add', 3)]),
        effect('double', 'Hardened skin', [ap('multiply', 2)]),
      ]);

      const result = attributeContribution('ap', 4, changes);

      assert.strictEqual(result.value, 11);
      assert.strictEqual(result.needsReview, true);
      assert.deepStrictEqual(
        result.contributions.map(({ effectId, type, value }) => [effectId, type, value]),
        [
          ['double', 'multiply', 2],
          ['prot', 'add', 3],
        ],
      );
    });

    it('replaces the result with an override, still listing the overridden addition', function () {
      const changes = activeEffectChanges([
        effect('set', 'Stone form', [ap('override', 8)]),
        effect('prot', 'Protection 3', [ap('add', 3)]),
      ]);

      const result = attributeContribution('ap', 2, changes);

      assert.strictEqual(result.value, 8);
      assert.strictEqual(result.needsReview, false);
      assert.deepStrictEqual(
        result.contributions.map(({ effectId, type, value }) => [effectId, type, value]),
        [
          ['prot', 'add', 3],
          ['set', 'override', 8],
        ],
      );
    });

    it('uses the highest of several overrides, whatever their order, and lists them all for review', function () {
      const low = effect('low', 'Brittle hide', [ap('override', 1)]);
      const high = effect('high', 'Stone form', [ap('override', 8)]);

      for (const effects of [
        [low, high],
        [high, low],
      ]) {
        const result = attributeContribution('ap', 2, activeEffectChanges(effects));

        assert.strictEqual(result.value, 8);
        assert.strictEqual(result.needsReview, true);
        assert.deepStrictEqual(result.contributions.map(({ effectId }) => effectId).sort(), ['high', 'low']);
      }
    });

    it('sums several sources of the same operation, listing each', function () {
      const changes = activeEffectChanges([
        effect('prot', 'Protection 3', [ap('add', 3)], { sourceName: 'Protection' }),
        effect('bless', 'Blessing', [ap('add', 1), ap('add', 1)]),
      ]);

      const result = attributeContribution('ap', 2, changes);

      assert.strictEqual(result.value, 7);
      assert.strictEqual(result.needsReview, false);
      assert.deepStrictEqual(
        result.contributions.map(({ name, sourceName, value }) => [name, sourceName, value]),
        [
          ['Protection 3', 'Protection', 3],
          ['Blessing', '', 1],
          ['Blessing', '', 1],
        ],
      );
    });

    it('leaves the value unchanged without contributions', function () {
      assert.deepStrictEqual(attributeContribution('ap', 2, []), {
        value: 2,
        unmodified: 2,
        needsReview: false,
        contributions: [],
      });
    });

    it('reads amounts stored as text by a macro as numbers and skips ones that are not numbers', function () {
      const changes = activeEffectChanges([effect('macro', 'Macro protection', [ap('add', '3'), ap('add', 'lots')])]);

      const result = attributeContribution('ap', 2, changes);

      assert.strictEqual(result.value, 5);
      assert.deepStrictEqual(
        result.contributions.map(({ value }) => value),
        [3],
      );
    });
  });

  describe('#attributeContribution() for movement', function () {
    it('adds Mobility 2 (+4m) to a movement rate of 15', function () {
      const changes = activeEffectChanges([effect('mob', 'Mobility 2', [mr('add', 4)], { sourceName: 'Mobility' })]);

      assert.deepStrictEqual(attributeContribution('mr', 15, changes), {
        value: 19,
        unmodified: 15,
        needsReview: false,
        contributions: [{ effectId: 'mob', name: 'Mobility 2', sourceName: 'Mobility', type: 'add', value: 4 }],
      });
    });

    it('keeps fractional movement from a multiplier: 15m halved is 7.5m', function () {
      const changes = activeEffectChanges([effect('half', 'Hobbled', [mr('multiply', 0.5)])]);

      assert.strictEqual(attributeContribution('mr', 15, changes).value, 7.5);
    });

    it('multiplies without floating point noise: 9m × 1.2 is 10.8m', function () {
      const changes = activeEffectChanges([effect('fast', 'Fleet', [mr('multiply', 1.2)])]);

      assert.strictEqual(attributeContribution('mr', 9, changes).value, 10.8);
    });

    it('subtracts Slow 3 (−6m) from 15m: 9m', function () {
      const changes = activeEffectChanges([effect('slow', 'Slow 3', [mr('add', -6, 1)], { sourceName: 'Slow' })]);

      assert.strictEqual(attributeContribution('mr', 15, changes).value, 9);
    });

    it("never takes Slow 8 (−16m) below its 1m minimum, showing the minimum with Slow's contribution", function () {
      const changes = activeEffectChanges([effect('slow', 'Slow 8', [mr('add', -16, 1)], { sourceName: 'Slow' })]);

      assert.deepStrictEqual(attributeContribution('mr', 15, changes), {
        value: 1,
        unmodified: 15,
        needsReview: false,
        minimum: 1,
        contributions: [{ effectId: 'slow', name: 'Slow 8', sourceName: 'Slow', type: 'add', value: -16, minimum: 1 }],
      });
    });

    it('applies the minimum after an override', function () {
      const changes = activeEffectChanges([
        effect('root', 'Rooted', [mr('override', 0)]),
        effect('slow', 'Slow 1', [mr('add', -2, 1)]),
      ]);

      assert.strictEqual(attributeContribution('mr', 15, changes).value, 1);
    });

    it('uses the highest of several minimums', function () {
      const changes = activeEffectChanges([
        effect('slow', 'Slow 8', [mr('add', -16, 1)]),
        effect('mire', 'Mire', [mr('add', -2, 3)]),
      ]);

      const result = attributeContribution('mr', 15, changes);

      assert.strictEqual(result.value, 3);
      assert.strictEqual(result.minimum, 3);
    });

    it('lists Mobility 2 and Slow 3 together: 15m + 4m − 6m is 13m', function () {
      const changes = activeEffectChanges([
        effect('mob', 'Mobility 2', [mr('add', 4)], { sourceName: 'Mobility' }),
        effect('slow', 'Slow 3', [mr('add', -6, 1)], { sourceName: 'Slow' }),
      ]);

      const result = attributeContribution('mr', 15, changes);

      assert.strictEqual(result.value, 13);
      assert.deepStrictEqual(
        result.contributions.map(({ name, sourceName, value }) => [name, sourceName, value]),
        [
          ['Mobility 2', 'Mobility', 4],
          ['Slow 3', 'Slow', -6],
        ],
      );
    });

    it('never raises movement already below the minimum: Slow 1 on 0m leaves 0m', function () {
      const changes = activeEffectChanges([effect('slow', 'Slow 1', [mr('add', -2, 1)])]);

      assert.strictEqual(attributeContribution('mr', 0, changes).value, 0);
    });

    it('leaves out a change that only sets a minimum, since it cannot change anything', function () {
      const changes = activeEffectChanges([effect('floor', 'Sure-footed', [mr('add', 0, 5)])]);

      assert.deepStrictEqual(changes, []);
    });

    it('ignores a minimum stored on a target without minimums', function () {
      const changes = activeEffectChanges([effect('prot', 'Protection 3', [{ ...ap('add', 3), minimum: 9 }])]);

      const result = attributeContribution('ap', 2, changes);

      assert.strictEqual(result.value, 5);
      assert.strictEqual(result.minimum, undefined);
      assert.strictEqual(result.contributions[0].minimum, undefined);
    });

    it('sets movement with an override', function () {
      const changes = activeEffectChanges([effect('root', 'Rooted', [mr('override', 0)])]);

      assert.strictEqual(attributeContribution('mr', 15, changes).value, 0);
    });
  });

  describe('#effectiveCharacteristics()', function () {
    it('halves INT 13 and rounds down: 6', function () {
      const changes = activeEffectChanges([effect('hal', 'Befuddled', [characteristic('int', 'multiply', 0.5)])]);

      const { int } = effectiveCharacteristics({ int: 13 }, changes);

      assert.deepStrictEqual([int.value, int.unmodified], [6, 13]);
    });

    it('never takes Diminish INT 20 (−20) below its minimum of 1', function () {
      const changes = activeEffectChanges([effect('dim', 'Diminish INT', [characteristic('int', 'add', -20, 1)])]);

      assert.strictEqual(effectiveCharacteristics({ int: 13 }, changes).int.value, 1);
    });

    it('halves STR 13 and rounds down before adding Enhance STR +2: 8, listed for review', function () {
      const changes = activeEffectChanges([
        effect('enh', 'Enhance STR', [characteristic('str', 'add', 2)]),
        effect('wea', 'Weakness', [characteristic('str', 'multiply', 0.5)]),
      ]);

      const { str } = effectiveCharacteristics({ str: 13 }, changes);

      assert.deepStrictEqual(
        [str.value, str.needsReview, str.contributions.map(({ name }) => name)],
        [8, true, ['Weakness', 'Enhance STR']],
      );
    });

    it('changes only the characteristic a change names', function () {
      const changes = activeEffectChanges([effect('enh', 'Enhance STR', [characteristic('str', 'add', 2)])]);

      const { str, siz } = effectiveCharacteristics({ str: 12, siz: 13 }, changes);

      assert.deepStrictEqual([str.value, siz.value, siz.contributions], [14, 13, []]);
    });
  });

  describe('#normalMaximums()', function () {
    const maximum = (target, value) => ({ key: '', target, type: 'add', value, phase: 'initial' });
    const maximums = (effects, mods = { hp: 0, mp: 0 }) => {
      const changes = activeEffectChanges(effects);
      return normalMaximums(effectiveCharacteristics({ siz: 10, con: 10, pow: 10 }, changes), mods, changes);
    };
    const values = (...args) => {
      const { hp, mp } = maximums(...args);
      return { hp: hp.value, mp: mp.value };
    };

    it('raises the HP normal maximum with Enhance CON +4: 10 becomes 12', function () {
      const enhance = effect('enh', 'Enhance CON', [characteristic('con', 'add', 4)]);

      assert.deepStrictEqual(values([enhance]), { hp: 12, mp: 10 });
      assert.strictEqual(maximums([enhance]).hp.unmodified, 10);
    });

    it('keeps the MP normal maximum at unmodified POW under Enhance POW +3', function () {
      const enhance = effect('enh', 'Enhance POW', [characteristic('pow', 'add', 3)]);

      assert.deepStrictEqual(values([enhance]), { hp: 10, mp: 10 });
    });

    it('adds the native HP and MP modifiers', function () {
      assert.deepStrictEqual(values([], { hp: 2, mp: -1 }), { hp: 12, mp: 9 });
    });

    it('adds direct maximum changes, after the round-up of the CON and SIZ formula', function () {
      const effects = [
        effect('bless', 'Blessing', [maximum('hpMax', 4), maximum('mpMax', -3)]),
        effect('enh', 'Enhance CON', [characteristic('con', 'add', 1)]),
      ];

      // (10 + 11) / 2 rounds up to 11, plus 4.
      assert.deepStrictEqual(values(effects), { hp: 15, mp: 7 });
    });

    it('reports the value without effects and the direct contributions', function () {
      const { hp, mp } = maximums([effect('bless', 'Blessing', [maximum('hpMax', 4)])], { hp: 1, mp: 0 });

      assert.strictEqual(hp.unmodified, 11);
      assert.deepStrictEqual(
        hp.contributions.map(({ name, type, value }) => ({ name, type, value })),
        [{ name: 'Blessing', type: 'add', value: 4 }],
      );
      assert.deepStrictEqual(mp.contributions, []);
    });

    it('keeps maximums whole, so a fractional change cannot gain points by toggling', function () {
      assert.deepStrictEqual(values([effect('odd', 'Odd', [maximum('hpMax', 1.5)])]), { hp: 11, mp: 10 });
    });
  });

  describe('#skillValues()', function () {
    const uncapped = { ...SrdRules, skillCap: false };

    it('keeps Deception learned at 98 under Enhance DEX +4: effective 102, not a Master', function () {
      // Deception `@dex+@int` with DEX 14 and INT 14, advanced by 70; Enhance DEX +4 makes DEX 18.
      const values = skillValues({ base: 32, learnedBase: 28, advancement: 70 }, uncapped);

      assert.deepStrictEqual(
        [values.value, values.learnedValue, values.mastered, values.changedByEffects],
        [102, 98, false, true],
      );
    });

    it('caps the effective value under the skill cap: 100, still not a Master', function () {
      const values = skillValues({ base: 32, learnedBase: 28, advancement: 70 }, SrdRules);

      assert.deepStrictEqual([values.value, values.learnedValue, values.mastered], [100, 98, false]);
    });

    it('makes a learned 100 skill a Master', function () {
      const values = skillValues({ base: 30, learnedBase: 30, advancement: 70 }, SrdRules);

      assert.deepStrictEqual([values.value, values.mastered, values.changedByEffects], [100, true, false]);
    });

    it('does not make a learned 100 skill a Master while Diminish takes it below 100', function () {
      const values = skillValues({ base: 26, learnedBase: 30, advancement: 70 }, SrdRules);

      assert.deepStrictEqual([values.value, values.learnedValue, values.mastered], [96, 100, false]);
    });

    it('makes nobody a Master while Mastery is off', function () {
      const values = skillValues({ base: 30, learnedBase: 30, advancement: 70 }, { ...SrdRules, mastery: false });

      assert.strictEqual(values.mastered, false);
    });

    it('never goes below 0', function () {
      const values = skillValues({ base: -10, learnedBase: 4, advancement: 0 }, SrdRules);

      assert.deepStrictEqual([values.value, values.learnedValue], [0, 4]);
    });
  });

  describe('#weaponDamage()', function () {
    const sword = { formula: '1D8', dm: '+1D4' };

    it("adds sword A's local +1D4 after the Damage Modifier and lists it", function () {
      const enchanted = thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4')], { sourceName: 'Smith' });

      assert.deepStrictEqual(weaponDamage(sword, [], [enchanted]), {
        formula: '1D8 +1D4 +1D4',
        unmodified: '1D8 +1D4',
        contributions: [{ effectId: 'ench', name: 'Enchanted edge', sourceName: 'Smith', term: '+1D4' }],
      });
    });

    it("keeps sword A's local term off sword B, which shares its skill", function () {
      const swordA = [thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4')])];

      assert.strictEqual(weaponDamage(sword, [], swordA).formula, '1D8 +1D4 +1D4');
      assert.deepStrictEqual(weaponDamage(sword, [], []), {
        formula: '1D8 +1D4',
        unmodified: '1D8 +1D4',
        contributions: [],
      });
    });

    it('reads only "this item" definitions of the weapon, enabled and not suppressed', function () {
      const legacy = effect('old', 'Transferred bonus', [weaponDamageChange('1D6')]);
      const disabled = thisItem('off', 'Dormant edge', [weaponDamageChange('1D4')], { disabled: true });
      const suppressed = { ...thisItem('sup', 'Suppressed edge', [weaponDamageChange('1D4')]), active: false };

      assert.strictEqual(weaponDamage(sword, [], [legacy, disabled, suppressed]).formula, '1D8 +1D4');
    });

    it('adds terms to a weapon without the Damage Modifier, and to one with no formula of its own', function () {
      const edge = [thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4')])];

      assert.strictEqual(weaponDamage({ formula: '1D6', dm: '' }, [], edge).formula, '1D6 +1D4');
      assert.strictEqual(weaponDamage({ formula: '', dm: '' }, [], edge).formula, '+1D4');
    });

    it('writes terms signed, without spaces, with capital dice, and skips blank or unreadable ones', function () {
      const edge = [
        thisItem('ench', 'Mixed edge', [
          weaponDamageChange(' 1d4 + 1 '),
          weaponDamageChange('-1'),
          weaponDamageChange(''),
          weaponDamageChange('@str'),
          weaponDamageChange('1D4+'),
        ]),
      ];

      assert.strictEqual(weaponDamage({ formula: '1D8', dm: '' }, [], edge).formula, '1D8 +1D4+1 -1');
    });

    describe('with actor-wide damage terms', function () {
      const strength = effect('str', 'Strength 2', [weaponDamageChange('2')], { sourceName: 'Strength' });
      const changes = (...effects) => activeEffectChanges(effects, ACTOR_TARGETS);

      it('adds Strength +2 after the Damage Modifier and lists it', function () {
        assert.deepStrictEqual(weaponDamage(sword, changes(strength), []), {
          formula: '1D8 +1D4 +2',
          unmodified: '1D8 +1D4',
          contributions: [{ effectId: 'str', name: 'Strength 2', sourceName: 'Strength', term: '+2' }],
        });
      });

      it("combines several sources, the weapon's own terms first", function () {
        const unit = effect('unit', 'Enhance Unit', [weaponDamageChange('1D6')]);
        const edge = thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4')]);
        const result = weaponDamage(sword, changes(strength, unit), [edge]);

        assert.strictEqual(result.formula, '1D8 +1D4 +1D4 +2 +1D6');
        assert.deepStrictEqual(
          result.contributions.map(({ name }) => name),
          ['Enchanted edge', 'Strength 2', 'Enhance Unit'],
        );
      });

      it('ignores other changes and disabled effects', function () {
        const disabled = effect('off', 'Ended', [weaponDamageChange('1D6')], { disabled: true });
        const armour = effect('ap', 'Protection', [ap('add', 3)]);

        assert.strictEqual(weaponDamage(sword, changes(disabled, armour), []).formula, '1D8 +1D4');
      });

      it('adds nothing to a weapon with a blank damage formula, whatever the Damage Modifier', function () {
        const edge = thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4')]);

        assert.strictEqual(weaponDamage({ formula: '', dm: '' }, changes(strength), []).formula, '');
        assert.strictEqual(weaponDamage({ formula: '', dm: '+1D4' }, changes(strength), []).formula, '+1D4');
        assert.strictEqual(weaponDamage({ formula: '', dm: '' }, changes(strength), [edge]).formula, '+1D4');
      });

      it('adds nothing for a zero, such as a row whose target was just chosen', function () {
        const added = effect('new', 'New effect', [weaponDamageChange('0')]);

        assert.deepStrictEqual(weaponDamage(sword, changes(added), []).contributions, []);
      });
    });
  });

  describe('status markers', function () {
    const demoralise = effect('dem', 'Demoralise', [
      ap('add', 3),
      mr('add', -5),
      weaponDamageChange('1D4'),
      selectedTest({ type: 'group', value: 'combat' }, 0.5, 'multiply'),
    ]);
    const marked = { ...demoralise, statuses: ['prone', 'paralysis', 'stun'] };
    const proneMarker = { ...effect('oqConditionProne', 'Prone', []), statuses: ['prone'] };

    it('of an effect do not change what it contributes', function () {
      const changes = activeEffectChanges([marked]);

      assert.deepStrictEqual(changes, activeEffectChanges([demoralise]));
      assert.strictEqual(attributeContribution('ap', 2, changes).value, 5);
      assert.strictEqual(attributeContribution('mr', 15, changes).value, 10);
      assert.strictEqual(weaponDamage({ formula: '1D8', dm: '' }, changes, []).formula, '1D8 +1D4');
      assert.strictEqual(skillTestMultiplier({ id: 'cc', group: 'combat' }, changes).value, 0.5);
    });

    it('of the same condition on several effects stack nothing: +3 AP over 2 stays 5', function () {
      const changes = activeEffectChanges([marked, proneMarker]);

      assert.strictEqual(attributeContribution('ap', 2, changes).value, 5);
      assert.strictEqual(skillTestMultiplier({ id: 'cc', group: 'combat' }, changes).value, 0.5);
      assert.deepStrictEqual(activeEffectChanges([proneMarker]), []);
    });
  });

  describe('combat order', function () {
    const order = (value) => ({ key: '', target: 'combatOrder', type: 'add', value, phase: 'initial' });

    it('adds Coordination to the declared value, apart from skill test modifiers', function () {
      const changes = activeEffectChanges([
        effect('coord', 'Coordination', [order(20), skillTest('dodge', 20)], { sourceName: 'Coordination' }),
        effect('fan', 'Fanaticism', [selectedTest({ type: 'all', value: '' }, 30)]),
      ]);

      const result = attributeContribution('combatOrder', 50, changes);
      assert.deepStrictEqual(
        { value: result.value, contributions: result.contributions },
        {
          value: 70,
          contributions: [
            { effectId: 'coord', name: 'Coordination', sourceName: 'Coordination', type: 'add', value: 20 },
          ],
        },
      );
      assert.strictEqual(skillTestModifier({ id: 'cc', group: 'combat' }, changes).value, 30);
    });
  });
});
