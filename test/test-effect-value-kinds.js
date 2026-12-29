import assert from 'assert';
import { formatContribution, VALUE_KINDS } from '../src/module/utils/effect-value-kinds.js';
import { EFFECT_TARGETS } from '../src/module/utils/effect-vocabulary.js';
import { isReadableValue } from '../src/module/utils/effect-calculations.js';

const { number, damageTerm } = VALUE_KINDS;

describe('effect-value-kinds.js', function () {
  it('is named by every change target: weapon damage takes a damage term, every other target a number', function () {
    for (const [target, { kind }] of Object.entries(EFFECT_TARGETS)) {
      assert.strictEqual(kind, target === 'weaponDamage' ? damageTerm : number, target);
    }
  });

  it('saves a damage term as typed, trimmed, and anything that is no number as 0', function () {
    assert.strictEqual(damageTerm.toSaved(' 1d4 '), '1d4');
    assert.strictEqual(damageTerm.toSaved(null), '');
    assert.strictEqual(number.toSaved('2.5'), 2.5);
    assert.strictEqual(number.toSaved('1D4'), 0);
    assert.strictEqual(number.toSaved(null), 0);
  });

  it('lets a blank damage term be saved and recorded by a cast, but not count as a given value', function () {
    assert.strictEqual(damageTerm.canSave(damageTerm.blank), true);
    assert.strictEqual(damageTerm.canSave('  '), true);
    assert.strictEqual(isReadableValue({ target: 'weaponDamage', value: '' }), true);
    assert.strictEqual(damageTerm.isGiven(damageTerm.blank), false);
  });

  it('refuses an unreadable damage term everywhere', function () {
    for (const value of ['1D4 + @str', '2.5']) {
      assert.strictEqual(damageTerm.canSave(value), false, value);
      assert.strictEqual(damageTerm.isGiven(value), false, value);
      assert.strictEqual(isReadableValue({ target: 'weaponDamage', value }), false, value);
    }
  });

  it('counts only finite numbers as given, a blank one included', function () {
    assert.strictEqual(number.isGiven(number.blank), true);
    for (const value of ['2', null, NaN, Infinity]) assert.strictEqual(number.isGiven(value), false, String(value));
  });

  it('applies nothing for a value that leaves its target as it is', function () {
    assert.strictEqual(number.applied(0, 'add'), undefined);
    assert.strictEqual(number.applied(1, 'multiply'), undefined);
    assert.strictEqual(number.applied(0, 'override'), 0);
    assert.strictEqual(damageTerm.applied('0', 'add'), undefined);
    assert.strictEqual(damageTerm.applied('', 'add'), undefined);
    assert.strictEqual(damageTerm.applied('1d4', 'add'), '+1D4');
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
});
