import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { fakeApplications, FakeActor, FakeItem } from './helpers/foundry.js';
import { RollConfig } from '../src/module/consts/rolls-config.js';
import { SrdRules } from '../src/module/consts/rules-config.js';
import { activeEffectChanges, skillTestContributions } from '../src/module/utils/effect-calculations.js';
import { withEffects } from './helpers/effects.js';

const globals = ['Actor', 'Item', 'Roll', 'ChatMessage', 'CONFIG', 'game', 'ui', 'foundry', 'document'];
let savedGlobals;
let OQSpell, OQBaseActor;
let dialogs, rolls, rollSteps, messages, warnings;
let nextItemId;

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
const tick = () => new Promise((resolve) => setImmediate(resolve));

function apply(target, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split('.');
    const key = keys.pop();
    keys.reduce((object, key) => object[key], target)[key] = value;
  }
}

/**
 * A caster with its OpenQuest actor methods: ordinary MP (prepared value and maximum) and temporary MP pools, in
 * spending order. Updates apply to `system`, which also stands in for the stored source.
 */
function actor(uuid = 'Actor.caster', mp = 10, pools = []) {
  return Object.assign(new OQBaseActor(), {
    uuid,
    id: uuid,
    type: 'character',
    system: {
      attributes: { mp: { value: mp, max: Math.max(10, mp), pools: structuredClone(pools) } },
      skillsBySlug: { magic: { name: 'Magic', getRollValues: () => ({ value: 50, mod: 0 }) } },
    },
    get _source() {
      return { system: this.system };
    },
    updates: [],
    async update(changes) {
      this.updates.push(changes);
      await this.beforeUpdate?.(changes);
      apply(this, changes);
      return this;
    },
  });
}

const pool = (id, remaining) => ({ id, label: id.toUpperCase(), remaining });
const mpOf = (caster) => {
  const { value, pools } = caster.system.attributes.mp;
  return { value, pools: pools.map(({ id, remaining }) => `${id}=${remaining}`) };
};

function spell(parent = actor(), system = {}) {
  const item = new OQSpell();
  const id = `spell${++nextItemId}`;
  Object.assign(item, {
    id,
    parent,
    name: 'Heal',
    uuid: `${parent.uuid}.Item.${id}`,
    // No effect templates: casts record no snapshot.
    effects: [],
    system: {
      type: 'personal',
      skillReference: 'magic',
      magnitude: 3,
      remainingMagnitude: 3,
      nonVariant: false,
      noMagicPoints: false,
      ...system,
      get hasSplitDivineCasting() {
        return this.noMagicPoints && !this.nonVariant;
      },
      get expended() {
        return this.noMagicPoints && this.remainingMagnitude === 0;
      },
    },
    updates: [],
    async update(changes) {
      this.updates.push(changes);
      await this.beforeUpdate?.(changes);
      apply(this, changes);
      return this;
    },
    updateSource(changes) {
      apply(this, changes);
    },
  });
  return item;
}

async function openCast(item, skipDialog = false) {
  const pending = item.rollItemTest(skipDialog);
  await tick();
  const dialog = dialogs.at(-1);
  return {
    pending,
    context: dialog.context,
    confirm(magnitude = 3, more = {}) {
      dialog.resolve({ magnitude, difficulty: 'normal', mod: 0, messageMode: 'private', ...more });
    },
    cancel() {
      dialog.resolve('cancel');
    },
  };
}

describe('Spell casting', function () {
  before(async function () {
    savedGlobals = Object.fromEntries(globals.map((key) => [key, globalThis[key]]));
    globalThis.Item = FakeItem;
    globalThis.Actor = FakeActor;
    globalThis.foundry = { applications: fakeApplications };
    ({ OQSpell } = await import('../src/module/document/item/spell.js'));
    ({ OQBaseActor } = await import('../src/module/document/actor/base-actor.js'));
  });

  after(function () {
    for (const key of globals) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  beforeEach(function () {
    nextItemId = 0;
    dialogs = [];
    rolls = [];
    rollSteps = [];
    messages = [];
    warnings = [];
    globalThis.CONFIG = {
      OQ: {
        RollConfig,
        Rules: SrdRules,
        ItemConfig: { spellsTypes: { personal: 'personal', sorcery: 'sorcery', custom: 'custom' } },
        ChatConfig: { MessageFlags: {} },
      },
      ChatMessage: { modes: { public: { label: 'Public' }, private: { label: 'Private' } } },
    };
    globalThis.game = {
      settings: { get: () => 'public' },
      i18n: { localize: (key) => key, format: (key, data) => `${key} ${JSON.stringify(data)}` },
    };
    globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
    globalThis.document = { createElement: () => ({ innerHTML: '' }) };
    globalThis.foundry = {
      utils: { randomID: () => 'dialog' },
      data: { operators: { ForcedDeletion: class {} } },
      applications: {
        handlebars: { renderTemplate: async (_template, context) => JSON.stringify(context) },
        ux: { TextEditor: { implementation: { enrichHTML: async (html) => `enriched ${html}` } } },
        api: {
          DialogV2: {
            wait(config) {
              const dialog = { ...deferred(), context: JSON.parse(config.content.innerHTML) };
              dialogs.push(dialog);
              return dialog.promise;
            },
          },
        },
      },
    };
    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ actor: actor.id }),
      create: async (data, options) => messages.push({ ...data, context: JSON.parse(data.content), options }),
    };
    globalThis.Roll = class {
      constructor(formula) {
        this.formula = formula;
      }
      async evaluate(options) {
        const step = rollSteps.shift() ?? {};
        this.total = step.total ?? 20;
        rolls.push({ roll: this, options });
        await step.wait;
        return this;
      }
    };
  });

  for (const differentSpells of [false, true]) {
    it(`deducts both casts confirmed in turn ${
      differentSpells ? 'of different spells' : 'of the same spell'
    }`, async function () {
      const caster = actor();
      const item = spell(caster);
      const first = await openCast(item);
      const second = await openCast(differentSpells ? spell(caster) : item);
      first.confirm();
      await first.pending;
      second.confirm();
      await second.pending;
      assert.equal(caster.system.attributes.mp.value, 4);
      assert.equal(messages.length, 2);
      assert.equal(warnings.length, 0);
    });
  }

  it('uses MP edited while a dialog is open', async function () {
    const caster = actor();
    const cast = await openCast(spell(caster));
    caster.system.attributes.mp.value = 6;
    cast.confirm();
    await cast.pending;
    assert.equal(caster.system.attributes.mp.value, 3);
    assert.equal(messages[0].options.messageMode, 'private');
  });

  it('cancels an unaffordable dialog selection without lowering its magnitude', async function () {
    const caster = actor();
    const cast = await openCast(spell(caster));
    caster.system.attributes.mp.value = 2;
    cast.confirm();
    await cast.pending;
    assert.equal(caster.system.attributes.mp.value, 2);
    assert.equal(rolls.length, 0);
    assert.equal(messages.length, 0);
    assert.deepEqual(warnings, ['OQ.Warnings.NotEnoughMagicPoints']);
  });

  for (const [mp, left] of [
    [6, 3],
    [2, 0],
  ]) {
    it(`deducts from MP changed to ${mp} during interactive dice fulfillment`, async function () {
      const gate = deferred();
      rollSteps.push({ wait: gate.promise });
      const caster = actor();
      const cast = spell(caster).rollItemTest(true);
      await tick();
      caster.system.attributes.mp.value = mp;
      gate.resolve();
      await cast;
      assert.equal(caster.system.attributes.mp.value, left);
      assert.equal(messages.length, 1);
      assert.equal(warnings.length, 0);
    });
  }

  for (const [total, cost] of [
    [20, 3],
    [70, 1],
    [22, 1],
    [77, 3],
  ]) {
    it(`preserves the casting cost of ${cost} MP for roll ${total}`, async function () {
      rollSteps.push({ total });
      const caster = actor();
      await spell(caster).rollItemTest(true);
      assert.equal(caster.system.attributes.mp.value, 10 - cost);
      assert.equal(messages[0].context.mpSpent, cost);
    });
  }

  it('caps shift-click at available MP', async function () {
    const caster = actor('Actor.caster', 7);
    const item = spell(caster, { magnitude: 5 });
    await item.rollItemTest(true);
    await item.rollItemTest(true);
    assert.deepEqual(
      messages.map((message) => message.context.magnitude),
      [5, 2],
    );
    assert.equal(caster.system.attributes.mp.value, 0);
    assert.equal(dialogs.length, 0);
  });

  describe('cast snapshots', function () {
    function protection(caster, { disabled = false } = {}) {
      const item = spell(caster);
      const template = {
        _id: 'protectionTmpl01',
        name: 'Protection',
        img: 'protection.svg',
        description: '',
        disabled,
        system: {
          role: 'applyToRecipient',
          changes: [{ key: '', target: 'ap', type: 'add', value: 1, perMagnitude: true, phase: 'initial' }],
          templateDuration: { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 0 },
        },
      };
      return Object.assign(item, {
        name: 'Protection',
        type: 'spell',
        _stats: { compendiumSource: 'Compendium.oq.spells.Item.protection000001' },
        effects: [{ ...template, toObject: () => structuredClone(template) }],
      });
    }

    beforeEach(function () {
      CONFIG.OQ.ChatConfig.MessageFlags = { scope: 'oq', key: 'messageType', castSnapshot: 'castSnapshot' };
    });

    it('records Protection 3 on the card of a successful cast, without touching MP again', async function () {
      const caster = actor();
      await protection(caster).rollItemTest(true);

      const snapshot = messages[0].flags.oq.castSnapshot;
      assert.equal(snapshot.magnitude, 3);
      assert.deepEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 3 }]);
      assert.equal(
        snapshot.templates[0].key,
        'Compendium.oq.spells.Item.protection000001.ActiveEffect.protectionTmpl01',
      );
      assert.equal(caster.system.attributes.mp.value, 7);
    });

    it('records nothing for a failed cast or a disabled template', async function () {
      rollSteps.push({ total: 90 });
      await protection(actor()).rollItemTest(true);
      await protection(actor(), { disabled: true }).rollItemTest(true);

      assert.deepEqual(
        messages.map((message) => message.flags.oq.castSnapshot),
        [undefined, undefined],
      );
    });

    const SHIELD = 'Compendium.oq.oq-system-spells.Item.lj0twPzomiKt38zt';

    /** The SRD Shield as the spells pack ships it, cast as Shield 2 with 2 remaining. */
    function shield(caster) {
      const source = yaml.load(readFileSync('src/packs/spells/Shield_lj0twPzomiKt38zt.yml', 'utf8'));
      const item = spell(caster, { ...source.system, magnitude: 2, remainingMagnitude: 2 });
      return Object.assign(item, {
        name: source.name,
        type: source.type,
        _stats: { compendiumSource: SHIELD },
        effects: source.effects.map((template) => ({ ...template, toObject: () => structuredClone(template) })),
      });
    }

    it('records Shield 2 on a Divine card at the chosen magnitude, spending the remaining magnitude once', async function () {
      const item = shield(actor());
      const cast = await openCast(item);
      cast.confirm(2);
      await cast.pending;

      assert.equal(rolls.length, 0);
      assert.equal(item.system.remainingMagnitude, 0);
      const snapshot = messages[0].flags.oq.castSnapshot;
      assert.equal(snapshot.magnitude, 2);
      assert.equal(snapshot.spellType, 'divine');
      assert.equal(snapshot.outcome, 'success');
      assert.deepEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 2 }]);
      assert.deepEqual(snapshot.templates[0].duration, { clock: 'worldTime', unit: 'minutes', amount: 15 });
      assert.equal(snapshot.templates[0].key, `${SHIELD}.ActiveEffect.WzpopcygyhAMFu0Q`);
    });

    it('records the magnitude chosen below the remaining one', async function () {
      const cast = await openCast(shield(actor()));
      cast.confirm(1);
      await cast.pending;
      assert.deepEqual(messages[0].flags.oq.castSnapshot.templates[0].changes, [
        { target: 'ap', type: 'add', value: 1 },
      ]);
    });

    it('records nothing on a Divine card of a spell without templates', async function () {
      await spell(actor(), { type: 'divine', noMagicPoints: true }).rollItemTest(true);
      assert.equal(messages.length, 1);
      assert.equal(messages[0].flags?.oq?.castSnapshot, undefined);
    });
  });

  it('rejects zero MP and unaffordable non-variable shift-click casts', async function () {
    await spell(actor('Actor.empty', 0), { magnitude: 5 }).rollItemTest(true);
    await spell(actor('Actor.fixed', 2), { magnitude: 5, nonVariant: true }).rollItemTest(true);
    assert.equal(rolls.length, 0);
    assert.equal(messages.length, 0);
    assert.deepEqual(warnings, ['OQ.Warnings.NotEnoughMagicPoints', 'OQ.Warnings.NotEnoughMagicPoints']);
  });

  it('deducts split divine casts from the current remainder', async function () {
    const item = spell(actor(), { noMagicPoints: true });
    const first = await openCast(item);
    const second = await openCast(item);
    first.confirm(1);
    await first.pending;
    second.confirm(2);
    await second.pending;
    assert.equal(item.system.remainingMagnitude, 0);
    assert.deepEqual(
      messages.map((message) => message.context.remainingMagnitude),
      [2, 0],
    );
    assert.equal(rolls.length, 0);
  });

  it('rejects a divine selection exceeding the remaining magnitude', async function () {
    const item = spell(actor(), { noMagicPoints: true });
    const first = await openCast(item);
    const second = await openCast(item);
    first.confirm(2);
    await first.pending;
    second.confirm(2);
    await second.pending;
    assert.equal(item.system.remainingMagnitude, 1);
    assert.equal(messages.length, 1);
    assert.match(warnings[0], /InvalidMagnitude/);
  });

  it('honors divine regaining while a dialog is open', async function () {
    const item = spell(actor(), { noMagicPoints: true, magnitude: 5, remainingMagnitude: 2 });
    const cast = await openCast(item);
    await item.regainDivineSpell();
    cast.confirm(2);
    await cast.pending;
    assert.equal(item.system.remainingMagnitude, 3);
    assert.equal(messages[0].context.remainingMagnitude, 3);
  });

  it('only casts a non-variable divine spell once until regained', async function () {
    const item = spell(actor(), { noMagicPoints: true, nonVariant: true });
    const first = await openCast(item);
    const second = await openCast(item);
    first.confirm();
    await first.pending;
    second.confirm();
    await second.pending;
    assert.equal(item.system.remainingMagnitude, 0);
    assert.equal(messages.length, 1);
    assert.deepEqual(warnings, ['OQ.Warnings.SpellExpended']);
    await item.regainDivineSpell();
    await item.rollItemTest(true);
    assert.equal(messages.length, 2);
  });

  it('casts the current divine remainder on shift-click', async function () {
    const item = spell(actor(), { noMagicPoints: true });
    const first = await openCast(item);
    first.confirm(1);
    await first.pending;
    await item.rollItemTest(true);
    assert.deepEqual(
      messages.map((message) => message.context.magnitude),
      [1, 2],
    );
    assert.equal(item.system.remainingMagnitude, 0);
  });

  it('casts while another dialog is open or after it is cancelled', async function () {
    const item = spell();
    const cast = await openCast(item);
    await item.rollItemTest(true);
    cast.cancel();
    await cast.pending;
    await item.rollItemTest(true);
    assert.equal(item.parent.system.attributes.mp.value, 4);
    assert.equal(messages.length, 2);
  });

  for (const failure of ['roll', 'update']) {
    it(`propagates a rejected ${failure} without posting a card`, async function () {
      const gate = deferred();
      const caster = actor();
      if (failure === 'roll') rollSteps.push({ wait: gate.promise });
      else caster.beforeUpdate = () => gate.promise;
      const cast = spell(caster).rollItemTest(true);
      await tick();
      gate.reject(new Error('failed'));
      await assert.rejects(cast, /failed/);
      assert.equal(caster.system.attributes.mp.value, 10);
      assert.equal(messages.length, 0);
    });
  }

  describe('conditional choices and reminders', function () {
    const change = (value, more) => ({
      target: 'skillTest',
      type: 'add',
      value,
      selector: { type: 'skill', value: 'mgc' },
      ...more,
    });
    const effect = (name, changes, description = '') => ({
      id: name,
      name,
      description,
      disabled: false,
      system: { sourceName: 'QA', changes },
    });

    /** A caster whose casting skill, value 50, is the one the effects' changes name. */
    function enchanted(...effects) {
      const caster = actor();
      const effectTest = { id: 'mgc', slug: 'magic', group: 'magic', formula: '50' };
      const effectChanges = activeEffectChanges(effects);
      caster.system.skillsBySlug.magic = {
        name: 'Magic',
        effectTest,
        getRollValues: () => ({ value: 50, mod: 0, ...skillTestContributions(effectTest, effectChanges) }),
      };
      return withEffects(caster, effects);
    }

    const ironmind = effect('Ironmind', [change(20, { conditional: true, condition: 'Against mental magic' })]);
    const unrelated = effect('Strength', [
      change(30, { conditional: true, selector: { type: 'skill', value: 'ath' } }),
    ]);
    const cursed = effect('Cursed', [change(-10)], '<p>Bad luck.</p>');

    it('offers the choices matching the casting skill and the reminders in the cast dialog', async function () {
      const cast = await openCast(spell(enchanted(ironmind, unrelated, cursed)));
      cast.cancel();
      await cast.pending;

      assert.deepEqual(
        cast.context.choices.map(({ name, condition, value }) => ({ name, condition, value })),
        [{ name: 'Ironmind', condition: 'Against mental magic', value: 20 }],
      );
      assert.deepEqual(
        cast.context.reminders.map(({ name, enrichedRulesText }) => ({ name, enrichedRulesText })),
        [{ name: 'Cursed', enrichedRulesText: 'enriched <p>Bad luck.</p>' }],
      );
    });

    for (const [ticked, target, applied, selected] of [
      [{}, 40, 'Cursed', []],
      [{ 'choices.0': true }, 70, 'Ironmind', ['Ironmind']],
    ]) {
      it(`casts against ${target} with ${selected.length} ticked choices, recorded on the card`, async function () {
        const cast = await openCast(spell(enchanted(ironmind, cursed)));
        cast.confirm(2, ticked);
        await cast.pending;

        const card = messages[0].context;
        assert.equal(card.totalValue, target);
        assert.equal(card.magicModifier.applied.name, applied);
        assert.deepEqual(
          card.selectedChoices.map(({ name }) => name),
          selected,
        );
        assert.deepEqual(
          card.reminders.map(({ name, enrichedRulesText }) => ({ name, enrichedRulesText })),
          [{ name: 'Cursed', enrichedRulesText: 'enriched <p>Bad luck.</p>' }],
        );
        assert.equal(card.magnitude, 2);
      });
    }

    it('opens the cast dialog of a quick cast when a choice matches the casting skill', async function () {
      const caster = enchanted(ironmind, cursed);
      const cast = await openCast(spell(caster), true);
      assert.deepEqual(
        cast.context.choices.map(({ name }) => name),
        ['Ironmind'],
      );
      assert.equal(cast.context.maxMagnitude, 3);
      assert.equal(messages.length, 0);
      cast.cancel();
      await cast.pending;
      assert.equal(messages.length, 0);
      assert.equal(caster.system.attributes.mp.value, 10);
    });

    it('casts quickly when no choice matches, with the modifier and reminders on the card', async function () {
      await spell(enchanted(unrelated, cursed)).rollItemTest(true);
      assert.equal(dialogs.length, 0);
      const card = messages[0].context;
      assert.equal(card.totalValue, 40);
      assert.equal(card.magicModifier.applied.name, 'Cursed');
      assert.deepEqual(
        card.reminders.map(({ name }) => name),
        ['Cursed'],
      );
    });

    it('casts a spell without a test quickly whatever choices its casting skill has', async function () {
      await spell(enchanted(ironmind), { noMagicPoints: true }).rollItemTest(true);
      assert.equal(dialogs.length, 0);
      assert.equal(messages.length, 1);
    });

    it('offers and records nothing for a cast without a test, even with a casting skill', async function () {
      const cast = await openCast(spell(enchanted(ironmind, cursed), { noMagicPoints: true }));
      cast.confirm(2);
      await cast.pending;

      for (const context of [cast.context, messages[0].context]) {
        assert.deepEqual(
          [context.choices, context.reminders, context.selectedChoices],
          [undefined, undefined, undefined],
        );
      }
      assert.equal(rolls.length, 0);
    });
  });

  describe('Temporary MP', function () {
    it('casts a spell affordable only with temporary MP, spending the pool', async function () {
      // MP 0/10 + A=3, cast costing 3.
      const caster = actor('Actor.caster', 0, [pool('a', 3)]);
      await spell(caster).rollItemTest(true);
      assert.deepEqual(mpOf(caster), { value: 0, pools: ['a=0'] });
      assert.equal(messages[0].context.mpSpent, 3);
      assert.equal(warnings.length, 0);
    });

    it('spends the oldest pool first, then the next, then ordinary MP', async function () {
      // MP 8/10, A=2 then B=4, cast costing 5.
      const caster = actor('Actor.caster', 8, [pool('a', 2), pool('b', 4)]);
      const cast = await openCast(spell(caster, { magnitude: 5 }));
      cast.confirm(5);
      await cast.pending;
      assert.deepEqual(mpOf(caster), { value: 8, pools: ['a=0', 'b=1'] });
      assert.equal(messages[0].context.mpSpent, 5);

      rollSteps.push({ total: 77 });
      const another = actor('Actor.other', 8, [pool('a', 2)]);
      await spell(another, { magnitude: 5 }).rollItemTest(true);
      assert.deepEqual(mpOf(another), { value: 5, pools: ['a=0'] });
    });

    it('counts temporary MP in the maximum affordable magnitude and shift-click', async function () {
      const caster = actor('Actor.caster', 2, [pool('a', 3)]);
      const item = spell(caster, { magnitude: 8 });
      const cast = await openCast(item);
      assert.equal(dialogs[0].context.maxMagnitude, 5);
      cast.cancel();
      await cast.pending;
      await item.rollItemTest(true);
      assert.equal(messages[0].context.magnitude, 5);
      assert.deepEqual(mpOf(caster), { value: 0, pools: ['a=0'] });
    });

    it('writes nothing when the dialog is cancelled', async function () {
      // MP 8/10 + A=4.
      const caster = actor('Actor.caster', 8, [pool('a', 4)]);
      const cast = await openCast(spell(caster));
      cast.cancel();
      await cast.pending;
      assert.deepEqual(caster.updates, []);
      assert.deepEqual(mpOf(caster), { value: 8, pools: ['a=4'] });
    });

    it('rechecks and pays from pools changed while the dialog is open', async function () {
      const lowered = actor('Actor.lowered', 1, [pool('a', 4)]);
      const refused = await openCast(spell(lowered));
      lowered.system.attributes.mp.pools = [pool('a', 1)];
      refused.confirm(3);
      await refused.pending;
      assert.deepEqual(warnings, ['OQ.Warnings.NotEnoughMagicPoints']);
      assert.equal(rolls.length, 0);
      assert.deepEqual(lowered.updates, []);

      // A spent elsewhere and B granted while the dialog is open: payment takes the current pools.
      const changed = actor('Actor.changed', 1, [pool('a', 2)]);
      const cast = await openCast(spell(changed));
      changed.system.attributes.mp.pools = [pool('a', 0), pool('b', 4)];
      cast.confirm(3);
      await cast.pending;
      assert.deepEqual(mpOf(changed), { value: 1, pools: ['a=0', 'b=1'] });
    });

    it('takes what is left, floored at zero, when pools shrink during dice fulfillment', async function () {
      const gate = deferred();
      rollSteps.push({ wait: gate.promise });
      const caster = actor('Actor.caster', 0, [pool('a', 3)]);
      const cast = spell(caster).rollItemTest(true);
      await tick();
      caster.system.attributes.mp.pools = [pool('a', 1)];
      gate.resolve();
      await cast;
      assert.deepEqual(mpOf(caster), { value: 0, pools: ['a=0'] });
      assert.equal(messages[0].context.mpSpent, 3);
    });
  });

  describe('Default item mark', function () {
    function marked({ onActor = true } = {}) {
      const item = spell();
      if (!onActor) item.parent = null;
      item.flags = { oq: { newActor: ['character'] } };
      item.sourceUpdates = [];
      item.updateSource = (changes) => item.sourceUpdates.push(changes);
      return item;
    }

    it('clears flags.oq.newActor of an item added to an actor', async function () {
      const item = marked();
      await item._preCreate({}, {}, {});
      assert.equal(item.sourceUpdates.length, 1);
      assert.ok(item.sourceUpdates[0].flags.oq.newActor instanceof foundry.data.operators.ForcedDeletion);
    });

    it('keeps the mark of an item created outside an actor', async function () {
      const item = marked({ onActor: false });
      await item._preCreate({}, {}, {});
      assert.deepEqual(item.sourceUpdates, []);
    });

    it('leaves items without the mark alone', async function () {
      const item = spell();
      item.updateSource = () => assert.fail('unexpected source update');
      await item._preCreate({}, {}, {});
    });
  });

  describe('Sorcery', function () {
    function sorcerer(skillValue = 50, mp = 10) {
      const caster = actor('Actor.sorcerer', mp);
      caster.system.skillsBySlug.magic.getRollValues = () => ({ value: skillValue, mod: 0 });
      return caster;
    }

    const sorcery = (parent, system = {}) => spell(parent, { type: 'sorcery', magnitude: 15, ...system });

    it('casts magnitude 15 for 11 MP', async function () {
      const caster = sorcerer(95, 11);
      const cast = await openCast(sorcery(caster));
      assert.equal(dialogs[0].context.maxMagnitude, 15);
      cast.confirm(15);
      await cast.pending;
      assert.equal(caster.system.attributes.mp.value, 0);
      assert.equal(messages[0].context.mpSpent, 11);
      assert.equal(warnings.length, 0);
    });

    it('caps shift-click at the magnitude the MP pay for', async function () {
      const caster = sorcerer(95, 8);
      await sorcery(caster).rollItemTest(true);
      assert.equal(messages[0].context.magnitude, 8);
      assert.equal(caster.system.attributes.mp.value, 0);
    });

    for (const [total, cost] of [
      [77, 11],
      [70, 1],
    ]) {
      it(`charges ${cost} MP at magnitude 15 for roll ${total}`, async function () {
        rollSteps.push({ total });
        const caster = sorcerer(50, 20);
        await sorcery(caster).rollItemTest(true);
        assert.equal(caster.system.attributes.mp.value, 20 - cost);
        assert.equal(messages[0].context.mpSpent, cost);
      });
    }

    it('takes the highest magnitude the casting skill allows when added to an actor', async function () {
      const item = sorcery(sorcerer(55), { magnitude: 1 });
      await item._preCreate({}, {}, {});
      assert.equal(item.system.magnitude, 7);
    });

    for (const [label, makeSpell] of [
      ['without the casting skill', () => sorcery(sorcerer(55), { magnitude: 1, skillReference: '' })],
      ['for a non-variable spell', () => sorcery(sorcerer(55), { magnitude: 1, nonVariant: true })],
      ['for a spell with no magic point cost', () => sorcery(sorcerer(55), { magnitude: 1, noMagicPoints: true })],
      ['for a personal spell', () => spell(sorcerer(55), { magnitude: 1 })],
      [
        'outside an actor',
        () => {
          const item = sorcery(sorcerer(55), { magnitude: 1 });
          item.parent = null;
          return item;
        },
      ],
    ]) {
      it(`keeps the magnitude ${label}`, async function () {
        const item = makeSpell();
        await item._preCreate({}, {}, {});
        assert.equal(item.system.magnitude, 1);
      });
    }
  });
});
