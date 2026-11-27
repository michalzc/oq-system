import assert from 'assert';
import { activeEffectChanges, attributeContribution } from '../src/module/utils/effect-contributions.js';
import {
  appliedEffectData,
  castSnapshot,
  proposedTiming,
  recipientChoices,
  resolveTemplate,
  templateKey,
  validateSnapshot,
} from '../src/module/utils/applied-effects.js';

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

  describe('castSnapshot', function () {
    const protectionTemplate = () =>
      template([ap(1, { perMagnitude: true })], {
        templateDuration: { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 0 },
      });
    const cast = (overrides = {}) =>
      castSnapshot({
        source: { name: 'Protection', uuid: 'Actor.caster0000000001.Item.spell00000000001', type: 'spell' },
        spellType: 'personal',
        speaker: { actorUuid: 'Actor.caster0000000001', tokenUuid: 'Scene.scene00000000001.Token.tokn000000000001' },
        magnitude: 3,
        outcome: 'success',
        templates: [{ template: protectionTemplate(), item: { uuid: 'x', compendiumSource: SRD_PROTECTION } }],
        ...overrides,
      });

    it('records Protection 3 as +3 AP for ten minutes, with its source and speaker', function () {
      const snapshot = cast();
      assert.strictEqual(snapshot.sourceName, 'Protection');
      assert.strictEqual(snapshot.magnitude, 3);
      assert.strictEqual(snapshot.outcome, 'success');
      assert.strictEqual(snapshot.speaker.tokenUuid, 'Scene.scene00000000001.Token.tokn000000000001');
      assert.deepStrictEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 3 }]);
      assert.deepStrictEqual(snapshot.templates[0].duration, { clock: 'worldTime', unit: 'minutes', amount: 10 });
      assert.strictEqual(snapshot.templates[0].key, `${SRD_PROTECTION}.ActiveEffect.tmplProtection01`);
    });

    it('is recorded only for a success or a critical success with templates', function () {
      assert.ok(cast());
      assert.ok(cast({ outcome: 'criticalSuccess' }));
      assert.strictEqual(cast({ outcome: 'failure' }), undefined);
      assert.strictEqual(cast({ outcome: 'fumble' }), undefined);
      assert.strictEqual(cast({ templates: [] }), undefined);
    });

    it('survives a JSON round trip, as message flags store it, and validates', function () {
      assert.deepStrictEqual(validateSnapshot(JSON.parse(JSON.stringify(cast()))), { valid: true });
    });
  });

  describe('validateSnapshot', function () {
    const valid = () =>
      castSnapshot({
        source: { name: 'Protection', uuid: 'Item.spell00000000001', type: 'spell' },
        spellType: 'personal',
        speaker: { actorUuid: 'Actor.caster0000000001' },
        magnitude: 2,
        outcome: 'success',
        templates: [{ template: template([ap(1, { perMagnitude: true })]), item: { uuid: 'Item.spell00000000001' } }],
      });

    it('refuses an unknown format version', function () {
      assert.deepStrictEqual(validateSnapshot({ ...valid(), version: 99 }), { valid: false, reason: 'version' });
    });

    it('refuses a snapshot missing its magnitude, speaker or templates', function () {
      const { magnitude, ...withoutMagnitude } = valid();
      assert.strictEqual(validateSnapshot(withoutMagnitude).valid, false);
      assert.strictEqual(validateSnapshot({ ...valid(), speaker: undefined }).valid, false);
      assert.strictEqual(validateSnapshot({ ...valid(), templates: [] }).valid, false);
      assert.ok(magnitude);
    });

    it('refuses a template missing its key, changes or duration', function () {
      const broken = (field) => {
        const snapshot = valid();
        delete snapshot.templates[0][field];
        return validateSnapshot(snapshot);
      };
      for (const field of ['key', 'name', 'changes', 'duration']) assert.strictEqual(broken(field).valid, false, field);
    });

    it('refuses something that is not a snapshot at all', function () {
      assert.strictEqual(validateSnapshot(undefined).valid, false);
      assert.strictEqual(validateSnapshot('Protection').valid, false);
    });
  });

  describe('recipientChoices', function () {
    const ally = (extra = {}) => ({
      tokenUuid: 'Scene.scene00000000001.Token.allyToken0000001',
      actorUuid: 'Actor.ally000000000001',
      linked: true,
      name: 'Ally',
      owned: true,
      ...extra,
    });
    const caster = (extra = {}) => ({
      tokenUuid: 'Scene.scene00000000001.Token.casterToken00001',
      actorUuid: 'Actor.caster0000000001',
      linked: true,
      name: 'Caster',
      owned: false,
      ...extra,
    });

    it("prefills the recipient's owner's targeted token and offers Self", function () {
      const { choices, selected } = recipientChoices({ targets: [ally()], self: caster(), isGM: false });
      assert.deepStrictEqual(
        choices.map(({ name, self, targeted, permitted }) => ({ name, self, targeted, permitted })),
        [
          { name: 'Ally', self: false, targeted: true, permitted: true },
          { name: 'Caster', self: true, targeted: false, permitted: false },
        ],
      );
      assert.strictEqual(selected, 'Actor.ally000000000001');
    });

    it('lists a recipient the user does not own as needing its owner or a GM, and selects nothing', function () {
      // The caster's own player: owns the caster, not the ally. Owning the caster grants nothing for the ally.
      const { choices, selected } = recipientChoices({
        targets: [ally({ owned: false })],
        self: caster({ owned: true }),
        isGM: false,
      });
      assert.strictEqual(choices.find(({ name }) => name === 'Ally').permitted, false);
      assert.strictEqual(selected, undefined);
    });

    it('lets a GM apply to any recipient', function () {
      const { choices, selected } = recipientChoices({ targets: [ally({ owned: false })], self: caster(), isGM: true });
      assert.ok(choices.every(({ permitted }) => permitted));
      assert.strictEqual(selected, 'Actor.ally000000000001');
    });

    it("takes Self from the speaker's unlinked token, apart from its base actor", function () {
      const speaker = caster({ linked: false, owned: true, actorUuid: 'Actor.goblinBase000001' });
      const { choices } = recipientChoices({ targets: [], self: speaker, isGM: false });
      assert.deepStrictEqual(choices, [
        {
          key: 'Scene.scene00000000001.Token.casterToken00001',
          name: 'Caster',
          tokenUuid: 'Scene.scene00000000001.Token.casterToken00001',
          actorUuid: 'Actor.goblinBase000001',
          self: true,
          targeted: false,
          permitted: true,
        },
      ]);
    });

    it('lists a targeted caster once, as Self', function () {
      const { choices, selected } = recipientChoices({
        targets: [caster({ owned: true })],
        self: caster({ owned: true }),
        isGM: false,
      });
      assert.strictEqual(choices.length, 1);
      assert.ok(choices[0].self && choices[0].targeted);
      assert.strictEqual(selected, 'Actor.caster0000000001');
    });

    it('offers only the targets when the speaker is gone', function () {
      const { choices } = recipientChoices({ targets: [ally()], self: null, isGM: false });
      assert.deepStrictEqual(
        choices.map(({ name }) => name),
        ['Ally'],
      );
    });
  });

  describe('proposedTiming', function () {
    const outsideCombat = { worldTime: 1000, combat: null };
    const inCombat = { worldTime: 1000, combat: { id: 'combat0000000001', round: 4 } };

    it('ends a world-time duration that many seconds after the start', function () {
      const timing = proposedTiming({ clock: 'worldTime', unit: 'minutes', amount: 10 }, outsideCombat);
      assert.deepStrictEqual(timing, { start: { worldTime: 1000 }, deadline: { worldTime: 1600 } });
      assert.deepStrictEqual(proposedTiming({ clock: 'worldTime', unit: 'hours', amount: 1 }, inCombat).deadline, {
        worldTime: 4600,
      });
    });

    it('starts a round duration in the current round and ends it at the start of the round after the last', function () {
      const timing = proposedTiming({ clock: 'rounds', amount: 2 }, inCombat);
      assert.deepStrictEqual(timing, {
        start: { worldTime: 1000, combatId: 'combat0000000001', round: 4 },
        deadline: { combatId: 'combat0000000001', round: 6 },
      });
    });

    it('gives a round duration outside combat no deadline', function () {
      assert.deepStrictEqual(proposedTiming({ clock: 'rounds', amount: 2 }, outsideCombat), {
        start: { worldTime: 1000 },
        deadline: null,
        outsideCombat: true,
      });
    });

    it('gives an effect without a clock no deadline', function () {
      assert.deepStrictEqual(proposedTiming({ clock: 'none' }, inCombat), {
        start: { worldTime: 1000 },
        deadline: null,
      });
    });
  });

  describe('appliedEffectData', function () {
    const snapshot = () =>
      castSnapshot({
        source: { name: 'Protection', uuid: 'Actor.caster0000000001.Item.spell00000000001', type: 'spell' },
        spellType: 'personal',
        speaker: { actorUuid: 'Actor.caster0000000001' },
        magnitude: 3,
        outcome: 'success',
        templates: [
          {
            template: template([ap(1, { perMagnitude: true })], {
              templateDuration: { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 0 },
            }),
            item: { uuid: 'Item.x', compendiumSource: SRD_PROTECTION },
          },
        ],
      });
    const applied = () => {
      const cast = snapshot();
      return appliedEffectData(cast, cast.templates[0], {
        sourceName: 'Protection (Caster)',
        messageId: 'message000000001',
        applicationId: 'application00001',
        start: { worldTime: 1000 },
      });
    };

    it('gives the ally 5 AP over 2 AP armour from Protection 3', function () {
      const changes = activeEffectChanges([{ _id: 'applied', ...applied() }]);
      assert.strictEqual(attributeContribution('ap', 2, changes).value, 5);
    });

    it('records where it came from and how long it lasts, as an enabled actor effect without a role', function () {
      const data = applied();
      assert.strictEqual(data.name, 'Protection');
      assert.strictEqual(data.img, 'systems/oq/assets/icons/themed/magic-swirl.svg');
      assert.strictEqual(data.description, '<p>One armour point per magnitude.</p>');
      assert.strictEqual(data.disabled, false);
      assert.strictEqual(data.system.sourceName, 'Protection (Caster)');
      assert.strictEqual(data.system.role, undefined);
      assert.deepStrictEqual(data.system.applied, {
        templateKey: `${SRD_PROTECTION}.ActiveEffect.tmplProtection01`,
        sourceName: 'Protection',
        sourceUuid: 'Actor.caster0000000001.Item.spell00000000001',
        sourceType: 'spell',
        messageId: 'message000000001',
        applicationId: 'application00001',
        magnitude: 3,
        duration: { clock: 'worldTime', unit: 'minutes', amount: 10 },
        start: { worldTime: 1000 },
      });
    });
  });
});
