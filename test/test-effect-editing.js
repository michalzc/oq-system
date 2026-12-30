import assert from 'assert';
import { ConditionPalette } from '../src/module/consts/conditions-config.js';
import {
  conditionsField,
  effectChangesToSave,
  effectListEntry,
  roleHint,
  statusesToSave,
  unreadableDamageTerms,
} from '../src/module/utils/effect-editing.js';
import { EFFECT_TARGETS, effectTargets } from '../src/module/utils/effect-vocabulary.js';
import {
  effect,
  ap,
  mr,
  weaponDamageChange,
  thisItem,
  passive,
  skillTest,
  selectedTest,
  onAthletics,
  onCharacteristic,
} from './helpers/effects.js';

describe('effect-editing.js', function () {
  describe('#roleHint()', function () {
    it('mentions eligible states only for passives of items that have states', function () {
      const ward = passive('ward', 'Ward', []);

      assert.strictEqual(roleHint(ward, 'equipment'), 'OQ.Effects.RoleHint.ownerWhileActive');
      assert.strictEqual(roleHint(ward, 'specialAbility'), 'OQ.Effects.RoleHint.ownerWhileEnabled');
      assert.strictEqual(roleHint(thisItem('edge', 'Edge', []), 'weapon'), 'OQ.Effects.RoleHint.thisItem');
    });
  });

  describe('#effectListEntry()', function () {
    it('lists changes stored by macros or modules before v0.9 as other stored changes, as stored', function () {
      const legacy = {
        name: 'Old macro bonus',
        disabled: false,
        system: {
          changes: [
            { key: 'system.attributes.ap.mod', type: 'add', value: 2, phase: 'initial', priority: null },
            { key: 'flags.some-module.aura', type: 'override', value: { radius: 3 }, phase: 'initial' },
          ],
        },
      };

      assert.deepStrictEqual(effectListEntry(legacy).otherChanges, [
        { key: 'system.attributes.ap.mod', type: 'add', value: '2' },
        { key: 'flags.some-module.aura', type: 'override', value: '{"radius":3}' },
      ]);
    });

    it('shows a reminder-only effect with its source name and rules text, and no changes', function () {
      const reminder = {
        name: 'River spirit',
        img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
        disabled: false,
        description: '<p>Owes the river spirit a favour.</p>',
        system: { sourceName: 'Pact', changes: [] },
      };

      assert.deepStrictEqual(effectListEntry(reminder), {
        name: 'River spirit',
        img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
        sourceName: 'Pact',
        rulesText: '<p>Owes the river spirit a favour.</p>',
        state: 'enabled',
        enabled: true,
        changes: [],
        otherChanges: [],
      });
    });

    it('shows a passive as ineligible while its item is in another state, and as disabled when switched off', function () {
      const ward = passive('ward', 'Protection', [ap('add', 2)]);
      const stateOf = (definition, state) =>
        effectListEntry(definition, undefined, { item: { type: 'equipment', system: { state } } }).state;

      assert.strictEqual(stateOf(ward, 'readied'), 'enabled');
      assert.strictEqual(stateOf(ward, 'carried'), 'ineligible');
      assert.strictEqual(stateOf({ ...ward, disabled: true }, 'carried'), 'disabled');
    });

    it('says why a passive is inactive even when a change of it is bound to a missing skill', function () {
      const ward = passive('ward', 'Ward', [ap('add', 2), skillTest('gone', 10)]);
      const entryIn = (state) =>
        effectListEntry(ward, undefined, { skills: [], item: { type: 'equipment', system: { state } } });

      assert.strictEqual(entryIn('readied').state, 'missingTarget');
      assert.strictEqual(entryIn('readied').inactiveReason, undefined);
      assert.strictEqual(entryIn('stored').state, 'missingTarget');
      assert.strictEqual(entryIn('stored').inactiveReason, 'ineligible');
    });

    it('keeps a disabled effect listed with a disabled state', function () {
      const entry = effectListEntry({ name: 'Protection', disabled: true, system: { changes: [] } });

      assert.strictEqual(entry.state, 'disabled');
      assert.strictEqual(entry.enabled, false);
      assert.strictEqual(entry.sourceName, '');
      assert.strictEqual(entry.rulesText, '');
    });
  });

  describe('#effectChangesToSave()', function () {
    const legacy = { key: 'system.attributes.ap.mod', type: 'add', value: 2, phase: 'initial', priority: null };
    // Saved by a later version with a target this one does not know.
    const future = { key: '', target: 'luck', type: 'add', value: 4, phase: 'initial', priority: null };
    const stored = [legacy, ap('add', 3), future, ap('multiply', 0.5)];

    it('effectListEntry lists OpenQuest changes apart from changes it does not manage', function () {
      const entry = effectListEntry(effect('mixed', 'Mixed', stored));

      assert.deepStrictEqual(entry.changes, [
        { target: 'ap', type: 'add', value: 3 },
        { target: 'ap', type: 'multiply', value: 0.5 },
      ]);
      assert.deepStrictEqual(entry.otherChanges, [
        { key: 'system.attributes.ap.mod', type: 'add', value: '2' },
        { key: 'luck', type: 'add', value: '4' },
      ]);
    });

    it('saves the edited OpenQuest changes and keeps every other stored change as stored', function () {
      const saved = effectChangesToSave(stored, [
        { target: 'ap', type: 'override', value: 6 },
        { target: 'ap', type: 'add', value: null },
      ]);

      assert.deepStrictEqual(saved, [
        legacy,
        future,
        { key: '', target: 'ap', type: 'override', value: 6, phase: 'initial' },
        { key: '', target: 'ap', type: 'add', value: 0, phase: 'initial' },
      ]);
    });
  });

  describe('item effects in the editor', function () {
    it('lists and saves the per-magnitude mark of a template change', function () {
      const targets = effectTargets({ system: { role: 'applyToRecipient' } }, 'Item');
      const saved = effectChangesToSave(
        [],
        [
          { target: 'ap', type: 'add', value: 1, perMagnitude: true },
          { target: 'ap', type: 'add', value: 2, perMagnitude: false },
        ],
        targets,
      );

      assert.deepStrictEqual(saved, [
        { key: '', target: 'ap', type: 'add', value: 1, perMagnitude: true, phase: 'initial' },
        { key: '', target: 'ap', type: 'add', value: 2, phase: 'initial' },
      ]);
      assert.deepStrictEqual(effectListEntry({ system: { changes: saved } }, targets).changes, [
        { target: 'ap', type: 'add', value: 1, perMagnitude: true },
        { target: 'ap', type: 'add', value: 2 },
      ]);
    });

    it('lists and saves a "this item" damage term as typed, keeping changes outside its targets as stored', function () {
      const stray = ap('add', 2);
      const definition = thisItem('ench', 'Enchanted edge', [weaponDamageChange('1D4'), stray]);
      const targets = effectTargets(definition, 'Item');

      assert.deepStrictEqual(effectListEntry(definition, targets).changes, [
        { target: 'weaponDamage', type: 'add', value: '1D4' },
      ]);
      assert.deepStrictEqual(effectListEntry(definition, targets).otherChanges, [
        { key: 'ap', type: 'add', value: '2' },
      ]);
      assert.deepStrictEqual(
        effectChangesToSave(
          definition.system.changes,
          [{ target: 'weaponDamage', type: 'add', value: ' 1d6 ' }],
          targets,
        ),
        [stray, { key: '', target: 'weaponDamage', type: 'add', value: '1d6', phase: 'initial' }],
      );
    });

    it('gives a row whose new target does not allow its operation an allowed one, without a value', function () {
      const saved = effectChangesToSave(
        [],
        [
          { target: 'weaponDamage', type: 'multiply', value: 2 },
          { target: 'hpMax', type: 'override', value: 8 },
        ],
      );

      assert.deepStrictEqual(
        saved.map(({ target, type, value }) => ({ target, type, value })),
        [
          { target: 'weaponDamage', type: 'add', value: '' },
          { target: 'hpMax', type: 'add', value: 0 },
        ],
      );
      assert.strictEqual(effectListEntry({ system: { changes: saved } }).changes.length, 2);
    });

    it('keeps every row it saves editable, whatever operation the row had when its target was chosen', function () {
      const targets = Object.keys(EFFECT_TARGETS);
      const operations = [...new Set(targets.flatMap((target) => EFFECT_TARGETS[target].types))];
      const rows = targets.flatMap((target) => operations.map((type) => ({ target, type, value: 2 })));
      const entry = effectListEntry({ system: { changes: effectChangesToSave([], rows, targets) } }, targets);

      assert.deepStrictEqual(entry.otherChanges, []);
      assert.deepStrictEqual(
        entry.changes.map(({ target }) => target),
        rows.map(({ target }) => target),
      );
    });

    it('finds damage terms the editor cannot save, allowing a blank one', function () {
      const edited = [
        { target: 'weaponDamage', type: 'add', value: '1D4' },
        { target: 'weaponDamage', type: 'add', value: '' },
        { target: 'weaponDamage', type: 'add', value: '1D4 + @str' },
        { target: 'ap', type: 'add', value: 2 },
      ];

      assert.deepStrictEqual(unreadableDamageTerms(edited), ['1D4 + @str']);
    });
  });

  describe('conditions in the editor', function () {
    const venom = { ...effect('venom', 'Ghoul venom', []), statuses: ['stun', 'paralysis', 'prone'] };

    it('offers every palette condition in palette order, with its label, icon and rules summary', function () {
      const { choices } = conditionsField(ConditionPalette, effect('new', 'New effect', []));

      assert.strictEqual(choices.length, 17);
      assert.deepStrictEqual([choices[0].id, choices[16].id], ['dead', 'invisible']);
      assert.deepStrictEqual(choices[3], {
        id: 'prone',
        label: 'OQ.Conditions.prone.Label',
        rulesSummary: 'OQ.Conditions.prone.Summary',
        img: 'systems/oq/assets/icons/themed/conditions/half-body-crawling.svg',
        selected: false,
      });
    });

    it('selects the conditions the effect carries and lists its other stored statuses apart', function () {
      const { choices, otherStatuses } = conditionsField(ConditionPalette, venom);

      assert.deepStrictEqual(
        choices.filter(({ selected }) => selected).map(({ id }) => id),
        ['prone', 'paralysis'],
      );
      assert.deepStrictEqual(otherStatuses, ['stun']);
    });

    it('is offered where the marker can reach a creature: also on templates, not on "this item" effects', function () {
      const template = effect('tmpl', 'Demoralise', [], {
        statuses: ['prone', 'stun'],
        system: { role: 'applyToRecipient', changes: [] },
      });

      const { choices, otherStatuses } = conditionsField(ConditionPalette, template);
      assert.deepStrictEqual(
        choices.filter(({ selected }) => selected).map(({ id }) => id),
        ['prone'],
      );
      assert.deepStrictEqual(otherStatuses, ['stun']);
      assert.strictEqual(conditionsField(ConditionPalette, thisItem('edge', 'Edge', [])), undefined);
      assert.ok(conditionsField(ConditionPalette, passive('curse', 'Wasting', [])));
    });

    it('saves the selection, keeping other stored statuses', function () {
      assert.deepStrictEqual(statusesToSave(ConditionPalette, ['stun', 'prone'], ['paralysis']), ['stun', 'paralysis']);
      assert.deepStrictEqual(statusesToSave(ConditionPalette, ['stun', 'prone'], []), ['stun']);
    });

    it('saves an untouched selection exactly as stored, and new conditions in palette order', function () {
      assert.deepStrictEqual(statusesToSave(ConditionPalette, venom.statuses, ['prone', 'paralysis']), venom.statuses);
      assert.deepStrictEqual(statusesToSave(ConditionPalette, [], ['burning', 'dead']), ['dead', 'burning']);
    });
  });

  describe('minimums in the editor', function () {
    it('saves a movement minimum, and none when it is left blank', function () {
      const saved = effectChangesToSave(
        [],
        [
          { target: 'mr', type: 'add', value: -6, minimum: '1' },
          { target: 'mr', type: 'add', value: 4, minimum: '' },
          { target: 'mr', type: 'add', value: 2, minimum: null },
        ],
      );

      assert.deepStrictEqual(saved, [
        { key: '', target: 'mr', type: 'add', value: -6, minimum: 1, phase: 'initial' },
        { key: '', target: 'mr', type: 'add', value: 4, phase: 'initial' },
        { key: '', target: 'mr', type: 'add', value: 2, phase: 'initial' },
      ]);
    });

    it('drops a minimum on a target without minimums', function () {
      const [saved] = effectChangesToSave([], [{ target: 'ap', type: 'add', value: 3, minimum: 1 }]);

      assert.deepStrictEqual(saved, { key: '', target: 'ap', type: 'add', value: 3, phase: 'initial' });
    });

    it('lists the minimum a change sets', function () {
      const entry = effectListEntry(effect('slow', 'Slow 3', [mr('add', -6, 1), ap('add', 1)]));

      assert.deepStrictEqual(entry.changes, [
        { target: 'mr', type: 'add', value: -6, minimum: 1 },
        { target: 'ap', type: 'add', value: 1 },
      ]);
    });
  });

  describe('characteristic-based selectors', function () {
    it('lists a chosen characteristic as bound whatever skills the owner has, and marks one not chosen', function () {
      const state = (value) =>
        effectListEntry(effect('e', 'E', [selectedTest(onCharacteristic(value), -20)]), undefined, { skills: [] })
          .state;

      assert.strictEqual(state('int'), 'enabled');
      assert.strictEqual(state(''), 'noSkillChosen');
    });

    it('saves the characteristic on actor effects and templates, and drops an unknown one', function () {
      const edited = ['int', 'luck', undefined].map((value) => ({
        target: 'skillTest',
        type: 'add',
        value: -20,
        selector: onCharacteristic(value),
      }));

      for (const role of [undefined, 'applyToRecipient']) {
        assert.deepStrictEqual(
          effectChangesToSave([], edited, undefined, role).map(({ selector }) => selector),
          ['int', '', ''].map(onCharacteristic),
        );
      }
    });
  });

  describe('conditional skill test changes', function () {
    it('lists and saves the conditional flag and condition of skill test changes only', function () {
      const saved = effectChangesToSave(
        [],
        [
          { target: 'skillTest', type: 'add', value: 20, selector: onAthletics, conditional: true, condition: ' STR ' },
          { target: 'skillTest', type: 'add', value: 5, selector: onAthletics, conditional: false, condition: 'old' },
          { target: 'skillTest', type: 'add', value: 5, selector: onAthletics, conditional: true, condition: '' },
          { target: 'ap', type: 'add', value: 1, conditional: true, condition: 'STR' },
        ],
      );
      const flags = (changes) =>
        changes.map((change) => ['conditional', 'condition'].filter((key) => key in change).map((key) => change[key]));
      const expected = [[true, 'STR'], [], [true], []];

      assert.deepStrictEqual(flags(saved), expected);
      assert.deepStrictEqual(flags(effectListEntry(effect('fx', 'Fx', saved)).changes), expected);
    });
  });

  describe('combat order', function () {
    it('is offered to actor effects and spell templates with only the add operation', function () {
      for (const effectData of [{ system: {} }, { system: { role: 'applyToRecipient' } }]) {
        assert.ok(effectTargets(effectData, effectData.system.role ? 'Item' : 'Actor').includes('combatOrder'));
      }
      const [saved] = effectChangesToSave([], [{ target: 'combatOrder', type: 'add', value: '20' }]);
      assert.deepStrictEqual(saved, { key: '', target: 'combatOrder', type: 'add', value: 20, phase: 'initial' });
    });
  });

  describe('group and all-skills selectors in the effects list and the editor', function () {
    const skills = [{ id: 'cc', name: 'Close Combat' }];

    it('lists group and all-skills changes as bound, and a group change with no group as unchosen', function () {
      const entry = (selector) =>
        effectListEntry(effect('e', 'E', [selectedTest(selector, 10)]), undefined, { skills });

      assert.strictEqual(entry({ type: 'group', value: 'combat' }).state, 'enabled');
      assert.strictEqual(entry({ type: 'all', value: '' }).state, 'enabled');
      assert.strictEqual(entry({ type: 'group', value: '' }).state, 'noSkillChosen');
    });

    it('saves group and all-skills selectors, keeping the type when nothing is chosen yet', function () {
      const saved = effectChangesToSave(
        [],
        [
          { target: 'skillTest', type: 'multiply', value: '0.5', selector: { type: 'group', value: 'combat' } },
          { target: 'skillTest', type: 'add', value: 10, selector: { type: 'all', value: 'cc' } },
          { target: 'skillTest', type: 'add', value: 10, selector: { type: 'group' } },
          { target: 'skillTest', type: 'add', value: 10, selector: { type: 'group', value: 'cc' } },
        ],
      );

      assert.deepStrictEqual(
        saved.map(({ type, value, selector }) => ({ type, value, selector })),
        [
          { type: 'multiply', value: 0.5, selector: { type: 'group', value: 'combat' } },
          { type: 'add', value: 10, selector: { type: 'all', value: '' } },
          { type: 'add', value: 10, selector: { type: 'group', value: '' } },
          { type: 'add', value: 10, selector: { type: 'group', value: '' } },
        ],
      );
    });
  });

  describe('standard skill targets in the effects list and the editor', function () {
    const skills = [
      { id: 'npcInfluence', name: 'Influence', slug: 'influence' },
      { id: 'npcDodge', name: 'Dodge', slug: 'dodge' },
    ];
    const influenceTest = (value = 20) => selectedTest({ type: 'standard', value: 'influence' }, value);

    it('names the skill a standard selector matched, and matches another skill item with the same slug', function () {
      const entry = (ownerSkills) =>
        effectListEntry(effect('thunder', 'Thunder’s Voice', [influenceTest()]), undefined, {
          skills: ownerSkills,
        });

      const expected = {
        target: 'skillTest',
        type: 'add',
        value: 20,
        selector: { type: 'standard', value: 'influence' },
        skillName: 'Influence',
      };
      assert.strictEqual(entry(skills).state, 'enabled');
      assert.deepStrictEqual(entry(skills).changes, [expected]);
      assert.strictEqual(entry([{ id: 'anotherSkillId', name: 'Influence', slug: 'influence' }]).state, 'enabled');
    });

    it('shows a missing target when the owner has no skill with the standard slug, including an empty skill list', function () {
      const entry = (ownerSkills) =>
        effectListEntry(effect('thunder', 'Thunder’s Voice', [influenceTest()]), undefined, {
          skills: ownerSkills,
        });

      for (const ownerSkills of [[], [skills[1]]]) {
        assert.strictEqual(entry(ownerSkills).state, 'missingTarget');
        assert.deepStrictEqual(entry(ownerSkills).changes[0], {
          target: 'skillTest',
          type: 'add',
          value: 20,
          selector: { type: 'standard', value: 'influence' },
          missingTarget: true,
        });
      }
    });

    it('does not judge a standard selector without the owner skills, and marks one with no slug chosen', function () {
      const unjudged = effectListEntry(effect('thunder', 'Thunder’s Voice', [influenceTest()]));
      assert.strictEqual(unjudged.state, 'enabled');
      assert.strictEqual(unjudged.changes[0].missingTarget, undefined);

      const unchosen = effectListEntry(
        effect('thunder', 'Thunder’s Voice', [selectedTest({ type: 'standard', value: '' }, 20)]),
        undefined,
        { skills },
      );
      assert.strictEqual(unchosen.state, 'noSkillChosen');
      assert.deepStrictEqual(unchosen.changes[0], {
        target: 'skillTest',
        type: 'add',
        value: 20,
        selector: { type: 'standard', value: '' },
        noSkillChosen: true,
      });
    });

    it('saves a standard selector on actor effects and drops a named skill selector on templates', function () {
      const standard = {
        target: 'skillTest',
        type: 'add',
        value: 20,
        selector: { type: 'standard', value: 'influence' },
      };
      const named = {
        target: 'skillTest',
        type: 'add',
        value: 20,
        selector: { type: 'skill', value: 'npcInfluence' },
      };
      const templateTargets = effectTargets({ system: { role: 'applyToRecipient' } }, 'Item');

      assert.deepStrictEqual(
        effectChangesToSave([], [standard, named], templateTargets, 'applyToRecipient').map(({ selector }) => selector),
        [{ type: 'standard', value: 'influence' }, undefined],
      );
      const [actorSaved] = effectChangesToSave([], [standard]);
      assert.deepStrictEqual(actorSaved.selector, { type: 'standard', value: 'influence' });
    });
  });

  describe('named skill targets in the effects list and the editor', function () {
    const skills = [
      { id: 'stealth', name: 'Stealth' },
      { id: 'athletics', name: 'Athletics' },
    ];

    it('names the skill each skill test change is bound to', function () {
      const entry = effectListEntry(effect('enh', 'Enhance Stealth', [skillTest('stealth', 10)]), undefined, {
        skills,
      });

      assert.strictEqual(entry.state, 'enabled');
      assert.deepStrictEqual(entry.changes, [
        {
          target: 'skillTest',
          type: 'add',
          value: 10,
          selector: { type: 'skill', value: 'stealth' },
          skillName: 'Stealth',
        },
      ]);
    });

    it('shows a missing target when the bound skill is gone, even with a same-named skill present', function () {
      const sameName = [{ id: 'newStealth', name: 'Stealth' }];
      const entry = effectListEntry(effect('enh', 'Enhance Stealth', [skillTest('stealth', 10)]), undefined, {
        skills: sameName,
      });

      assert.strictEqual(entry.state, 'missingTarget');
      assert.deepStrictEqual(entry.changes[0], {
        target: 'skillTest',
        type: 'add',
        value: 10,
        selector: { type: 'skill', value: 'stealth' },
        missingTarget: true,
      });
    });

    it('shows a missing target on a disabled effect too', function () {
      const disabled = effect('enh', 'Enhance', [skillTest('gone', 10)], { disabled: true });

      assert.strictEqual(effectListEntry(disabled, undefined, { skills }).state, 'missingTarget');
    });

    it('tells a change with no skill chosen yet apart from one whose skill is gone', function () {
      const unbound = effect('new', 'New effect', [{ ...skillTest('x', 0), selector: null }]);
      const entry = effectListEntry(unbound, undefined, { skills });

      assert.strictEqual(entry.state, 'noSkillChosen');
      assert.deepStrictEqual(entry.changes[0], { target: 'skillTest', type: 'add', value: 0, noSkillChosen: true });
    });

    it('does not judge targets without the skills of an owner', function () {
      const entry = effectListEntry(effect('enh', 'Enhance', [skillTest('stealth', 10)]));

      assert.strictEqual(entry.state, 'enabled');
      assert.strictEqual(entry.changes[0].missingTarget, undefined);
    });

    it('saves the chosen skill as the selector of a skill test change, and no selector on other targets', function () {
      const saved = effectChangesToSave(
        [],
        [
          { target: 'skillTest', type: 'add', value: '10', selector: { type: 'skill', value: 'athletics' } },
          { target: 'ap', type: 'add', value: 2, selector: { type: 'skill', value: 'athletics' } },
        ],
      );

      assert.deepStrictEqual(saved, [
        {
          key: '',
          target: 'skillTest',
          type: 'add',
          value: 10,
          selector: { type: 'skill', value: 'athletics' },
          phase: 'initial',
        },
        { key: '', target: 'ap', type: 'add', value: 2, phase: 'initial' },
      ]);
    });

    it('saves a skill test change with no skill chosen without a selector', function () {
      const [saved] = effectChangesToSave([], [{ target: 'skillTest', type: 'add', value: 0 }]);

      assert.strictEqual(saved.selector, undefined);
    });
  });
});
