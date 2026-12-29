import assert from 'assert';
import {
  EFFECT_TARGETS,
  effectTargets,
  roleTransfer,
  referencedCharacteristics,
  selectorTypes,
} from '../src/module/utils/effect-vocabulary.js';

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

    it('offers item effects without a role, stored before v0.9, no targets at all', function () {
      assert.deepStrictEqual(effectTargets({ system: {} }, 'Item'), []);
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
