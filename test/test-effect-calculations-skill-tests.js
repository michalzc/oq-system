import assert from 'assert';
import {
  activeEffectChanges,
  skillTestContributions,
  skillTestModifier,
  skillTestMultiplier,
  skillTestOptions,
  weaponTestContributions,
  withConditionalChoices,
} from '../src/module/utils/effect-calculations.js';
import { effectListEntry } from '../src/module/utils/effect-editing.js';
import {
  effect,
  ap,
  weaponDamageChange,
  thisItem,
  passive,
  skillTest,
  selectedTest,
  conditionalTest,
  onAthletics,
  onCharacteristic,
} from './helpers/effects.js';

function weaponHitChange(value) {
  return { key: '', target: 'weaponHit', type: 'add', value, phase: 'initial' };
}

describe('effect-calculations.js: skill tests', function () {
  describe('#skillTestModifier()', function () {
    const stealth = { id: 'stealth' };

    it('applies a modifier bound to the tested skill, with its source', function () {
      const changes = activeEffectChanges([
        effect('enh', 'Enhance Stealth', [skillTest('stealth', 10)], { sourceName: 'Enhance Skill' }),
      ]);

      assert.deepStrictEqual(skillTestModifier(stealth, changes), {
        value: 10,
        applied: { effectId: 'enh', name: 'Enhance Stealth', sourceName: 'Enhance Skill', value: 10 },
        tie: undefined,
      });
    });

    it('ignores modifiers bound to another skill, even a same-named one', function () {
      const changes = activeEffectChanges([effect('enh', 'Enhance Stealth', [skillTest('oldStealth', 10)])]);

      assert.deepStrictEqual(skillTestModifier(stealth, changes), { value: 0, applied: undefined, tie: undefined });
    });

    it('applies only the strongest of several modifiers: +20 and -30 give -30', function () {
      const changes = activeEffectChanges([
        effect('bless', 'Blessed', [skillTest('stealth', 20)]),
        effect('curse', 'Cursed', [skillTest('stealth', -30)]),
      ]);

      const { value, applied } = skillTestModifier(stealth, changes);
      assert.deepStrictEqual({ value, name: applied.name }, { value: -30, name: 'Cursed' });
    });

    it('applies one of two equal modifiers of the same sign, not their sum', function () {
      const changes = activeEffectChanges([
        effect('a', 'Enhance A', [skillTest('stealth', 10)]),
        effect('b', 'Enhance B', [skillTest('stealth', 10)]),
      ]);

      const { value, applied } = skillTestModifier(stealth, changes);
      assert.deepStrictEqual({ value, name: applied.name }, { value: 10, name: 'Enhance A' });
    });

    it('reports equal and opposite modifiers as a tie with both sources and applies neither', function () {
      const changes = activeEffectChanges([
        effect('bless', 'Blessed', [skillTest('stealth', 20)]),
        effect('curse', 'Cursed', [skillTest('stealth', -20)], { sourceName: 'Curse' }),
      ]);

      assert.deepStrictEqual(skillTestModifier(stealth, changes), {
        value: 0,
        applied: undefined,
        tie: [
          { effectId: 'bless', name: 'Blessed', sourceName: '', value: 20 },
          { effectId: 'curse', name: 'Cursed', sourceName: 'Curse', value: -20 },
        ],
      });
    });

    it('reports no tie when a stronger modifier outweighs an equal and opposite pair', function () {
      const changes = activeEffectChanges([
        effect('a', 'Plus 20', [skillTest('stealth', 20)]),
        effect('b', 'Minus 20', [skillTest('stealth', -20)]),
        effect('c', 'Plus 30', [skillTest('stealth', 30)]),
      ]);

      const { value, tie } = skillTestModifier(stealth, changes);
      assert.deepStrictEqual({ value, tie }, { value: 30, tie: undefined });
    });

    it('ignores disabled effects and changes without a chosen skill', function () {
      const changes = activeEffectChanges([
        effect('off', 'Dormant', [skillTest('stealth', 10)], { disabled: true }),
        effect('new', 'Unbound', [{ ...skillTest('stealth', 10), selector: null }]),
      ]);

      assert.strictEqual(skillTestModifier(stealth, changes).value, 0);
    });
  });

  describe('skill group and all-skills selectors', function () {
    const closeCombat = { id: 'cc', group: 'combat' };
    const dodge = { id: 'dodge', group: 'resistance' };
    const ability = {};

    it('applies a group modifier to tests of skills in the group only', function () {
      const changes = activeEffectChanges([
        effect('fan', 'Fanaticism', [selectedTest({ type: 'group', value: 'combat' }, 20)]),
      ]);

      assert.strictEqual(skillTestModifier(closeCombat, changes).value, 20);
      assert.strictEqual(skillTestModifier(dodge, changes).value, 0);
    });

    it('applies an all-skills modifier to every skill and to rolled special abilities', function () {
      const changes = activeEffectChanges([
        effect('fan', 'Fanaticism', [selectedTest({ type: 'all', value: '' }, 10)]),
      ]);

      assert.strictEqual(skillTestModifier(closeCombat, changes).value, 10);
      assert.strictEqual(skillTestModifier(dodge, changes).value, 10);
      assert.strictEqual(skillTestModifier(ability, changes).value, 10);
    });

    it('matches special abilities with neither named nor group selectors', function () {
      const changes = activeEffectChanges([
        effect('a', 'Named', [skillTest('cc', 10)]),
        effect('b', 'Group', [selectedTest({ type: 'group', value: 'combat' }, 10)]),
      ]);

      assert.strictEqual(skillTestModifier(ability, changes).value, 0);
    });

    it('takes the strongest across named, group and all selectors', function () {
      const changes = activeEffectChanges([
        effect('a', 'Enhance', [skillTest('cc', 10)]),
        effect('b', 'Fanaticism', [selectedTest({ type: 'group', value: 'combat' }, 30)]),
        effect('c', 'Bless', [selectedTest({ type: 'all', value: '' }, -20)]),
      ]);

      const { value, applied } = skillTestModifier(closeCombat, changes);
      assert.deepStrictEqual({ value, name: applied.name }, { value: 30, name: 'Fanaticism' });
    });

    it('ignores a group selector with no group chosen', function () {
      const changes = activeEffectChanges([effect('a', 'New', [selectedTest({ type: 'group', value: '' }, 10)])]);

      assert.strictEqual(skillTestModifier(closeCombat, changes).value, 0);
    });
  });

  describe('standard-skill selectors', function () {
    const influence = { id: 'npcInfluence', group: 'practical', slug: 'influence' };
    const dodge = { id: 'npcDodge', group: 'resistance', slug: 'dodge' };
    const ability = {};

    it('applies a standard-skill modifier by slug to any skill with that slug', function () {
      const changes = activeEffectChanges([
        effect('thunder', 'Thunder’s Voice', [selectedTest({ type: 'standard', value: 'influence' }, 20)]),
      ]);

      assert.strictEqual(skillTestModifier(influence, changes).value, 20);
      assert.strictEqual(skillTestModifier({ ...influence, id: 'anotherSkillId' }, changes).value, 20);
    });

    it('matches nothing when the tested skill has another slug, no slug, or is a special ability', function () {
      const changes = activeEffectChanges([
        effect('thunder', 'Thunder’s Voice', [selectedTest({ type: 'standard', value: 'influence' }, 20)]),
      ]);

      assert.strictEqual(skillTestModifier(dodge, changes).value, 0);
      assert.strictEqual(skillTestModifier({ id: 'homemade', group: 'practical' }, changes).value, 0);
      assert.strictEqual(skillTestModifier(ability, changes).value, 0);
    });

    it('keeps a copied passive or applied change working on another actor with the same skill slug', function () {
      const standard = effect('thunder', 'Thunder’s Voice', [
        selectedTest({ type: 'standard', value: 'influence' }, 20),
      ]);
      const named = effect('enh', 'Enhance Influence', [skillTest('actorASkill', 20)]);
      const copiedSkill = { id: 'actorBSkill', group: 'practical', slug: 'influence' };

      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([structuredClone(standard)])).value, 20);
      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([structuredClone(named)])).value, 0);
    });

    it('resolves a copied passive on the new actor by skill slug, not item id', function () {
      const wolfForm = passive('wolf', 'Wolf Form', [selectedTest({ type: 'standard', value: 'close-combat' }, 20)]);
      const originalSkill = { id: 'actorASkill', group: 'combat', slug: 'close-combat' };
      const copiedSkill = { id: 'actorBSkill', group: 'combat', slug: 'close-combat' };
      const namedPassive = structuredClone(wolfForm);
      namedPassive.system.changes = [skillTest('actorASkill', 20)];

      assert.strictEqual(skillTestModifier(originalSkill, activeEffectChanges([wolfForm])).value, 20);
      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([structuredClone(wolfForm)])).value, 20);
      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([namedPassive])).value, 0);
      const copiedEntry = effectListEntry(structuredClone(wolfForm), ['skillTest'], {
        skills: [{ id: copiedSkill.id, name: 'Close Combat', slug: copiedSkill.slug }],
      });
      assert.strictEqual(copiedEntry.state, 'enabled');
      assert.strictEqual(copiedEntry.changes[0].skillName, 'Close Combat');
      const namedEntry = effectListEntry(namedPassive, ['skillTest'], {
        skills: [{ id: copiedSkill.id, name: 'Close Combat', slug: copiedSkill.slug }],
      });
      assert.strictEqual(namedEntry.state, 'missingTarget');
    });

    it('gives nothing from an ability passive bound to a skill of another actor until it is rebound', function () {
      const ability = { type: 'specialAbility', id: 'scent', name: 'Keen scent', system: {} };
      const boundTo = (skillId) => ({
        ...passive('scent', 'Scent', [skillTest(skillId, 20), selectedTest({ type: 'group', value: 'practical' }, 5)]),
        parent: ability,
      });
      const skill = { id: 'actorBSkill', name: 'Perception', slug: 'perception', group: 'practical' };
      const seen = (definition) => [
        effectListEntry(definition, undefined, { skills: [skill], item: ability }).state,
        skillTestModifier(skill, activeEffectChanges([definition])).value,
      ];

      // The group change of the same passive keeps working on the copy.
      assert.deepStrictEqual(seen(boundTo('actorASkill')), ['missingTarget', 5]);
      assert.deepStrictEqual(seen(boundTo('actorBSkill')), ['enabled', 20]);
    });
  });

  describe('characteristic-based selectors', function () {
    const lore = { id: 'lore', slug: 'lore', group: 'knowledge', formula: '@int' };
    const fixed = { id: 'fixed', slug: 'int-lore', group: 'knowledge', formula: '70' };
    const dodge = { id: 'dodge', slug: 'dodge', group: 'resistance', formula: '@dex+10' };
    const athletics = { id: 'ath', slug: 'athletics', group: 'resistance', formula: '@dex+@str' };
    const persistence = { id: 'per', slug: 'persistence', group: 'resistance', formula: '@pow+10' };
    const befuddle = effect('bef', 'Befuddle', [selectedTest(onCharacteristic('int'), -20)]);

    it('applies Befuddle to INT-based skills only, not to a fixed percentage or a DEX-based skill', function () {
      const changes = activeEffectChanges([befuddle]);

      assert.deepStrictEqual(
        [lore, fixed, dodge].map((skill) => skillTestModifier(skill, changes).value),
        [-20, 0, 0],
      );
    });

    it('reads only the own formula: a skill reference does not count, a cancelling or braced one does', function () {
      const changes = activeEffectChanges([befuddle]);
      const modifier = (formula) => skillTestModifier({ id: 's', formula }, changes).value;

      assert.deepStrictEqual(
        ['@skills.lore.value', '@int - @int + 50', '@{int} + 10', '', undefined].map(modifier),
        [0, -20, -20, 0, 0],
      );
    });

    it('offers the conditional choices of both characteristics on Athletics, and not those of another skill', function () {
      const effects = [
        effect('str', 'Strength', [conditionalTest(onCharacteristic('str'), 20, 'STR-based Athletics only')]),
        effect('coo', 'Coordination', [conditionalTest(onCharacteristic('dex'), 10, 'DEX-based Athletics only')]),
        effect('iro', 'Ironmind', [conditionalTest({ type: 'standard', value: 'persistence' }, 30, 'Mental magic')]),
      ];
      const choices = (skill) =>
        skillTestOptions(skill, activeEffectChanges(effects), effects).choices.map(({ name }) => name);

      assert.deepStrictEqual(choices(athletics), ['Strength', 'Coordination']);
      assert.deepStrictEqual(choices(persistence), ['Ironmind']);
    });

    it('multiplies, and reaches weapon tests through the formula of their skill', function () {
      const changes = activeEffectChanges([
        befuddle,
        effect('half', 'Halved', [selectedTest(onCharacteristic('int'), 0.5, 'multiply')]),
      ]);

      const { magicModifier, skillMultiplier } = weaponTestContributions(lore, changes, []);
      assert.deepStrictEqual([magicModifier.value, skillMultiplier.value], [-20, 0.5]);
      assert.strictEqual(weaponTestContributions(dodge, changes, []).skillMultiplier, undefined);
    });

    it('matches a rolled special ability against its own formula', function () {
      const changes = activeEffectChanges([befuddle]);

      assert.strictEqual(skillTestModifier({ formula: '@int+@pow' }, changes).value, -20);
      assert.strictEqual(skillTestModifier({ formula: '@pow*3' }, changes).value, 0);
    });
  });

  describe('#skillTestMultiplier()', function () {
    const closeCombat = { id: 'cc', group: 'combat' };
    const dodge = { id: 'dodge', group: 'resistance' };
    const demoralise = effect(
      'dem',
      'Demoralise',
      [selectedTest({ type: 'group', value: 'combat' }, 0.5, 'multiply')],
      {
        sourceName: 'Demoralise',
      },
    );

    it('halves combat skill tests with Demoralise and leaves Dodge alone', function () {
      const changes = activeEffectChanges([demoralise]);

      assert.deepStrictEqual(skillTestMultiplier(closeCombat, changes), {
        value: 0.5,
        contributions: [{ effectId: 'dem', name: 'Demoralise', sourceName: 'Demoralise', value: 0.5 }],
      });
      assert.deepStrictEqual(skillTestMultiplier(dodge, changes), { value: 1, contributions: [] });
    });

    it('multiplies several multipliers together and lists each', function () {
      const changes = activeEffectChanges([
        demoralise,
        effect('x', 'Exhausted', [selectedTest({ type: 'all', value: '' }, 0.5, 'multiply')]),
      ]);

      const { value, contributions } = skillTestMultiplier(closeCombat, changes);
      assert.deepStrictEqual(
        { value, names: contributions.map(({ name }) => name) },
        { value: 0.25, names: ['Demoralise', 'Exhausted'] },
      );
    });

    it('keeps multipliers out of the magic modifier and additions out of the multiplier', function () {
      const changes = activeEffectChanges([
        demoralise,
        effect('fan', 'Fanaticism', [selectedTest({ type: 'group', value: 'combat' }, 20)]),
      ]);

      assert.strictEqual(skillTestModifier(closeCombat, changes).value, 20);
      assert.strictEqual(skillTestMultiplier(closeCombat, changes).value, 0.5);
    });
  });

  describe('#skillTestContributions()', function () {
    it('gives the magic modifier and the skill multiplier of one test', function () {
      const changes = activeEffectChanges([
        effect('dem', 'Demoralise', [selectedTest({ type: 'group', value: 'combat' }, 0.5, 'multiply')]),
        effect('fan', 'Fanaticism', [selectedTest({ type: 'all', value: '' }, 10)]),
      ]);

      const { magicModifier, skillMultiplier } = skillTestContributions({ id: 'cc', group: 'combat' }, changes);
      assert.deepStrictEqual(
        { magic: magicModifier.value, multiplier: skillMultiplier.value },
        { magic: 10, multiplier: 0.5 },
      );
    });

    it('leaves the skill multiplier out when no multiplier matches', function () {
      const changes = activeEffectChanges([
        effect('dem', 'Demoralise', [selectedTest({ type: 'group', value: 'combat' }, 0.5, 'multiply')]),
      ]);

      assert.strictEqual(
        skillTestContributions({ id: 'dodge', group: 'resistance' }, changes).skillMultiplier,
        undefined,
      );
      assert.strictEqual(skillTestContributions({}, changes).skillMultiplier, undefined);
    });
  });

  describe('#weaponTestContributions()', function () {
    const closeCombat = { id: 'cc', group: 'combat' };

    it("applies sword A's local +2 hit as the magic modifier of tests with it, with its source", function () {
      const swordA = [thisItem('ench', 'Enchanted edge', [weaponHitChange(2)], { sourceName: 'Dwarf smith' })];

      assert.deepStrictEqual(weaponTestContributions(closeCombat, [], swordA), {
        magicModifier: {
          value: 2,
          applied: { effectId: 'ench', name: 'Enchanted edge', sourceName: 'Dwarf smith', value: 2 },
          tie: undefined,
        },
        skillMultiplier: undefined,
      });
    });

    it("lets sword A's +2 compete with the skill's modifiers: the strongest applies, equal and opposite tie", function () {
      const swordA = [thisItem('ench', 'Enchanted edge', [weaponHitChange(2)])];
      const changes = (value) => activeEffectChanges([effect('fx', 'Skill effect', [skillTest('cc', value)])]);
      const applied = (value) => {
        const { magicModifier } = weaponTestContributions(closeCombat, changes(value), swordA);
        return { value: magicModifier.value, name: magicModifier.applied?.name, tie: magicModifier.tie?.length };
      };

      assert.deepStrictEqual(applied(1), { value: 2, name: 'Enchanted edge', tie: undefined });
      assert.deepStrictEqual(applied(10), { value: 10, name: 'Skill effect', tie: undefined });
      assert.deepStrictEqual(applied(-30), { value: -30, name: 'Skill effect', tie: undefined });
      assert.deepStrictEqual(applied(-2), { value: 0, name: undefined, tie: 2 });
    });

    it("keeps sword A's +2 off sword B and the skill, which get the skill's modifier and multiplier alone", function () {
      const changes = activeEffectChanges([
        effect('fan', 'Fanaticism', [selectedTest({ type: 'all', value: '' }, 1)]),
        effect('dem', 'Demoralise', [selectedTest({ type: 'group', value: 'combat' }, 0.5, 'multiply')]),
      ]);
      const swordA = [thisItem('ench', 'Enchanted edge', [weaponHitChange(2)])];

      assert.strictEqual(weaponTestContributions(closeCombat, changes, swordA).magicModifier.value, 2);
      assert.deepStrictEqual(
        weaponTestContributions(closeCombat, changes, []),
        skillTestContributions(closeCombat, changes),
      );
      assert.strictEqual(skillTestContributions(closeCombat, changes).magicModifier.value, 1);
      assert.strictEqual(weaponTestContributions(closeCombat, changes, swordA).skillMultiplier.value, 0.5);
    });

    it('reads only enabled, unsuppressed "this item" hit modifiers of the weapon', function () {
      const legacy = effect('old', 'Transferred bonus', [weaponHitChange(5)]);
      const disabled = thisItem('off', 'Dormant edge', [weaponHitChange(5)], { disabled: true });
      const suppressed = { ...thisItem('sup', 'Suppressed edge', [weaponHitChange(5)]), active: false };
      const damageOnly = thisItem('dmg', 'Keen edge', [weaponDamageChange('1D4')]);

      assert.strictEqual(
        weaponTestContributions(closeCombat, [], [legacy, disabled, suppressed, damageOnly]).magicModifier.applied,
        undefined,
      );
    });
  });

  describe('conditional skill test changes', function () {
    const athletics = { id: 'ath', slug: 'athletics', group: 'resistance' };
    const stealth = { id: 'ste', slug: 'stealth', group: 'practical' };
    const strength = effect('str', 'Strength', [conditionalTest(onAthletics, 20, 'STR-based Athletics only')], {
      sourceName: 'Priest of the Bull',
    });
    const choicesOf = (test, effects) => skillTestOptions(test, activeEffectChanges(effects), effects).choices;

    it('never applies a conditional change by itself, neither a modifier nor a multiplier', function () {
      const changes = activeEffectChanges([
        strength,
        effect('dem', 'Weakness', [conditionalTest(onAthletics, 0.5, 'Lifting only', 'multiply')]),
      ]);

      const { magicModifier, skillMultiplier } = skillTestContributions(athletics, changes);
      assert.deepStrictEqual({ value: magicModifier.value, skillMultiplier }, { value: 0, skillMultiplier: undefined });
      assert.strictEqual(weaponTestContributions(athletics, changes, []).magicModifier.value, 0);
    });

    it('lists a conditional change with its source, condition and contribution on matching tests only', function () {
      assert.deepStrictEqual(choicesOf(athletics, [strength]), [
        {
          effectId: 'str',
          name: 'Strength',
          sourceName: 'Priest of the Bull',
          condition: 'STR-based Athletics only',
          type: 'add',
          value: 20,
        },
      ]);
      assert.deepStrictEqual(choicesOf(stealth, [strength]), []);
    });

    it('lists each matching conditional change, and none of a disabled effect or an unconditional change', function () {
      const two = effect('two', 'Blessing', [
        conditionalTest(onAthletics, 10, 'Climbing'),
        conditionalTest({ type: 'all', value: '' }, 30, 'In the temple'),
        selectedTest({ type: 'all', value: '' }, 5),
      ]);

      assert.deepStrictEqual(
        choicesOf(athletics, [two, { ...strength, disabled: true }]).map(({ condition }) => condition),
        ['Climbing', 'In the temple'],
      );
      assert.deepStrictEqual(
        choicesOf(stealth, [two]).map(({ condition }) => condition),
        ['In the temple'],
      );
    });
  });

  describe('test reminders', function () {
    const closeCombat = { id: 'cc', slug: 'close-combat', group: 'combat' };
    const dodge = { id: 'dod', slug: 'dodge', group: 'resistance' };
    const onCombat = { type: 'group', value: 'combat' };
    const described = (id, name, changes, extra) =>
      effect(id, name, changes, { description: `<p>${name} rules</p>`, ...extra });
    const reminders = (test, effects, itemEffects) =>
      skillTestOptions(test, activeEffectChanges(effects), effects, itemEffects).reminders;
    const names = (...args) => reminders(...args).map(({ name }) => name);

    it('lists effects contributing unconditionally to the test, once each, with their rules text', function () {
      const demoralise = described(
        'dem',
        'Demoralise',
        [selectedTest(onCombat, 0.5, 'multiply'), selectedTest(onCombat, -5)],
        { sourceName: 'Hag' },
      );

      assert.deepStrictEqual(reminders(closeCombat, [demoralise]), [
        { effectId: 'dem', name: 'Demoralise', sourceName: 'Hag', rulesText: '<p>Demoralise rules</p>' },
      ]);
      assert.deepStrictEqual(reminders(dodge, [demoralise]), []);
    });

    it('lists the reminder of a passive with its item, only for the copy whose change matches the test', function () {
      const ringOf = (id, change) => ({
        ...passive('ward', 'Ward', [change], { description: '<p>Ward rules</p>' }),
        parent: { id, name: `Ring ${id}` },
      });
      const rings = [ringOf('A', selectedTest(onCombat, 10)), ringOf('B', ap('add', 2))];

      assert.deepStrictEqual(reminders(closeCombat, rings), [
        { effectId: 'A.ward', name: 'Ward', sourceName: 'Ring A', rulesText: '<p>Ward rules</p>' },
      ]);
    });

    it('lists active reminder-only effects on every test', function () {
      const blinded = described('bli', 'Blinded', []);

      assert.deepStrictEqual(names(closeCombat, [blinded]), ['Blinded']);
      assert.deepStrictEqual(names(dodge, [blinded]), ['Blinded']);
    });

    it('leaves out conditional, disabled and unrelated effects, and those without rules text', function () {
      const effects = [
        described('con', 'Conditional', [conditionalTest(onCombat, 10, 'Mounted')]),
        described('off', 'Disabled', [], { disabled: true }),
        described('pro', 'Protection', [ap('add', 3)]),
        described('mac', 'Macro', [{ key: 'system.x', type: 'add', value: '1' }]),
        effect('non', 'Wordless', []),
        effect('emp', 'Empty paragraph', [], { description: '<p></p>' }),
      ];

      assert.deepStrictEqual(names(closeCombat, effects), []);
    });

    it("lists the weapon's own hit modifiers and reminders, not its damage terms or templates", function () {
      const own = (id, name, changes) => thisItem(id, name, changes, { description: `<p>${name}</p>` });
      const template = described('tpl', 'Template', []);
      template.system.role = 'applyToRecipient';

      assert.deepStrictEqual(
        names(
          closeCombat,
          [],
          [
            own('hit', 'Edge', [weaponHitChange(2)]),
            own('dmg', 'Keen', [weaponDamageChange('1D4')]),
            own('rem', 'Cursed grip', []),
            template,
          ],
        ),
        ['Edge', 'Cursed grip'],
      );
    });
  });

  describe('#withConditionalChoices()', function () {
    const all = { type: 'all', value: '' };
    const anySkill = { id: 'any', group: 'practical' };
    /** The test with one unconditional modifier and conditional choices of the given values, some of them ticked. */
    const choose = (unconditional, choices, selected) => {
      const effects = [
        ...unconditional.map((value, i) => effect(`u${i}`, `Always ${value}`, [selectedTest(all, value)])),
        ...choices.map((value, i) => effect(`c${i}`, `Choice ${value}`, [conditionalTest(all, value, 'When so')])),
      ];
      const changes = activeEffectChanges(effects);
      return withConditionalChoices(
        skillTestContributions(anySkill, changes),
        selected.map((i) => skillTestOptions(anySkill, changes, effects).choices[i]),
      );
    };

    it('leaves the test as it was with nothing ticked', function () {
      const { magicModifier, selectedChoices } = choose([10], [20], []);
      assert.deepStrictEqual(
        { value: magicModifier.value, name: magicModifier.applied.name, selectedChoices },
        { value: 10, name: 'Always 10', selectedChoices: [] },
      );
    });

    it('applies a ticked choice only when it is the strongest modifier, and reports it either way', function () {
      const stronger = choose([10], [20], [0]);
      assert.strictEqual(stronger.magicModifier.applied.name, 'Choice 20');
      assert.strictEqual(stronger.magicModifier.value, 20);

      const weaker = choose([-30], [20], [0]);
      assert.strictEqual(weaker.magicModifier.value, -30);
      assert.deepStrictEqual(
        weaker.selectedChoices.map(({ name, value }) => ({ name, value })),
        [{ name: 'Choice 20', value: 20 }],
      );
    });

    it('takes the strongest of several ticked choices, and ties equal and opposite ones', function () {
      assert.strictEqual(choose([], [10, 20], [0, 1]).magicModifier.value, 20);
      const tied = choose([-20], [20], [0]).magicModifier;
      assert.deepStrictEqual(
        { value: tied.value, tie: tied.tie.map(({ name }) => name) },
        { value: 0, tie: ['Choice 20', 'Always -20'] },
      );
    });

    it('breaks a tie of unconditional modifiers with a stronger choice, not a weaker one', function () {
      assert.strictEqual(choose([20, -20], [30], [0]).magicModifier.value, 30);
      const { value, tie } = choose([20, -20], [10], [0]).magicModifier;
      assert.deepStrictEqual({ value, sources: tie.length }, { value: 0, sources: 2 });
    });

    it('multiplies a ticked multiplier with the unconditional ones', function () {
      const effects = [
        effect('dem', 'Demoralise', [selectedTest(all, 0.5, 'multiply')]),
        effect('exh', 'Exhausted', [conditionalTest(all, 0.5, 'After a run', 'multiply')]),
      ];
      const changes = activeEffectChanges(effects);
      const { skillMultiplier, magicModifier } = withConditionalChoices(
        skillTestContributions(anySkill, changes),
        skillTestOptions(anySkill, changes, effects).choices,
      );

      assert.strictEqual(skillMultiplier.value, 0.25);
      assert.deepStrictEqual(
        skillMultiplier.contributions.map(({ name }) => name),
        ['Demoralise', 'Exhausted'],
      );
      assert.strictEqual(magicModifier.value, 0);
    });
  });
});
