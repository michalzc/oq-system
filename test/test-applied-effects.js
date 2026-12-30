import assert from 'assert';
import { activeEffectChanges, attributeContribution } from '../src/module/utils/effect-calculations.js';
import {
  appliedEffectData,
  appliedEffectId,
  applicationPlan,
  revalidateApplication,
  applicationReceipts,
  endedReceiptTime,
  castSnapshot,
  proposedTiming,
  recipientChoices,
  resolveTemplate,
  selectedTemplates,
  templateChoices,
  templateKey,
  validateSnapshot,
  receiptsToAdd,
  writeOutcome,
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

    it('multiplies the dice and numbers of a per-magnitude damage term, and keeps a fixed one', function () {
      const damage = (value, extra) => ({ key: '', target: 'weaponDamage', type: 'add', value, ...extra });
      const perMagnitude = { perMagnitude: true };
      const resolved = resolveTemplate(
        template([
          damage('1', perMagnitude),
          damage('-2', perMagnitude),
          damage('d6+1', perMagnitude),
          damage('', perMagnitude),
          damage('1D6'),
        ]),
        3,
      );
      assert.deepStrictEqual(
        resolved.changes.map(({ value }) => value),
        ['+3', '-6', '+3D6+3', '', '1D6'],
      );
    });

    it('leaves out changes the actor vocabulary does not know', function () {
      const macro = { key: 'system.attributes.ap.mod', type: 'add', value: '1', phase: 'initial' };
      const hit = { key: '', target: 'weaponHit', type: 'add', value: 2, phase: 'initial' };
      const resolved = resolveTemplate(template([macro, hit, ap(1, { perMagnitude: true })]), 2);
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

    it("records the template's markers, and none for a template without them", function () {
      const venom = template([], { statuses: ['paralysis', 'stun'] });
      const resolved = resolveTemplate(venom, 1);
      venom.statuses.push('prone');
      assert.deepStrictEqual(resolved.statuses, ['paralysis', 'stun']);
      assert.deepStrictEqual(resolveTemplate(template([]), 1).statuses, []);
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

    it('records each alternative template of one cast as its own entry', function () {
      const shaken = template([ap(1, { perMagnitude: true })], { _id: 'tmplShaken000000', name: 'Shaken' });
      const flee = template([], { _id: 'tmplFlee00000000', name: 'Flee' });
      const snapshot = cast({
        templates: [
          { template: shaken, item: { uuid: 'x', compendiumSource: SRD_PROTECTION } },
          { template: flee, item: { uuid: 'x', compendiumSource: SRD_PROTECTION } },
        ],
      });
      assert.deepStrictEqual(
        snapshot.templates.map(({ name, key }) => ({ name, key })),
        [
          { name: 'Shaken', key: `${SRD_PROTECTION}.ActiveEffect.tmplShaken000000` },
          { name: 'Flee', key: `${SRD_PROTECTION}.ActiveEffect.tmplFlee00000000` },
        ],
      );
      assert.deepStrictEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 3 }]);
      assert.deepStrictEqual(snapshot.templates[1].changes, []);
      assert.deepStrictEqual(validateSnapshot(snapshot), { valid: true });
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

    it('accepts damage terms, blank ones included, and refuses unreadable values', function () {
      const withChange = (target, value) => {
        const snapshot = valid();
        snapshot.templates[0].changes = [{ target, type: 'add', value }];
        return validateSnapshot(snapshot).valid;
      };
      assert.strictEqual(withChange('weaponDamage', '+2'), true);
      assert.strictEqual(withChange('weaponDamage', '1D6'), true);
      assert.strictEqual(withChange('weaponDamage', ''), true);
      assert.strictEqual(withChange('weaponDamage', '@str'), false);
      assert.strictEqual(withChange('weaponDamage', null), false);
      assert.strictEqual(withChange('ap', '2'), false);
    });

    it('accepts an older snapshot without markers and refuses malformed ones', function () {
      const withStatuses = (statuses) => {
        const snapshot = valid();
        snapshot.templates[0].statuses = statuses;
        return validateSnapshot(snapshot).valid;
      };
      const older = valid();
      delete older.templates[0].statuses;
      assert.strictEqual(validateSnapshot(older).valid, true);
      assert.strictEqual(withStatuses(['paralysis']), true);
      for (const malformed of [null, 'paralysis', [''], [null], { 0: 'paralysis' }]) {
        assert.strictEqual(withStatuses(malformed), false, JSON.stringify(malformed));
      }
    });

    it('refuses a duration whose clock lacks its amount or unit', function () {
      const withDuration = (duration) => {
        const snapshot = valid();
        snapshot.templates[0].duration = duration;
        return validateSnapshot(snapshot).valid;
      };
      assert.strictEqual(withDuration({ clock: 'worldTime', amount: 10 }), false);
      assert.strictEqual(withDuration({ clock: 'worldTime', unit: 'fortnights', amount: 10 }), false);
      assert.strictEqual(withDuration({ clock: 'worldTime', unit: 'minutes' }), false);
      assert.strictEqual(withDuration({ clock: 'rounds' }), false);
      assert.strictEqual(withDuration({ clock: 'rounds', amount: 2 }), true);
      assert.strictEqual(withDuration({ clock: 'worldTime', unit: 'minutes', amount: 10 }), true);
      assert.strictEqual(withDuration({ clock: 'none' }), true);
    });

    it('refuses something that is not a snapshot at all', function () {
      assert.strictEqual(validateSnapshot(undefined).valid, false);
      assert.strictEqual(validateSnapshot('Protection').valid, false);
    });
  });

  describe('alternative template selection', function () {
    const entry = (id, name) => ({
      key: `Item.spell00000000001.ActiveEffect.${id}`,
      name,
      changes: [],
      duration: { clock: 'none' },
    });
    const first = entry('tmplShaken000000', 'Shaken');
    const second = entry('tmplFlee00000000', 'Flee');
    const third = entry('tmplComa00000000', 'Coma');
    const snapshot = (...templates) => ({ templates });

    describe('templateChoices', function () {
      it('offers each alternative as its own unchecked choice', function () {
        assert.deepStrictEqual(templateChoices(snapshot(first, second)), {
          alternatives: true,
          choices: [
            { index: 0, name: 'Shaken', selected: false },
            { index: 1, name: 'Flee', selected: false },
          ],
        });
      });

      it('treats the only template as chosen, with no choice to make', function () {
        assert.deepStrictEqual(templateChoices(snapshot(first)), {
          alternatives: false,
          choices: [{ index: 0, name: 'Shaken', selected: true }],
        });
      });
    });

    describe('selectedTemplates', function () {
      it('applies the only template of a one-template snapshot without a selection', function () {
        assert.deepStrictEqual(selectedTemplates(snapshot(first), []), {
          entries: [first],
          indices: [0],
          complete: true,
        });
      });

      it('refuses an empty selection when a snapshot holds alternatives', function () {
        assert.deepStrictEqual(selectedTemplates(snapshot(first, second), []), {
          entries: [],
          indices: [],
          complete: false,
        });
      });

      it('applies only the chosen alternatives, in snapshot order and once each', function () {
        assert.deepStrictEqual(selectedTemplates(snapshot(first, second, third), [2, 0, 0]), {
          entries: [first, third],
          indices: [0, 2],
          complete: true,
        });
      });

      it('refuses an unknown or non-index selection', function () {
        const alternatives = snapshot(first, second);
        for (const selected of [[2], [-1], [0, 9], ['0'], [0.5], '0']) {
          assert.deepStrictEqual(
            selectedTemplates(alternatives, selected),
            { entries: [], indices: [], complete: false },
            JSON.stringify(selected),
          );
        }
      });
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

    it('carries the markers its template had when cast, and none from a snapshot without markers', function () {
      const spell = { name: 'Venom', uuid: 'Item.venom00000000001', type: 'spell' };
      const venom = template([], { statuses: ['paralysis'] });
      const cast = castSnapshot({
        source: spell,
        speaker: { actorUuid: 'Actor.caster0000000001' },
        magnitude: 1,
        outcome: 'success',
        templates: [{ template: venom, item: spell }],
      });
      venom.statuses.push('prone');
      const statuses = () => appliedEffectData(cast, cast.templates[0], { start: { worldTime: 0 } }).statuses;
      assert.deepStrictEqual(statuses(), ['paralysis']);
      delete cast.templates[0].statuses;
      assert.deepStrictEqual(statuses(), []);
    });
  });

  describe('appliedEffectId', function () {
    const ally = 'Actor.ally000000000001';
    const shaken = `${SRD_PROTECTION}.ActiveEffect.tmplShaken000000`;
    const flee = `${SRD_PROTECTION}.ActiveEffect.tmplFlee00000000`;

    it('derives the same document id from the same confirmation, recipient and template', function () {
      const id = appliedEffectId('application00001', ally, shaken);
      assert.match(id, /^[a-zA-Z0-9]{16}$/);
      assert.strictEqual(appliedEffectId('application00001', ally, shaken), id);
    });

    it('derives another id for another confirmation, recipient or template', function () {
      const id = appliedEffectId('application00001', ally, shaken);
      assert.notStrictEqual(appliedEffectId('application00002', ally, shaken), id);
      assert.notStrictEqual(appliedEffectId('application00001', 'Scene.s.Token.goblin0000000001', shaken), id);
      assert.notStrictEqual(appliedEffectId('application00001', ally, flee), id);
    });

    it('derives a stable id per template key, independent of its position in a snapshot', function () {
      const ids = (entries) =>
        Object.fromEntries(entries.map((key) => [key, appliedEffectId('application00001', ally, key)]));
      const forward = ids([shaken, flee]);
      const reversed = ids([flee, shaken]);
      assert.deepStrictEqual(reversed, forward);
      assert.notStrictEqual(forward[shaken], forward[flee]);
    });
  });

  describe('applicationPlan', function () {
    const receipt = (extra = {}) => ({
      applicationId: 'application00001',
      messageId: 'message000000001',
      templateKey: `${SRD_PROTECTION}.ActiveEffect.tmplProtection01`,
      sourceName: 'Protection',
      effectId: 'effect0000000001',
      confirmedTime: 1000,
      ...extra,
    });
    const effect = (extra = {}) => ({ _id: 'effect0000000001', disabled: false, ...extra });
    // Receipts are stored by the id of their effect.
    const plan = ({ receipts, ...options }) =>
      applicationPlan({
        messageId: 'message000000001',
        applicationId: 'application00002',
        newApplication: false,
        receipts: Object.fromEntries(receipts.map(({ effectId, ...stored }) => [effectId, stored])),
        ...options,
      });

    const review = {
      receipts: [],
      templates: [{ key: 'protection', name: 'Protection' }],
      effects: [
        { id: 'key', name: 'Ward', system: { applied: { templateKey: 'protection' } } },
        { id: 'name', name: 'Protection', system: { applied: { templateKey: 'other' } } },
        { id: 'other', name: 'Fanaticism', description: 'Rules', system: { applied: { templateKey: 'fan' } } },
        effect(),
      ],
    };

    it('flags only the chosen alternative templates as duplicates and leaves other branches to end', function () {
      const effects = [
        { id: 'shaken', name: 'Shaken', system: { applied: { templateKey: 'fear-shaken', magnitude: 1 } } },
        { id: 'ward', name: 'Fanaticism', system: { applied: { templateKey: 'fan', magnitude: 2 } } },
      ];
      const flee = plan({ receipts: [], effects, templates: [{ key: 'fear-flee', name: 'Flee' }], decisions: {} });
      assert.deepStrictEqual(
        flee.existing.map(({ id, duplicate }) => [id, duplicate]),
        [
          ['shaken', false],
          ['ward', false],
        ],
      );
      assert.strictEqual(flee.complete, true);
      const fleeEndingShaken = plan({
        receipts: [],
        effects,
        templates: [{ key: 'fear-flee', name: 'Flee' }],
        decisions: { shaken: 'end' },
      });
      assert.deepStrictEqual(fleeEndingShaken.endIds, ['shaken']);
      const shaken = plan({
        receipts: [],
        effects,
        templates: [{ key: 'fear-shaken', name: 'Shaken' }],
        decisions: {},
      });
      assert.deepStrictEqual(
        shaken.existing.map(({ id, duplicate }) => [id, duplicate]),
        [
          ['shaken', true],
          ['ward', false],
        ],
      );
      assert.strictEqual(shaken.complete, false);
      const replaced = plan({
        receipts: [],
        effects,
        templates: [{ key: 'fear-shaken', name: 'Shaken' }],
        decisions: { shaken: 'replace' },
      });
      assert.strictEqual(replaced.complete, true);
      assert.deepStrictEqual(replaced.endIds, ['shaken']);
    });

    it('requires a decision for each key or name match and lists other applied effects', function () {
      const result = plan(review);
      assert.deepStrictEqual(
        result.existing.map((e) => [e.id, e.duplicate]),
        [
          ['key', true],
          ['name', true],
          ['other', false],
        ],
      );
      assert.strictEqual(result.existing[2].rulesText, 'Rules');
      assert.strictEqual(result.complete, false);
      const decisions = { key: 'replace', other: 'end' };
      assert.strictEqual(plan({ ...review, decisions }).complete, false);
      const ready = plan({ ...review, decisions: { ...decisions, name: 'alongside' } });
      assert.strictEqual(ready.complete, true);
      assert.deepStrictEqual(ready.endIds, ['key', 'other']);
      const kept = plan({ ...review, decisions: { ...decisions, name: 'keep' } });
      assert.strictEqual(kept.action, 'keep');
      assert.deepStrictEqual(kept.endIds, []);
    });

    it('requires review after a new duplicate, missing end-mark, lost permission or new receipt', function () {
      const confirmed = plan({ ...review, decisions: { key: 'alongside', name: 'replace', other: 'end' } });
      const check = (changes, permitted = true) =>
        revalidateApplication(confirmed, plan({ ...review, ...changes }), permitted);
      assert.strictEqual(check({}), 'ready');
      assert.strictEqual(check({ effects: [...review.effects, { ...review.effects[0], id: 'added' }] }), 'needsReview');
      assert.strictEqual(check({ effects: review.effects.slice(0, 2) }), 'needsReview');
      assert.strictEqual(check({}, false), 'needsReview');
      assert.strictEqual(check({ receipts: [receipt()] }), 'needsReview');
    });

    it('rechecks the original source, timing and contributions of marked effects after in-place edits', function () {
      const effects = structuredClone(review.effects);
      const marked = effects[2].system;
      Object.assign(marked.applied, { sourceUuid: 'Item.a', start: { worldTime: 1 }, duration: { amount: 2 } });
      marked.changes = [{ target: 'ap', value: 2 }];
      const confirmed = plan({ ...review, effects, decisions: { key: 'alongside', name: 'replace', other: 'end' } });
      for (const [object, key, value] of [
        [marked.applied, 'sourceUuid', 'Item.b'],
        [marked.applied.start, 'worldTime', 5],
        [marked.applied.duration, 'amount', 3],
        [marked.changes[0], 'value', 4],
      ]) {
        const original = object[key];
        object[key] = value;
        assert.strictEqual(revalidateApplication(confirmed, plan({ ...review, effects }), true), 'needsReview', key);
        object[key] = original;
      }
    });

    it('requires review when any stored field of a marked effect changed, whatever the field', function () {
      const stored = {
        ...review.effects[2],
        statuses: ['paralysis'],
        img: 'a.svg',
        showIcon: 1,
        anyLaterField: { deep: 1 },
        _stats: { modifiedTime: 1 },
      };
      const planWith = (changes) =>
        plan({
          ...review,
          effects: [...review.effects.slice(0, 2), { ...stored, ...changes }],
          decisions: { key: 'alongside', name: 'replace', other: 'end' },
        });
      const confirmed = planWith({});
      const check = (changes) => revalidateApplication(confirmed, planWith(changes), true);
      assert.strictEqual(check({}), 'ready');
      assert.strictEqual(check({ _stats: { modifiedTime: 2 } }), 'ready');
      for (const changes of [
        { statuses: ['dead'] },
        { img: 'b.svg' },
        { showIcon: 2 },
        { disabled: true },
        { description: 'Other rules' },
        { anyLaterField: { deep: 2 } },
      ]) {
        assert.strictEqual(check(changes), 'needsReview', JSON.stringify(changes));
      }
    });

    it('ignores order and unrelated removals but rechecks new effects and lost duplicates', function () {
      const confirmed = plan({ ...review, decisions: { key: 'alongside', name: 'replace' } });
      const check = (effects) => revalidateApplication(confirmed, plan({ ...review, effects }), true);
      assert.strictEqual(check([...review.effects].reverse()), 'ready');
      assert.strictEqual(check(review.effects.slice(0, 2)), 'ready');
      assert.strictEqual(check(review.effects.slice(1)), 'needsReview');
      assert.strictEqual(check([...review.effects, { ...review.effects[2], id: 'new' }]), 'needsReview');
    });

    it('applies to a recipient without earlier applications from this card', function () {
      const other = receipt({ messageId: 'message000000002' });
      assert.deepStrictEqual(plan({ receipts: [other], effects: [effect()] }), {
        earlier: [],
        requiresNewApplication: false,
        action: 'apply',
        existing: [],
        complete: true,
        endIds: [],
      });
    });

    it('shows the earlier application from this card with the state of its effect', function () {
      const states = (effects, extra) =>
        plan({ receipts: [receipt(extra)], effects }).earlier.map(({ state }) => state);
      assert.deepStrictEqual(states([effect()]), ['active']);
      assert.deepStrictEqual(states([effect({ disabled: true })]), ['disabled']);
      assert.deepStrictEqual(states([effect({ duration: { expired: true } })]), ['expired']);
      assert.deepStrictEqual(states([], { endedTime: 1300 }), ['ended']);
      // Deleted where its receipt could not be marked: the effect is gone all the same.
      assert.deepStrictEqual(states([]), ['ended']);
    });

    it('keeps the recipient as it is when it was applied before and new application is not ticked', function () {
      const kept = plan({ receipts: [receipt()], effects: [effect()] });
      assert.strictEqual(kept.requiresNewApplication, true);
      assert.strictEqual(kept.action, 'keep');
    });

    it('needs the tick even when the earlier application ended', function () {
      assert.strictEqual(plan({ receipts: [receipt({ endedTime: 1300 })], effects: [] }).action, 'keep');
      const ticked = plan({ receipts: [receipt({ endedTime: 1300 })], effects: [], newApplication: true });
      assert.strictEqual(ticked.action, 'apply');
    });

    it('reports a recipient this confirmation already wrote as applied, tick or not', function () {
      const written = receipt({ applicationId: 'application00002' });
      assert.strictEqual(plan({ receipts: [written], effects: [effect()] }).action, 'alreadyApplied');
      assert.strictEqual(
        plan({ receipts: [written], effects: [effect()], newApplication: true }).action,
        'alreadyApplied',
      );
    });
  });

  describe('application receipts', function () {
    const stored = (extra = {}) => ({
      applicationId: 'application00001',
      messageId: 'message000000001',
      templateKey: 'key',
      sourceName: 'Protection',
      confirmedTime: 1000,
      ...extra,
    });

    it('records one receipt per applied effect, by its id', function () {
      const effects = [
        { _id: 'effect0000000001', system: { applied: { templateKey: 'keyA' } } },
        { _id: 'effect0000000002', system: { applied: { templateKey: 'keyB' } } },
      ];
      const receipts = applicationReceipts({
        applicationId: 'application00001',
        messageId: 'message000000001',
        sourceName: 'Protection',
        confirmedTime: 1000,
        effects,
      });
      assert.deepStrictEqual(receipts, {
        effect0000000001: stored({ templateKey: 'keyA' }),
        effect0000000002: stored({ templateKey: 'keyB' }),
      });
    });

    it('adds only the receipts not stored yet, however often the same write is reported', function () {
      const receipts = { effect0000000001: stored() };
      const added = { effect0000000001: stored(), effect0000000002: stored() };
      assert.deepStrictEqual(receiptsToAdd(receipts, added), { effect0000000002: stored() });
      assert.deepStrictEqual(receiptsToAdd({ ...receipts, ...added }, added), {});
    });

    it("ends the receipt of a deleted effect, and leaves an ended one's time alone", function () {
      const receipts = { effect0000000001: stored(), effect0000000003: stored({ endedTime: 1100 }) };
      assert.strictEqual(endedReceiptTime(receipts, 'effect0000000001', 1300), 1300);
      assert.strictEqual(endedReceiptTime(receipts, 'effect0000000003', 1400), undefined);
      assert.strictEqual(endedReceiptTime(receipts, 'unrelated0000001', 1300), undefined);
    });
  });

  describe('writeOutcome', function () {
    it('reports applied when every planned effect exists, whether this write or an earlier one made it', function () {
      assert.strictEqual(writeOutcome({ plannedEffectIds: ['a', 'b'], effectIdsNow: ['x', 'a', 'b'] }), 'applied');
    });

    it('reports failed when a planned effect is missing after the write', function () {
      assert.strictEqual(writeOutcome({ plannedEffectIds: ['a', 'b'], effectIdsNow: ['a'] }), 'failed');
    });
  });
});
