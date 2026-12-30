import assert from 'assert';
import {
  EFFECT_TARGETS,
  effectTargets,
  roleTransfer,
  staysOnItem,
  referencedCharacteristics,
  selectorTypes,
  eligibleStates,
  passiveInactiveReason,
} from '../src/module/utils/effect-vocabulary.js';
import { ap, effect, passive, thisItem } from './helpers/effects.js';

describe('effect-vocabulary.js', function () {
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

    it('offers "owner while active" passives the targets and selectors of actor effects, and always transfers them', function () {
      const role = 'ownerWhileActive';
      assert.deepStrictEqual(effectTargets({ system: { role } }, 'Item'), effectTargets({ system: {} }, 'Actor'));
      assert.deepStrictEqual(selectorTypes('skillTest', role), selectorTypes('skillTest'));
      assert.strictEqual(roleTransfer({ transfer: false, system: { role } }), true);
    });

    it('keeps "this item" definitions and templates on their item, but not passives or effects without a role', function () {
      const stays = (role) => staysOnItem({ system: { role } });
      assert.deepStrictEqual(['thisItem', 'applyToRecipient'].map(stays), [true, true]);
      assert.deepStrictEqual(['ownerWhileActive', undefined].map(stays), [false, false]);
    });

    it('offers item effects without a role, stored before v0.9, no targets at all', function () {
      assert.deepStrictEqual(effectTargets({ system: {} }, 'Item'), []);
    });
  });

  describe('passive eligibility', function () {
    const item = (type, state) => ({ type, system: { state } });
    const reasonFor = (definition, type) => (state) => passiveInactiveReason(definition, item(type, state));

    it('is by default readied for weapons and equipment, worn for armour and natural for natural items', function () {
      const ward = passive('ward', 'Ward', [ap('add', 2)]);
      const ineligible = 'ineligible';
      assert.deepStrictEqual(['readied', 'carried', 'stored', 'natural'].map(reasonFor(ward, 'weapon')), [
        undefined,
        ineligible,
        ineligible,
        undefined,
      ]);
      assert.deepStrictEqual(['worn', 'carried', 'stored', 'natural'].map(reasonFor(ward, 'armour')), [
        undefined,
        ineligible,
        ineligible,
        undefined,
      ]);
      assert.deepStrictEqual(['readied', 'carried', 'stored'].map(reasonFor(ward, 'equipment')), [
        undefined,
        ineligible,
        ineligible,
      ]);
    });

    it('follows the stored eligible states instead of the defaults, and no state when none is ticked', function () {
      const carried = passive('ward', 'Ward', [], { eligibleStates: ['carried'] });
      assert.deepStrictEqual(['readied', 'carried'].map(reasonFor(carried, 'equipment')), ['ineligible', undefined]);
      const never = passive('ward', 'Ward', [], { eligibleStates: [] });
      assert.strictEqual(reasonFor(never, 'equipment')('readied'), 'ineligible');
    });

    it('reads eligible states from an effect document, which holds them as a set', function () {
      const ward = { system: { role: 'ownerWhileActive', eligibleStates: new Set(['stored']) } };
      assert.deepStrictEqual(eligibleStates(ward, 'equipment'), ['stored']);
    });

    it('is off in every state while the switch is off, and says so first', function () {
      const off = passive('ward', 'Ward', [], { disabled: true });
      assert.deepStrictEqual(['readied', 'stored'].map(reasonFor(off, 'equipment')), ['disabled', 'disabled']);
    });

    it('depends only on the switch for item types without states', function () {
      const hide = passive('hide', 'Thick hide', []);
      assert.strictEqual(passiveInactiveReason(hide, { type: 'specialAbility', system: {} }), undefined);
      assert.strictEqual(
        passiveInactiveReason({ ...hide, disabled: true }, { type: 'specialAbility', system: {} }),
        'disabled',
      );
    });

    it('never makes effects of other roles ineligible', function () {
      const stored = item('weapon', 'stored');
      assert.strictEqual(passiveInactiveReason(thisItem('edge', 'Edge', []), stored), undefined);
      assert.strictEqual(passiveInactiveReason(effect('old', 'Old effect', []), stored), undefined);
    });
  });

  describe('#normalMaximums()', function () {
    it('offers only the add operation, to actor effects and spell templates', function () {
      for (const target of ['hpMax', 'mpMax']) {
        assert.deepStrictEqual(EFFECT_TARGETS[target].types, ['add']);
        assert.ok(effectTargets({ system: {} }, 'Actor').includes(target));
        assert.ok(effectTargets({ system: { role: 'applyToRecipient' } }, 'Item').includes(target));
      }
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

  describe('standard skill targets in the effects list and the editor', function () {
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
  });
});
