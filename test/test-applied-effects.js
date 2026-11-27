import assert from 'assert';
import { resolveTemplate, templateKey } from '../src/module/utils/applied-effects.js';

const SRD_PROTECTION = 'Compendium.oq.spells.Item.g6dVEuxsN0egrt3O';

function ap(value, extra = {}) {
  return { key: '', target: 'ap', type: 'add', value, phase: 'initial', priority: null, ...extra };
}

function template(changes, { templateDuration, ...extra } = {}) {
  return {
    _id: 'tmplProtection01',
    name: 'Protection',
    img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
    description: '<p>One armour point per magnitude.</p>',
    disabled: false,
    system: { role: 'applyToRecipient', sourceName: '', changes, ...(templateDuration ? { templateDuration } : {}) },
    ...extra,
  };
}

describe('applied-effects', function () {
  describe('resolveTemplate', function () {
    it('multiplies a per-magnitude value by the cast magnitude', function () {
      const resolved = resolveTemplate(template([ap(1, { perMagnitude: true })]), 3);
      assert.deepStrictEqual(resolved.changes, [{ target: 'ap', type: 'add', value: 3 }]);
    });

    it('keeps fixed values and minimums whatever the magnitude', function () {
      const slow = { key: '', target: 'mr', type: 'multiply', value: 0.5, minimum: 1, phase: 'initial' };
      const resolved = resolveTemplate(template([ap(2), slow]), 4);
      assert.deepStrictEqual(resolved.changes, [
        { target: 'ap', type: 'add', value: 2 },
        { target: 'mr', type: 'multiply', value: 0.5, minimum: 1 },
      ]);
    });

    it('leaves out changes the actor vocabulary does not know', function () {
      const macro = { key: 'system.attributes.ap.mod', type: 'add', value: '1', phase: 'initial' };
      const damage = { key: '', target: 'weaponDamage', type: 'add', value: '1D4', phase: 'initial' };
      const resolved = resolveTemplate(template([macro, damage, ap(1, { perMagnitude: true })]), 2);
      assert.deepStrictEqual(resolved.changes, [{ target: 'ap', type: 'add', value: 2 }]);
    });

    it('adds the per-magnitude increase to the base duration', function () {
      const templateDuration = { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 5 };
      const resolved = resolveTemplate(template([], { templateDuration }), 3);
      assert.deepStrictEqual(resolved.duration, { clock: 'worldTime', unit: 'minutes', amount: 25 });
    });

    it('records rounds without a unit', function () {
      const templateDuration = { clock: 'rounds', unit: 'minutes', base: 1, perMagnitude: 1 };
      const resolved = resolveTemplate(template([], { templateDuration }), 2);
      assert.deepStrictEqual(resolved.duration, { clock: 'rounds', amount: 3 });
    });

    it('records no clock for a template without a duration', function () {
      assert.deepStrictEqual(resolveTemplate(template([]), 3).duration, { clock: 'none' });
      const templateDuration = { clock: 'none', unit: 'minutes', base: 10, perMagnitude: 0 };
      assert.deepStrictEqual(resolveTemplate(template([], { templateDuration }), 3).duration, { clock: 'none' });
    });

    it('records the name, icon, rules text and key of the template', function () {
      const item = { uuid: 'Actor.caster0000000001.Item.spell00000000001', compendiumSource: SRD_PROTECTION };
      const resolved = resolveTemplate(template([]), 1, item);
      assert.strictEqual(resolved.name, 'Protection');
      assert.strictEqual(resolved.img, 'systems/oq/assets/icons/themed/magic-swirl.svg');
      assert.strictEqual(resolved.rulesText, '<p>One armour point per magnitude.</p>');
      assert.strictEqual(resolved.key, `${SRD_PROTECTION}.ActiveEffect.tmplProtection01`);
    });
  });

  describe('templateKey', function () {
    it('gives copies of one compendium spell the same key', function () {
      const onCaster = { uuid: 'Actor.caster0000000001.Item.spell00000000001', compendiumSource: SRD_PROTECTION };
      const onAlly = { uuid: 'Actor.ally000000000001.Item.spell00000000002', compendiumSource: SRD_PROTECTION };
      assert.strictEqual(templateKey(onCaster, 'tmplProtection01'), templateKey(onAlly, 'tmplProtection01'));
      assert.strictEqual(templateKey(onCaster, 'tmplProtection01'), `${SRD_PROTECTION}.ActiveEffect.tmplProtection01`);
    });

    it('keys a template of a spell not from a compendium by the spell itself', function () {
      const worldSpell = { uuid: 'Item.homebrew00000001', compendiumSource: null };
      assert.strictEqual(
        templateKey(worldSpell, 'tmpl000000000001'),
        'Item.homebrew00000001.ActiveEffect.tmpl000000000001',
      );
      const owned = { uuid: 'Actor.caster0000000001.Item.homebrew00000002' };
      assert.notStrictEqual(templateKey(owned, 'tmpl000000000001'), templateKey(worldSpell, 'tmpl000000000001'));
    });

    it('tells templates of one spell apart', function () {
      const spell = { uuid: 'Item.homebrew00000001' };
      assert.notStrictEqual(templateKey(spell, 'tmpl000000000001'), templateKey(spell, 'tmpl000000000002'));
    });
  });
});
