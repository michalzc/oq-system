// The `start-dev test` suite tools/foundry/apply-effect.mjs and its actors (tools/foundry/fixture-actors.mjs) against a
// Foundry-shaped mock: forced failures, cleanup failure ids, recording before creation, record ownership, recovery
// after a reload with tools/qa-fixtures-remove.js and session changes mid-suite.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appliedEffectId } from '../src/module/utils/applied-effects.js';
import applyEffect from '../tools/foundry/apply-effect.mjs';
import { fixtureActors } from '../tools/foundry/fixture-actors.mjs';

const GLOBALS = ['Actor', 'Hooks', 'document', 'foundry', 'game', 'innerHeight', 'localStorage'];
const FIXTURES_KEY = 'oq-qa-fixtures:oq-dev:oq';
const PROTECTION_TEMPLATE = {
  _id: 'JQMDBtdJBZBhSZFV',
  name: 'Protection',
  img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
  description:
    '<p>For every point of the magnitude of this spell, the armour of the target gains one additional armour point.</p>',
  system: {
    role: 'applyToRecipient',
    sourceName: '',
    changes: [{ key: '', target: 'ap', type: 'add', value: 1, perMagnitude: true, phase: 'initial' }],
    templateDuration: { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 0 },
  },
};
const PROTECTION_SPELL = 'Compendium.oq.oq-system-spells.Item.g6dVEuxsN0egrt3O';
const FEAR_SPELL = 'Compendium.oq.oq-system-spells.Item.gzeRlysv5hgRjKET';

function fearTemplate(_id, name, changes = []) {
  return {
    _id,
    _key: `!items.effects!gzeRlysv5hgRjKET.${_id}`,
    name,
    img: 'systems/oq/assets/icons/themed/divided-spiral.svg',
    description: `<p>${name} reminder.</p>`,
    system: {
      role: 'applyToRecipient',
      sourceName: '',
      changes,
      templateDuration: { clock: 'none', unit: 'minutes', base: 0, perMagnitude: 0 },
    },
  };
}

const FEAR_TEMPLATES = [
  fearTemplate('xpBeaVuESdKPF3MS', 'Fear: Shaken', [
    { key: '', target: 'skillTest', type: 'add', value: -20, selector: { type: 'all', value: '' }, phase: 'initial' },
  ]),
  fearTemplate('rVuMCXpNpnJkALet', 'Fear: Fleeing'),
  fearTemplate('N3eN2BWV9YdMLvbs', 'Fear: Coma'),
  fearTemplate('BEoCzNZxyYDndOih', 'Fear: Critical immunity'),
];
let savedGlobals;
let removeScriptFactory;

async function loadRemoveScript() {
  if (removeScriptFactory) return removeScriptFactory;
  const source = await readFile(new URL('../tools/qa-fixtures-remove.js', import.meta.url), 'utf8');
  const expression = source.trim().replace(/;$/, '');
  removeScriptFactory = new Function(
    'game',
    'canvas',
    'foundry',
    'Actor',
    'Combat',
    'localStorage',
    `return (\n${expression}\n);`,
  );
  return removeScriptFactory;
}

function parseSelector(selector) {
  const match = selector.match(/^([a-z][\w-]*)?((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/i);
  assert.ok(match, `unsupported test selector ${selector}`);
  const classes = match[2] ? match[2].split('.').slice(1) : [];
  const attributes = [];
  for (const entry of match[3].matchAll(/\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]/g)) {
    attributes.push({ name: entry[1], value: entry[2] ?? entry[3] ?? entry[4] });
  }
  return { tag: match[1]?.toUpperCase(), classes, attributes };
}

function matchesSelector(element, { tag, classes, attributes }) {
  if (tag && element.tagName !== tag) return false;
  const elementClasses = element.className.split(/\s+/).filter(Boolean);
  if (classes.some((name) => !elementClasses.includes(name))) return false;
  return attributes.every(({ name, value }) => {
    const actual = element.getAttribute(name);
    return value === undefined ? actual !== null : actual === value;
  });
}

class FakeElement {
  constructor(tag, ownerDocument) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.parent = null;
    this.children = [];
    this.attributes = new Map();
    this.listeners = new Map();
    this._innerHTML = '';
    this.style = {};
    this.dataset = {};
    this.clientHeight = 100;
    this.scrollHeight = 200;
    this.disabled = false;
    this.checked = false;
    this.form = null;
  }

  getBoundingClientRect() {
    return { top: 0, bottom: 100, height: 100 };
  }

  get id() {
    return this.attributes.get('id') ?? '';
  }

  set id(value) {
    this.setAttribute('id', value);
  }

  get className() {
    return this.attributes.get('class') ?? '';
  }

  set className(value) {
    this.setAttribute('class', value);
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(value) {
    this._innerHTML = String(value);
    this.children = [];
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  append(...nodes) {
    for (const node of nodes) this.appendChild(node);
  }

  appendChild(node) {
    if (node.parent) node.remove();
    node.parent = this;
    this.children.push(node);
    return node;
  }

  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }

  get isConnected() {
    let node = this;
    while (node.parent) node = node.parent;
    return node === this.ownerDocument.body;
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  dispatchEvent(event) {
    event.target ??= this;
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener.call(this, event);
  }

  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', target: this, preventDefault() {} });
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector) {
    const parsed = parseSelector(selector);
    const found = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (matchesSelector(child, parsed)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
  }

  createElement(tag) {
    return new FakeElement(tag, this);
  }

  getElementById(id) {
    const visit = (node) => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(this.body);
  }
}

function makeWorld({ storage = new Map(), actors = new Map() } = {}) {
  const document = new FakeDocument();
  const instances = new Map();
  const state = {
    document,
    instances,
    actors,
    storage,
    createdActors: [],
    cards: [],
    dialogs: [],
    failures: {},
    counters: {},
    currentActor: null,
  };
  const nextId = (prefix) => `${prefix}${(state.counters[prefix] = (state.counters[prefix] ?? 0) + 1)}`;
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => {
      if (state.failures.storageWrite) throw new Error('localStorage write failed');
      storage.set(key, String(value));
    },
    removeItem: (key) => storage.delete(key),
  };
  state.localStorage = localStorage;

  class ApplyEffectDialog {
    constructor(id, form, message) {
      this.id = id;
      this.form = form;
      this.message = message;
    }

    setPosition() {}

    async close() {
      this.form.remove();
      instances.delete(this.id);
    }
  }

  function openDialog(message, snapshot) {
    const id = `ApplyEffectDialog-${message.id}`;
    const form = document.createElement('form');
    form.id = id;
    const alternatives = snapshot.templates.length > 1;
    const input = document.createElement('input');
    input.setAttribute('type', 'radio');
    input.setAttribute('name', 'recipient');
    input.setAttribute('value', snapshot.speaker.actorUuid);
    const submit = document.createElement('button');
    submit.setAttribute('type', 'submit');
    submit.form = form;
    submit.disabled = true;
    const templateInputs = alternatives
      ? snapshot.templates.map((template, index) => {
          const checkbox = document.createElement('input');
          checkbox.setAttribute('type', 'checkbox');
          checkbox.setAttribute('name', `template.${index}`);
          checkbox.addEventListener('click', () => {
            checkbox.checked = !checkbox.checked;
            updateSubmit();
          });
          return checkbox;
        })
      : [];
    function updateSubmit() {
      submit.disabled = alternatives
        ? !input.checked || !templateInputs.some((checkbox) => checkbox.checked)
        : !input.checked;
    }
    input.addEventListener('click', () => {
      input.checked = true;
      updateSubmit();
    });
    submit.addEventListener('click', () => {
      if (submit.disabled) return;
      submit.disabled = true;
      if (state.failures.submit) throw new Error('forced apply failure');
      assert.equal(input.checked, true, 'recipient was not selected');
      const chosen = snapshot.templates
        .map((template, index) => ({ template, index }))
        .filter(({ index }) => !alternatives || templateInputs[index].checked);
      for (const { template } of chosen) {
        for (const change of template.changes) {
          if (change.target === 'ap' && change.type === 'add') {
            state.currentActor.system.attributes.ap.value += change.value;
          }
        }
      }
      const applicationId = `application-${message.id}`;
      for (const { template } of chosen) {
        const effectId = alternatives
          ? appliedEffectId(applicationId, state.currentActor.uuid, template.key)
          : `effect-${message.id}`;
        state.currentActor.effects.push({
          id: effectId,
          _id: effectId,
          name: template.name,
          system: {
            applied: {
              templateKey: template.key,
              magnitude: snapshot.magnitude,
              messageId: message.id,
              ...(alternatives ? { applicationId } : {}),
            },
          },
        });
        state.currentActor.system.applicationReceipts[effectId] = {
          applicationId,
          messageId: message.id,
          templateKey: template.key,
          sourceName: snapshot.sourceName,
          confirmedTime: 0,
        };
      }
      instances.delete(id);
      form.remove();
    });
    const part = document.createElement('div');
    part.setAttribute('data-application-part', 'form');
    part.append(input, ...templateInputs);
    form.append(part, submit);
    instances.set(id, new ApplyEffectDialog(id, form, message));
    document.body.append(form);
    state.dialogs.push({ id, form, snapshot });
  }

  function addApplyEffectButton(message, html) {
    const snapshot = message.getFlag('oq', 'castSnapshot');
    state.cards.push({ message, snapshot });
    state.onCard?.();
    const button = document.createElement('button');
    button.className = 'apply-effect';
    button.addEventListener('click', () => openDialog(message, snapshot));
    html.append(button);
  }

  async function createActor(data, options = {}) {
    const id = options.keepId && data._id ? data._id : nextId('actor');
    const actor = {
      id,
      uuid: `Actor.${id}`,
      name: data.name,
      type: data.type,
      system: { attributes: { ap: { value: 0 } }, applicationReceipts: {} },
      effects: [],
      items: [],
      toObjectCalls: 0,
      toObject() {
        actor.toObjectCalls++;
        return {
          _id: id,
          system: structuredClone(actor.system),
          effects: actor.effects.map((effect) => ({ ...structuredClone(effect), _id: effect.id })),
        };
      },
      async createEmbeddedDocuments(type, documents) {
        const created = documents.map((item) => ({ id: nextId('item'), ...item }));
        actor.items.push(...created);
        const worn = created.filter((item) => item.type === 'armour' && item.system?.state === 'worn');
        actor.system.attributes.ap.value = Math.max(
          actor.system.attributes.ap.value,
          ...worn.map((item) => item.system.ap),
        );
        return created;
      },
      async delete() {
        if (state.failures.deleteActor) throw new Error('actor delete failed');
        if (state.failures.refuseDelete) return undefined;
        if (state.failures.keepActor) return actor;
        actors.delete(id);
        return actor;
      },
    };
    actors.set(id, actor);
    state.currentActor = actor;
    state.createdActors.push(actor);
    state.onActorCreate?.();
    return actor;
  }

  const pack = {
    index: new Map([
      ['g6dVEuxsN0egrt3O', { _id: 'g6dVEuxsN0egrt3O', name: 'Protection', type: 'spell' }],
      ['gzeRlysv5hgRjKET', { _id: 'gzeRlysv5hgRjKET', name: 'Fear', type: 'spell' }],
    ]),
    async getDocument(id) {
      const templates =
        id === 'g6dVEuxsN0egrt3O' ? [PROTECTION_TEMPLATE] : id === 'gzeRlysv5hgRjKET' ? FEAR_TEMPLATES : null;
      if (!templates) return null;
      const fear = id === 'gzeRlysv5hgRjKET';
      return {
        name: fear ? 'Fear' : 'Protection',
        uuid: fear ? FEAR_SPELL : PROTECTION_SPELL,
        type: 'spell',
        system: { type: fear ? 'divine' : 'personal' },
        effects: templates.map((template) => ({
          system: { role: 'applyToRecipient' },
          toObject: () => structuredClone(template),
        })),
      };
    },
  };

  state.game = {
    ready: true,
    release: { generation: 14 },
    world: { id: 'oq-dev' },
    system: { id: 'oq' },
    user: { isGM: true },
    actors,
    scenes: new Map(),
    combats: new Map(),
    combat: null,
    packs: new Map([['oq.oq-system-spells', pack]]),
  };
  state.foundry = {
    applications: { instances },
    utils: { randomID: () => nextId('random') },
  };
  state.hooks = { events: { renderChatMessageHTML: [{ fn: addApplyEffectButton }] } };
  state.Actor = { create: createActor };
  state.canvas = { scene: null };
  return state;
}

function installWorld(world) {
  globalThis.game = world.game;
  globalThis.foundry = world.foundry;
  globalThis.Hooks = world.hooks;
  globalThis.document = world.document;
  globalThis.Actor = world.Actor;
  globalThis.localStorage = world.localStorage;
  globalThis.innerHeight = 100;
}

function makeContext() {
  const context = {
    checks: [],
    defers: [],
    notes: {},
    sections: [],
    check(name, ok, detail) {
      context.checks.push({ name, ok: Boolean(ok), ...(detail !== undefined && !ok ? { detail } : {}) });
      return Boolean(ok);
    },
    async section(name, run) {
      context.sections.push(name);
      return await run();
    },
    defer(task) {
      context.defers.push(task);
    },
    async until(condition, timeout = 5000, description = String(condition)) {
      const end = Date.now() + timeout;
      for (;;) {
        const value = await condition();
        if (value) return value;
        if (Date.now() >= end) throw new Error(`Timed out after ${timeout} ms waiting for ${description}`);
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    },
    note(key, value) {
      context.notes[key] = value;
    },
  };
  return context;
}

async function runSuite(world) {
  installWorld(world);
  const context = makeContext();
  let error = null;
  try {
    await applyEffect(context);
  } catch (caught) {
    error = caught;
  }
  const cleanupErrors = [];
  for (const task of context.defers.reverse()) {
    try {
      await task();
    } catch (caught) {
      cleanupErrors.push(caught);
    }
  }
  return { context, error, cleanupErrors };
}

describe('tools/foundry/apply-effect.mjs', function () {
  before(function () {
    savedGlobals = Object.fromEntries(GLOBALS.map((key) => [key, globalThis[key]]));
  });

  after(function () {
    for (const key of GLOBALS) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  it('Should apply Protection and a Fear alternative to a disposable actor and remove it', async function () {
    const world = makeWorld();
    const { context, error, cleanupErrors } = await runSuite(world);

    assert.equal(error, null);
    assert.deepEqual(cleanupErrors, []);
    assert.deepEqual(context.sections, ['fixtures', 'apply effect', 'alternative templates']);
    assert.ok(context.checks.length >= 10);
    assert.ok(
      context.checks.every((entry) => entry.ok),
      JSON.stringify(context.checks),
    );
    assert.ok(context.checks.some((entry) => entry.name === 'Protection raises AP from 2 to 4'));
    assert.ok(context.checks.some((entry) => entry.name === 'Confirm stays disabled until an alternative is selected'));
    assert.ok(context.checks.some((entry) => entry.name === 'Only the chosen Fear alternative is applied'));

    assert.equal(world.instances.size, 0);
    assert.equal(world.document.body.children.length, 0);
    assert.equal(world.actors.size, 0);
    assert.equal(world.storage.has(FIXTURES_KEY), false);
    const { actorId, messageId, appliedEffectId } = context.notes.fixture;
    assert.equal(actorId, world.createdActors[0].id);
    assert.match(actorId, /^random\d+$/);
    assert.match(messageId, /^random\d+$/);
    assert.notEqual(messageId, actorId);
    assert.equal(appliedEffectId, `effect-${messageId}`);
    assert.deepEqual(context.notes.fixture, {
      actorId,
      messageId,
      appliedEffectId,
      apBefore: 2,
      apAfter: 4,
    });
    const alternative = context.notes.alternative;
    assert.match(alternative.messageId, /^random\d+$/);
    assert.match(alternative.appliedEffectId, /^[A-Za-z0-9]{16}$/);
    assert.notEqual(alternative.appliedEffectId, appliedEffectId);
    assert.equal(alternative.templateKey, `${FEAR_SPELL}.ActiveEffect.xpBeaVuESdKPF3MS`);

    assert.ok(world.createdActors[0].toObjectCalls >= 2);
    assert.equal(world.cards.length, 2);
    const snapshot = world.cards[0].snapshot;
    assert.equal(snapshot.sourceName, 'Protection');
    assert.equal(snapshot.sourceUuid, PROTECTION_SPELL);
    assert.equal(snapshot.magnitude, 2);
    assert.deepEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 2 }]);
    assert.deepEqual(snapshot.templates[0].duration, { clock: 'worldTime', unit: 'minutes', amount: 10 });
    assert.equal(snapshot.templates[0].key, `${PROTECTION_SPELL}.ActiveEffect.${PROTECTION_TEMPLATE._id}`);
    assert.equal(world.cards[1].snapshot.sourceName, 'Fear');
    assert.equal(world.cards[1].snapshot.templates.length, FEAR_TEMPLATES.length);
    assert.equal(world.dialogs.length, 2);
    assert.equal(world.dialogs[0].snapshot.speaker.actorUuid, `Actor.${actorId}`);
    assert.equal(world.dialogs[1].snapshot.speaker.actorUuid, `Actor.${actorId}`);
  });

  it('Should refuse a session outside oq-dev before creating a fixture', async function () {
    const unsafe = [
      ['not ready', (world) => (world.game.ready = false)],
      ['wrong generation', (world) => (world.game.release.generation = 13)],
      ['wrong world', (world) => (world.game.world.id = 'other-world')],
      ['wrong system', (world) => (world.game.system.id = 'other-system')],
      ['not a GM', (world) => (world.game.user.isGM = false)],
    ];
    for (const [label, breakSession] of unsafe) {
      const world = makeWorld();
      breakSession(world);
      const { context, error, cleanupErrors } = await runSuite(world);
      assert.match(error?.message ?? '', /Requires a ready Foundry 14 GM in oq-dev using the oq system/, label);
      assert.deepEqual(cleanupErrors, [], label);
      assert.equal(world.createdActors.length, 0, label);
      assert.equal(context.checks.length, 0, label);
      assert.equal(world.storage.size, 0, label);
    }
  });

  it('Should refuse to overwrite an existing QA fixture record', async function () {
    const world = makeWorld();
    const existing = JSON.stringify({
      version: 1,
      world: 'oq-dev',
      system: 'oq',
      previousScene: null,
      previousCombat: null,
      actors: ['existingActor'],
      tokens: {},
    });
    world.storage.set(FIXTURES_KEY, existing);
    world.actors.set('existingActor', {});
    const { error, cleanupErrors } = await runSuite(world);

    assert.match(error?.message ?? '', /Fixtures exist already.*tools\/qa-fixtures-remove\.js/);
    assert.deepEqual(cleanupErrors, []);
    assert.equal(world.createdActors.length, 0);
    assert.equal(world.storage.get(FIXTURES_KEY), existing);
  });

  it('Should close the dialog and remove the actor when applying fails', async function () {
    const world = makeWorld();
    world.failures.submit = true;
    const { context, error, cleanupErrors } = await runSuite(world);

    assert.match(error?.message ?? '', /forced apply failure/);
    assert.deepEqual(cleanupErrors, []);
    assert.equal(world.instances.size, 0);
    assert.equal(world.document.body.children.length, 0);
    assert.equal(world.actors.size, 0);
    assert.equal(world.storage.has(FIXTURES_KEY), false);
    assert.equal(context.notes.fixture.actorId, world.createdActors[0].id);
    assert.ok(
      context.checks.every((entry) => entry.ok),
      JSON.stringify(context.checks),
    );
    assert.deepEqual(context.sections, ['fixtures', 'apply effect']);
  });

  it('Should retain a clear recoverable actor id when cleanup fails', async function () {
    const cases = [
      ['actor delete throws', { deleteActor: true }, /actor delete failed/],
      ['actor delete is refused', { refuseDelete: true }, /Foundry refused to delete it/],
      ['actor delete leaves the actor', { keepActor: true }, /still present after delete/],
    ];
    for (const [label, failures, reason] of cases) {
      const world = makeWorld();
      Object.assign(world.failures, failures);
      const { error, cleanupErrors } = await runSuite(world);
      const actorId = world.createdActors[0].id;

      assert.equal(error, null, label);
      assert.equal(cleanupErrors.length, 1, label);
      assert.match(cleanupErrors[0].message, new RegExp(`Could not remove QA fixture actor ${actorId}`), label);
      assert.match(cleanupErrors[0].message, reason, label);
      assert.match(cleanupErrors[0].message, new RegExp(`localStorage\\['${FIXTURES_KEY}'\\]`), label);
      assert.match(cleanupErrors[0].message, /tools\/qa-fixtures-remove\.js/, label);
      assert.equal(world.actors.has(actorId), true, label);
      assert.deepEqual(JSON.parse(world.storage.get(FIXTURES_KEY)).actors, [actorId], label);
      assert.equal(world.instances.size, 0, label);
      assert.equal(world.document.body.children.length, 0, label);
    }
  });

  it('Should keep the recoverable actor when the session becomes unsafe mid-suite', async function () {
    const world = makeWorld();
    world.onCard = () => {
      world.game.user.isGM = false;
    };
    const { error, cleanupErrors } = await runSuite(world);
    const actorId = world.createdActors[0].id;

    assert.match(error?.message ?? '', /Requires a ready Foundry 14 GM in oq-dev using the oq system/);
    assert.equal(cleanupErrors.length, 1);
    assert.match(cleanupErrors[0].message, new RegExp(`Could not remove QA fixture actor ${actorId}`));
    assert.match(cleanupErrors[0].message, /Requires a ready Foundry 14 GM/);
    assert.equal(world.actors.has(actorId), true);
    assert.deepEqual(JSON.parse(world.storage.get(FIXTURES_KEY)).actors, [actorId]);
    assert.equal(world.instances.size, 0);
    assert.equal(world.document.body.children.length, 0);
  });

  it('Should keep a clear error when the actor collection is replaced or unavailable', async function () {
    const replaced = makeWorld();
    replaced.onCard = () => {
      replaced.game.actors = new Map();
    };
    const replacedRun = await runSuite(replaced);
    const replacedId = replaced.createdActors[0].id;
    assert.equal(replacedRun.error, null);
    assert.deepEqual(replacedRun.cleanupErrors, []);
    assert.equal(replaced.actors.has(replacedId), false);
    assert.equal(replaced.storage.has(FIXTURES_KEY), false);

    const unavailable = makeWorld();
    unavailable.onCard = () => {
      unavailable.game.actors = {};
    };
    const unavailableRun = await runSuite(unavailable);
    const unavailableId = unavailable.createdActors[0].id;
    assert.equal(unavailableRun.error, null);
    assert.equal(unavailableRun.cleanupErrors.length, 1);
    assert.match(unavailableRun.cleanupErrors[0].message, new RegExp(`actor ${unavailableId}`));
    assert.match(unavailableRun.cleanupErrors[0].message, /actor collection is unavailable/);
    assert.equal(unavailable.actors.has(unavailableId), true);
    assert.deepEqual(JSON.parse(unavailable.storage.get(FIXTURES_KEY)).actors, [unavailableId]);

    const refused = makeWorld();
    refused.onCard = () => {
      refused.game.actors = new Map();
      refused.failures.refuseDelete = true;
    };
    const refusedRun = await runSuite(refused);
    const refusedId = refused.createdActors[0].id;
    assert.equal(refusedRun.error, null);
    assert.equal(refusedRun.cleanupErrors.length, 1);
    assert.match(refusedRun.cleanupErrors[0].message, new RegExp(`actor ${refusedId}`));
    assert.match(refusedRun.cleanupErrors[0].message, /Foundry refused to delete it/);
    assert.equal(refused.actors.has(refusedId), true);
    assert.deepEqual(JSON.parse(refused.storage.get(FIXTURES_KEY)).actors, [refusedId]);
  });

  it('Should persist the fixture record before actor creation and not claim missing records', async function () {
    const sessionChanged = makeWorld();
    sessionChanged.onActorCreate = () => {
      sessionChanged.game.user.isGM = false;
    };
    const sessionRun = await runSuite(sessionChanged);
    const sessionId = sessionChanged.createdActors[0].id;
    assert.match(sessionRun.error?.message ?? '', /Requires a ready Foundry 14 GM/);
    assert.equal(sessionRun.cleanupErrors.length, 1);
    assert.match(
      sessionRun.cleanupErrors[0].message,
      new RegExp(`fixture record is kept in localStorage\\['${FIXTURES_KEY}'\\]`),
    );
    assert.match(sessionRun.cleanupErrors[0].message, /tools\/qa-fixtures-remove\.js/);
    assert.deepEqual(JSON.parse(sessionChanged.storage.get(FIXTURES_KEY)).actors, [sessionId]);
    assert.equal(sessionChanged.actors.has(sessionId), true);

    const unwritable = makeWorld();
    unwritable.failures.storageWrite = true;
    const storageRun = await runSuite(unwritable);
    assert.match(storageRun.error?.message ?? '', /localStorage write failed/);
    assert.deepEqual(storageRun.cleanupErrors, []);
    assert.equal(unwritable.storage.size, 0);
    assert.equal(unwritable.actors.size, 0);
    assert.equal(unwritable.createdActors.length, 0);

    const removedRecord = makeWorld();
    removedRecord.onCard = () => {
      removedRecord.storage.delete(FIXTURES_KEY);
      removedRecord.failures.refuseDelete = true;
    };
    const removedRun = await runSuite(removedRecord);
    const removedId = removedRecord.createdActors[0].id;
    assert.equal(removedRun.cleanupErrors.length, 1);
    assert.match(
      removedRun.cleanupErrors[0].message,
      new RegExp(`No fixture record was saved; delete actor ${removedId} in oq-dev manually`),
    );
    assert.doesNotMatch(removedRun.cleanupErrors[0].message, /fixture record is kept/);
    assert.equal(removedRecord.storage.size, 0);
    assert.equal(removedRecord.actors.has(removedId), true);
  });

  it('Should clear only its own entry from the fixture record', async function () {
    const world = makeWorld();
    const other = JSON.stringify({
      version: 1,
      world: 'oq-dev',
      system: 'oq',
      previousScene: null,
      previousCombat: null,
      actors: ['otherActor'],
      tokens: {},
    });
    world.onCard = () => world.storage.set(FIXTURES_KEY, other);
    const { cleanupErrors } = await runSuite(world);
    const actorId = world.createdActors[0].id;

    assert.equal(cleanupErrors.length, 1);
    assert.match(cleanupErrors[0].message, new RegExp(`Removed QA fixture actor ${actorId}`));
    assert.match(cleanupErrors[0].message, /no longer lists actor/);
    assert.equal(world.storage.get(FIXTURES_KEY), other);
    assert.equal(world.actors.has(actorId), false);

    const shared = makeWorld();
    shared.onCard = () => {
      const record = JSON.parse(shared.storage.get(FIXTURES_KEY));
      if (!record.actors.includes('otherActor')) record.actors.push('otherActor');
      shared.storage.set(FIXTURES_KEY, JSON.stringify(record));
    };
    const sharedRun = await runSuite(shared);
    assert.deepEqual(sharedRun.cleanupErrors, []);
    assert.deepEqual(JSON.parse(shared.storage.get(FIXTURES_KEY)).actors, ['otherActor']);
    assert.equal(shared.actors.size, 0);
  });

  it('Should retry failed cleanup after reload with the fixture removal script', async function () {
    const world = makeWorld();
    world.failures.deleteActor = true;
    const first = await runSuite(world);
    const actorId = world.createdActors[0].id;
    assert.equal(first.cleanupErrors.length, 1);
    assert.equal(world.actors.has(actorId), true);
    assert.deepEqual(JSON.parse(world.storage.get(FIXTURES_KEY)).actors, [actorId]);

    // A reload drops the injected in-memory failure while the world document and localStorage persist.
    world.failures.deleteActor = false;
    const reloaded = makeWorld({ storage: world.storage, actors: world.actors });
    const factory = await loadRemoveScript();
    const remove = factory(
      reloaded.game,
      reloaded.canvas,
      reloaded.foundry,
      reloaded.Actor,
      undefined,
      reloaded.localStorage,
    );
    assert.equal(await remove(), 'Removed');
    assert.equal(reloaded.actors.has(actorId), false);
    assert.equal(reloaded.storage.has(FIXTURES_KEY), false);
  });

  it('Should report a missing Apply effect hook clearly and still remove the fixture', async function () {
    const world = makeWorld();
    world.hooks.events.renderChatMessageHTML = [];
    const { error, cleanupErrors } = await runSuite(world);

    assert.match(error?.message ?? '', /Add Apply effect chat hook is missing/);
    assert.deepEqual(cleanupErrors, []);
    assert.equal(world.actors.size, 0);
    assert.equal(world.storage.has(FIXTURES_KEY), false);
    assert.equal(world.instances.size, 0);
  });
});

describe('tools/foundry/fixture-actors.mjs', function () {
  before(function () {
    savedGlobals = Object.fromEntries(GLOBALS.map((key) => [key, globalThis[key]]));
  });

  after(function () {
    for (const key of GLOBALS) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  const recordedActors = (world) => JSON.parse(world.storage.get(FIXTURES_KEY)).actors;

  it('Should clear a left record only when everything it names is gone', function () {
    const record = { version: 1, world: 'oq-dev', system: 'oq', actors: ['goneActor'], tokens: {} };
    const startsWith = (stored, prepare = () => {}) => {
      const world = makeWorld();
      world.storage.set(FIXTURES_KEY, typeof stored === 'string' ? stored : JSON.stringify(stored));
      prepare(world);
      installWorld(world);
      try {
        fixtureActors({ defer: () => {} });
      } catch (error) {
        assert.match(error.message, /Fixtures exist already/);
        assert.equal(world.storage.has(FIXTURES_KEY), true);
        return false;
      }
      assert.equal(world.storage.has(FIXTURES_KEY), false);
      return true;
    };

    assert.equal(startsWith(record), true);
    assert.equal(startsWith({ ...record, scene: 'goneScene', combat: 'goneCombat' }), true);
    const withScene = (world) => world.game.scenes.set('scene', {});
    assert.equal(startsWith({ ...record, scene: 'scene' }, withScene), false);
    const withCombat = (world) => world.game.combats.set('combat', {});
    assert.equal(startsWith({ ...record, combat: 'combat' }, withCombat), false);
    assert.equal(startsWith({ ...record, pendingSceneRestore: true }), false);
    assert.equal(startsWith({ ...record, pendingCombatRestore: true }), false);
    assert.equal(startsWith({ ...record, world: 'other' }), false);
    assert.equal(startsWith({ ...record, actors: undefined }), false);
    assert.equal(startsWith('not JSON'), false);
  });

  it('Should record several actors and drop each from the record as it is removed', async function () {
    const world = makeWorld();
    installWorld(world);
    const defers = [];
    const fixtures = fixtureActors({ defer: (task) => defers.push(task) });
    const first = await fixtures.create({ name: 'First', type: 'character' });
    const second = await fixtures.create({ name: 'Second', type: 'npc' });
    assert.deepEqual(recordedActors(world), [first.id, second.id]);

    await defers[1]();
    assert.deepEqual(recordedActors(world), [first.id]);
    assert.equal(world.actors.has(second.id), false);

    await defers[0]();
    assert.equal(world.storage.has(FIXTURES_KEY), false);
    assert.equal(world.actors.size, 0);
  });

  it('Should keep only the actor whose removal failed in the record', async function () {
    const world = makeWorld();
    installWorld(world);
    const defers = [];
    const fixtures = fixtureActors({ defer: (task) => defers.push(task) });
    const first = await fixtures.create({ name: 'First', type: 'character' });
    await fixtures.create({ name: 'Second', type: 'npc' });

    await defers[1]();
    world.failures.deleteActor = true;
    await assert.rejects(defers[0](), new RegExp(`Could not remove QA fixture actor ${first.id} \\(First\\)`));
    assert.deepEqual(recordedActors(world), [first.id]);
  });

  it('Should record the id Foundry gave an actor when it is not the requested one', async function () {
    const world = makeWorld();
    const create = world.Actor.create;
    world.Actor = { create: (data, options) => create({ ...data, _id: `other-${data._id}` }, options) };
    installWorld(world);
    const defers = [];
    const ids = [];
    const actor = await fixtureActors({ defer: (task) => defers.push(task) }).create(
      { name: 'Renumbered', type: 'npc' },
      (id) => ids.push(id),
    );

    assert.deepEqual(ids, [actor.id.replace('other-', ''), actor.id]);
    assert.deepEqual(recordedActors(world), [actor.id]);
    await defers[0]();
    assert.equal(world.storage.has(FIXTURES_KEY), false);
    assert.equal(world.actors.size, 0);
  });
});
