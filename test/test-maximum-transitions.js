import assert from 'node:assert/strict';
import { passive as passiveData, effect as effectData } from './helpers/effects.js';
import { fakeApplications, FakeActiveEffect, FakeActor, FakeItem } from './helpers/foundry.js';

const globals = ['Actor', 'Item', 'CONFIG', 'game', 'foundry'];
const ME = 'me';
let savedGlobals;
let OQBaseActor, OQBaseItem, OQActiveEffect;

/** Documents by ID, as far as the actor reads an embedded collection. */
class Collection {
  #documents = new Map();
  constructor(documents = []) {
    documents.forEach((document) => this.set(document));
  }
  get contents() {
    return [...this.#documents.values()];
  }
  get(id) {
    return this.#documents.get(id);
  }
  set(document) {
    this.#documents.set(document.id, document);
  }
  delete(id) {
    this.#documents.delete(id);
  }
  filter(condition) {
    return this.contents.filter(condition);
  }
  [Symbol.iterator]() {
    return this.#documents.values();
  }
}

const maximum = (target, value) => ({ key: '', target, type: 'add', value, phase: 'initial' });
const hpMax = (value) => maximum('hpMax', value);
const POOLS = [{ id: 'vigour', label: 'Vigour', remaining: 4 }];

/** An actor with HP 6/10 + 4 and MP 8/10 whose own updates are recorded, applied and answered like the server's. */
function createActor({ items = [], hp = 6 } = {}) {
  const actor = new OQBaseActor();
  const characteristics = Object.fromEntries(
    ['str', 'con', 'siz', 'dex', 'int', 'pow', 'cha'].map((key) => [key, { unmodified: 10 }]),
  );
  Object.assign(actor, {
    type: 'character',
    effects: new Collection(),
    updates: [],
    _source: {
      system: {
        attributes: {
          hp: { value: hp, mod: 0, pools: structuredClone(POOLS) },
          mp: { value: 8, mod: 0, pools: [] },
          mr: { base: 15, mod: 0 },
          dm: { mod: '' },
        },
      },
    },
    reset() {
      this.system = { characteristics: structuredClone(characteristics), ...structuredClone(this._source.system) };
      this.prepareBaseData();
    },
    async update(changes) {
      this.updates.push(changes);
      await this.answer;
      for (const [path, value] of Object.entries(changes)) {
        const [, , resource, field] = path.split('.');
        this._source.system.attributes[resource][field] = value;
      }
      this.reset();
      return this;
    },
  });
  actor.items = new Collection(items.map((data) => createItem(actor, data)));
  actor.reset();
  return actor;
}

function createEffect(parent, { _id, name, disabled, system }) {
  const data = structuredClone({ _id, name, disabled, system });
  return Object.assign(new OQActiveEffect(), { ...data, id: _id, _source: data, parent });
}

function createItem(parent, { effects = [], ...source }) {
  const data = structuredClone(source);
  const item = Object.assign(new OQBaseItem(), { ...data, id: data._id, _source: data, parent });
  item.effects = new Collection(effects.map((each) => createEffect(item, each)));
  return item;
}

const ringPassive = (changes = [hpMax(4)], more = {}) => passiveData('life', 'Life', changes, more);
const ring = ({ _id = 'ring', state = 'readied', effects = [ringPassive()] } = {}) => ({
  _id,
  name: 'Ring of life',
  type: 'equipment',
  system: { state },
  effects,
});

/**
 * Applies the response to one database operation in the order of core's `client/data/client-backend.mjs`
 * (`#handleCreateDocuments` and its siblings): the "pre" event of the parent and what holds it, the change, the reset
 * of the parent, the "on" event and the awaited callback of the document class.
 */
async function operate(action, parent, documentClass, changes, userId = ME) {
  const name = documentClass === OQBaseItem ? 'items' : 'effects';
  // Operations on an unlinked token's actor have its ActorDelta as parent, which shares the actor's collections and
  // passes its events on; those of an item's effects have the item, whose events reach the actor holding it.
  const holder = parent.syntheticActor ?? parent;
  const actor = holder.documentName === 'Item' ? holder.parent : holder;
  const collection = holder[name];
  const dispatch = (event) => actor?.[`_${event}DescendantDocuments`](holder, name, [], {}, userId);

  dispatch(`pre${action}`);
  for (const change of changes) {
    if (action === 'Delete') collection.delete(change);
    else if (action === 'Create') {
      collection.set(name === 'items' ? createItem(holder, change) : createEffect(holder, change));
    } else applyUpdate(collection.get(change._id), change);
  }
  if (name === 'effects')
    holder._source.effects?.splice(0, Infinity, ...collection.contents.map((each) => each._source));
  parent.reset();
  dispatch(`on${action}`);
  await documentClass[`_on${action}Operation`]([], { parent }, { id: userId, isSelf: userId === ME });
}

function applyUpdate(document, { state, disabled, amount, effects = [] }) {
  if (state !== undefined) document.system.state = document._source.system.state = state;
  if (disabled !== undefined) document.disabled = document._source.disabled = disabled;
  if (amount !== undefined) document.system.changes = document._source.system.changes = [hpMax(amount)];
  effects.forEach(({ _id, ...change }) => applyUpdate(document.effects.get(_id), change));
}

/**
 * An unlinked token's actor as a page load leaves it. Core builds it from a copy of the delta's data
 * (`BaseActorDelta.applyDelta`), so the items' sources are not the delta's entries, and every later write to the actor
 * copies the delta's entries back over them (`ActorDeltaField#_updateCommit`, `ActorDelta#updateSyntheticActor`).
 */
function createLoadedTokenActor({ items, hp }) {
  const actor = createActor({ items, hp });
  const sources = structuredClone(items);
  const indexOf = (id) => sources.findIndex(({ _id }) => _id === id);
  const delta = {
    items: {
      manages: (id) => indexOf(id) >= 0,
      set: (id, { _source }) => sources.splice(indexOf(id), 1, _source),
    },
  };
  // An item's effects are stored in its source, in the same objects as the effects' own sources.
  for (const item of actor.items) item._source.effects = item.effects.contents.map(({ _source }) => _source);
  const update = actor.update;
  Object.assign(actor, {
    isToken: true,
    token: { delta },
    async update(changes) {
      for (const source of structuredClone(sources)) {
        const item = this.items.get(source._id);
        item.system = Object.assign(item._source.system, source.system);
        item._source.effects.splice(0, Infinity, ...source.effects);
        item.effects = new Collection(source.effects.map((each) => createEffect(item, each)));
      }
      return update.call(this, changes);
    },
  });
  return actor;
}

const updateItems = (parent, changes, user) => operate('Update', parent, OQBaseItem, changes, user);
const createItems = (parent, data, user) => operate('Create', parent, OQBaseItem, data, user);
const deleteItems = (parent, ids, user) => operate('Delete', parent, OQBaseItem, ids, user);
const setState = (parent, state, user) => updateItems(parent, [{ _id: 'ring', state }], user);

const hpOf = (actor) => `${actor.system.attributes.hp.value}/${actor.system.attributes.hp.max}`;
const mpOf = (actor) => `${actor.system.attributes.mp.value}/${actor.system.attributes.mp.max}`;

describe('Item-driven maximum transitions', function () {
  before(async function () {
    savedGlobals = Object.fromEntries(globals.map((key) => [key, globalThis[key]]));
    globalThis.Actor = FakeActor;
    globalThis.Item = FakeItem;
    globalThis.foundry = { applications: fakeApplications, documents: { ActiveEffect: FakeActiveEffect } };
    ({ OQBaseActor } = await import('../src/module/document/actor/base-actor.js'));
    ({ OQBaseItem } = await import('../src/module/document/item/base-item.js'));
    ({ OQActiveEffect } = await import('../src/module/document/active-effect.js'));
  });

  after(function () {
    for (const key of globals) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  beforeEach(function () {
    globalThis.game = { user: { id: ME } };
    globalThis.CONFIG = { OQ: { ActorConfig: { characteristicsParams: { damageModifierFunction: () => '' } } } };
  });

  /** What core works on for each kind of actor: the parent of operations on its items and effects. */
  const kinds = {
    'a linked actor': (actor) => actor,
    "an unlinked token's actor": (actor) => ({
      documentName: 'ActorDelta',
      syntheticActor: actor,
      reset: () => actor.reset(),
    }),
  };

  for (const [kind, parentOf] of Object.entries(kinds)) {
    describe(`on ${kind}`, function () {
      it('moves current HP with the item state, without gaining any by repeating it', async function () {
        const actor = createActor({ items: [ring({ state: 'stored' })] });
        const parent = parentOf(actor);
        const seen = [];
        for (const state of ['readied', 'stored', 'readied', 'carried', 'stored', 'readied']) {
          await setState(parent, state);
          seen.push(hpOf(actor));
        }
        assert.deepEqual(seen, ['10/14', '6/10', '10/14', '6/10', '6/10', '10/14']);
        assert.equal(actor.updates.length, 5, 'carried to stored moves nothing');
        assert.deepEqual(actor._source.system.attributes.hp.pools, POOLS);
      });

      it('moves it with the creation and deletion of the item', async function () {
        const actor = createActor();
        await createItems(parentOf(actor), [ring()]);
        assert.equal(hpOf(actor), '10/14');
        await deleteItems(parentOf(actor), ['ring']);
        assert.equal(hpOf(actor), '6/10');
        assert.deepEqual(actor.updates, [{ 'system.attributes.hp.value': 10 }, { 'system.attributes.hp.value': 6 }]);
      });

      it("moves it with operations on the item's passives: switch, edit, delete and create", async function () {
        const actor = createActor();
        await createItems(parentOf(actor), [ring()]);
        const item = actor.items.get('ring');
        const seen = [];
        for (const change of [{ disabled: true }, { disabled: false }, { amount: 6 }]) {
          await operate('Update', item, OQActiveEffect, [{ _id: 'life', ...change }]);
          seen.push(hpOf(actor));
        }
        await operate('Delete', item, OQActiveEffect, ['life']);
        seen.push(hpOf(actor));
        await operate('Create', item, OQActiveEffect, [ringPassive()]);
        seen.push(hpOf(actor));
        assert.deepEqual(seen, ['6/10', '10/14', '12/16', '6/10', '10/14']);
        assert.equal(actor.updates.length, 6);
      });
    });
  }

  describe("on an unlinked token's actor after a reload", function () {
    const passives = (actor) => actor.items.get('ring').effects.contents;

    it("keeps an operation on an item's passives through the update that moves the points", async function () {
      const actor = createLoadedTokenActor({ items: [ring()], hp: 10 });
      const item = actor.items.get('ring');
      await operate('Update', item, OQActiveEffect, [{ _id: 'life', disabled: true }]);
      assert.equal(passives(actor)[0].disabled, true);
      assert.equal(hpOf(actor), '6/10');
    });

    for (const [action, change, expected] of [
      ['Create', ringPassive([maximum('ap', 2)], { _id: 'second' }), ['life', 'second']],
      ['Delete', 'life', []],
    ]) {
      it(`keeps the ${action.toLowerCase()} of a passive made by another client`, async function () {
        const actor = createLoadedTokenActor({ items: [ring()], hp: 10 });
        await operate(action, actor.items.get('ring'), OQActiveEffect, [change], 'other');
        await actor.update({});
        assert.deepEqual(
          passives(actor).map(({ id }) => id),
          expected,
        );
      });
    }

    it('leaves an item inherited from the base actor to core, which adds it to the delta', async function () {
      const actor = createLoadedTokenActor({ items: [ring()], hp: 10 });
      const added = [];
      actor.token.delta.items = { manages: () => false, set: (id) => added.push(id) };
      await operate('Update', actor.items.get('ring'), OQActiveEffect, [{ _id: 'life', disabled: true }], 'other');
      assert.deepEqual(added, []);
    });
  });

  it("still moves points with the actor's own effects", async function () {
    const actor = createActor();
    await operate('Create', actor, OQActiveEffect, [effectData('enhance', 'Enhance', [hpMax(4)])]);
    assert.equal(hpOf(actor), '10/14');
    await operate('Delete', actor, OQActiveEffect, ['enhance']);
    assert.equal(hpOf(actor), '6/10');
  });

  it('makes one update for an operation on several items', async function () {
    const actor = createActor();
    const magic = ring({ _id: 'magic', effects: [ringPassive([hpMax(2), maximum('mpMax', 3)])] });
    await createItems(actor, [ring(), magic]);
    assert.deepEqual(actor.updates, [{ 'system.attributes.hp.value': 12, 'system.attributes.mp.value': 11 }]);
    assert.equal(mpOf(actor), '11/13');
    await deleteItems(actor, ['ring', 'magic']);
    assert.equal(actor.updates.length, 2);
    assert.equal(`${hpOf(actor)} ${mpOf(actor)}`, '6/10 8/10');
  });

  it('makes one update for an item update that also changes its passive', async function () {
    const actor = createActor({ items: [ring({ state: 'stored' })] });
    await updateItems(actor, [{ _id: 'ring', state: 'readied', effects: [{ _id: 'life', amount: 6 }] }]);
    assert.equal(hpOf(actor), '12/16');
    assert.equal(actor.updates.length, 1);
  });

  it('makes no update when the maximum stays the same', async function () {
    const states = { eligibleStates: ['readied', 'carried'] };
    const items = [
      ring({ effects: [ringPassive([hpMax(4)], states)] }),
      ring({ _id: 'spare', state: 'stored' }),
      ring({ _id: 'offset', state: 'stored', effects: [ringPassive([hpMax(-4)])] }),
    ];
    const actor = createActor({ items });
    await setState(actor, 'carried');
    await updateItems(actor, [
      { _id: 'spare', state: 'readied' },
      { _id: 'offset', state: 'readied' },
    ]);
    assert.deepEqual(actor.updates, []);
  });

  it('applies each floor at its own transition', async function () {
    const actor = createActor({ items: [ring({ state: 'stored', effects: [ringPassive([hpMax(-8)])] })] });
    await setState(actor, 'readied');
    assert.equal(hpOf(actor), '0/2');
    await setState(actor, 'stored');
    assert.equal(hpOf(actor), '8/10');
  });

  it('leaves the points to the client that made the change', async function () {
    const actor = createActor({ items: [ring()] });
    await setState(actor, 'stored', 'other');
    await setState(actor, 'readied', 'other');
    await operate('Update', actor.items.get('ring'), OQActiveEffect, [{ _id: 'life', disabled: true }], 'other');
    await deleteItems(actor, ['ring'], 'other');
    assert.deepEqual(actor.updates, []);
  });

  it('never moves points in preparation: an actor made with a working passive, then reloaded', function () {
    const actor = createActor({ items: [ring()] });
    actor.reset();
    assert.equal(hpOf(actor), '6/14');
    assert.deepEqual(actor.updates, []);
  });

  it('adds up operations that overlap the update of the one before', async function () {
    const actor = createActor({ items: [ring({ state: 'stored' })] });
    let answer;
    actor.answer = new Promise((resolve) => (answer = resolve));
    const first = setState(actor, 'readied');
    // The server's responses arrive one task at a time.
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(actor.updates.length, 1);
    const second = createItems(actor, [ring({ _id: 'second' })]);
    answer();
    await Promise.all([first, second]);
    assert.equal(hpOf(actor), '14/18');
  });

  it('gives a copy of an item to its new owner and takes the original from the old one', async function () {
    const from = createActor({ items: [ring()], hp: 10 });
    const to = createActor({ hp: 3 });
    await createItems(to, [ring()]);
    await deleteItems(from, ['ring']);
    assert.equal(`${hpOf(from)} ${hpOf(to)}`, '6/10 7/14');
  });

  it('ignores items without an actor', async function () {
    const item = createItem(undefined, ring());
    await operate('Update', item, OQActiveEffect, [{ _id: 'life', disabled: true }]);
    assert.equal(item.effects.get('life').disabled, true);
  });
});
