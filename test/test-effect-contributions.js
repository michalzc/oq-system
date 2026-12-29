import assert from 'assert';
import {
  activeEffectChanges,
  attributeContribution,
  effectiveCharacteristics,
  normalMaximums,
  skillTestContributions,
  skillTestModifier,
  skillTestMultiplier,
  skillTestOptions,
  skillValues,
  weaponDamage,
  weaponTestContributions,
  withConditionalChoices,
} from '../src/module/utils/effect-calculations.js';
import { effectChangesToSave, effectListEntry, unreadableDamageTerms } from '../src/module/utils/effect-editing.js';
import { formatContribution } from '../src/module/utils/effect-value-kinds.js';
import {
  ACTOR_TARGETS,
  EFFECT_TARGETS,
  effectTargets,
  roleTransfer,
  referencedCharacteristics,
  selectorTypes,
} from '../src/module/utils/effect-vocabulary.js';
import { SrdRules } from '../src/module/consts/rules-config.js';

function effect(id, name, changes, { sourceName = '', ...extra } = {}) {
  return { _id: id, name, disabled: false, description: '', system: { sourceName, changes }, ...extra };
}

function ap(type, value) {
  return { key: '', target: 'ap', type, value, phase: 'initial', priority: null };
}

function mr(type, value, minimum) {
  return { key: '', target: 'mr', type, value, ...(minimum === undefined ? {} : { minimum }), phase: 'initial' };
}

function weaponDamageChange(value) {
  return { key: '', target: 'weaponDamage', type: 'add', value, phase: 'initial' };
}

function weaponHitChange(value) {
  return { key: '', target: 'weaponHit', type: 'add', value, phase: 'initial' };
}

/** A definition on a weapon that changes only that weapon. */
function thisItem(id, name, changes, extra = {}) {
  const definition = effect(id, name, changes, extra);
  return { ...definition, transfer: false, system: { ...definition.system, role: 'thisItem' } };
}

/** A test modifier on the skill with the given item ID. */
function skillTest(skillId, value) {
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
function selectedTest(selector, value, type = 'add') {
  return { key: '', target: 'skillTest', type, value, selector, phase: 'initial' };
}

/** A conditional test change on tests matching the selector: offered in the test dialog, never applied by itself. */
function conditionalTest(selector, value, condition, type = 'add') {
  return { ...selectedTest(selector, value, type), conditional: true, condition };
}

function characteristic(target, type, value, minimum) {
  return { key: '', target, type, value, ...(minimum === undefined ? {} : { minimum }), phase: 'initial' };
}

describe('effect-contributions.js', function () {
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
    it('offers "this item" definitions only the weapon hit and damage targets, and actor effects no hit modifier', function () {
      assert.deepStrictEqual(effectTargets({ system: { role: 'thisItem' } }, 'Item'), ['weaponHit', 'weaponDamage']);
      assert.ok(effectTargets({ system: {} }, 'Actor').includes('ap'));
      assert.ok(effectTargets({ system: {} }, 'Actor').includes('weaponDamage'));
      assert.ok(!effectTargets({ system: {} }, 'Actor').includes('weaponHit'));
    });

    it('never transfers a "this item" definition, and leaves transfer alone on effects without a role', function () {
      assert.strictEqual(roleTransfer({ transfer: true, system: { role: 'thisItem' } }), false);
      assert.strictEqual(roleTransfer({ transfer: true, system: {} }), undefined);
    });

    it('offers "apply to recipient" templates the same targets as actor effects, including skill tests, and never transfers them', function () {
      const actorTargets = effectTargets({ system: {} }, 'Actor');
      assert.ok(actorTargets.includes('skillTest'));
      assert.deepStrictEqual(effectTargets({ system: { role: 'applyToRecipient' } }, 'Item'), actorTargets);
      assert.strictEqual(roleTransfer({ transfer: true, system: { role: 'applyToRecipient' } }), false);
    });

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

    it('offers item effects without a role, stored before v0.9, no targets at all', function () {
      assert.deepStrictEqual(effectTargets({ system: {} }, 'Item'), []);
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

    it('offers only the add operation, to actor effects and spell templates', function () {
      for (const target of ['hpMax', 'mpMax']) {
        assert.deepStrictEqual(EFFECT_TARGETS[target].types, ['add']);
        assert.ok(effectTargets({ system: {} }, 'Actor').includes(target));
        assert.ok(effectTargets({ system: { role: 'applyToRecipient' } }, 'Item').includes(target));
      }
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

  describe('#referencedCharacteristics()', function () {
    it('finds the characteristics a formula references directly, braced or not', function () {
      assert.deepStrictEqual(
        ['@int+@pow', '@{dex} * 2', '@str+@dex+@str', '@int - @int + 50'].map(referencedCharacteristics),
        [['int', 'pow'], ['dex'], ['str', 'dex'], ['int']],
      );
    });

    it('finds none in a fixed value, a skill reference or another word starting like a characteristic', function () {
      assert.deepStrictEqual(
        ['70', '@skills.athletics.value', '@strength + 10', '', undefined].map(referencedCharacteristics),
        [[], [], [], [], []],
      );
    });
  });

  describe('#formatContribution()', function () {
    it('shows each operation with its amount', function () {
      assert.deepStrictEqual(
        [
          ['add', 3],
          ['add', -2],
          ['multiply', 0.5],
          ['override', 8],
        ].map(([type, value]) => formatContribution({ type, value })),
        ['+3', '−2', '×0.5', '= 8'],
      );
    });

    it('shows damage terms signed, as the damage formula does', function () {
      assert.deepStrictEqual(
        ['1d6', '+2', '-1D4+1', ''].map((value) => formatContribution({ type: 'add', value })),
        ['+1D6', '+2', '-1D4+1', ''],
      );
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

    it('resolves a copied passive-shaped item effect on the new actor by skill slug, not item id', function () {
      // Owner passive collection belongs to Itm2/OQ-40; this is the item effect data it will supply as a change.
      const passive = {
        _id: 'passive000000001',
        name: 'Wolf Form',
        img: 'systems/oq/assets/icons/themed/ink-swirl.svg',
        disabled: false,
        transfer: true,
        description: '',
        flags: {},
        system: {
          sourceName: '',
          changes: [selectedTest({ type: 'standard', value: 'close-combat' }, 20)],
        },
      };
      const originalSkill = { id: 'actorASkill', group: 'combat', slug: 'close-combat' };
      const copiedSkill = { id: 'actorBSkill', group: 'combat', slug: 'close-combat' };
      const namedPassive = structuredClone(passive);
      namedPassive.system.changes = [skillTest('actorASkill', 20)];

      assert.strictEqual(skillTestModifier(originalSkill, activeEffectChanges([passive])).value, 20);
      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([structuredClone(passive)])).value, 20);
      assert.strictEqual(skillTestModifier(copiedSkill, activeEffectChanges([namedPassive])).value, 0);
      const copiedEntry = effectListEntry(structuredClone(passive), ['skillTest'], {
        skills: [{ id: copiedSkill.id, name: 'Close Combat', slug: copiedSkill.slug }],
      });
      assert.strictEqual(copiedEntry.state, 'enabled');
      assert.strictEqual(copiedEntry.changes[0].skillName, 'Close Combat');
      const namedEntry = effectListEntry(namedPassive, ['skillTest'], {
        skills: [{ id: copiedSkill.id, name: 'Close Combat', slug: copiedSkill.slug }],
      });
      assert.strictEqual(namedEntry.state, 'missingTarget');
    });
  });

  describe('characteristic-based selectors', function () {
    const onCharacteristic = (value) => ({ type: 'characteristic', value });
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
    const onAthletics = { type: 'standard', value: 'athletics' };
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

    it('offers templates standard, group, characteristic and all skill selectors, never a named skill item', function () {
      assert.deepStrictEqual(selectorTypes('skillTest', 'applyToRecipient'), [
        'standard',
        'group',
        'characteristic',
        'all',
      ]);
      assert.deepStrictEqual(selectorTypes('skillTest'), ['skill', 'standard', 'group', 'characteristic', 'all']);
      assert.deepStrictEqual(selectorTypes('ap', 'applyToRecipient'), []);
    });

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
