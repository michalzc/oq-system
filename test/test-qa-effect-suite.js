import assert from 'node:assert/strict';
import applyEffect from '../tools/foundry/apply-effect.mjs';

const GLOBALS = ['Actor', 'Hooks', 'document', 'foundry', 'game'];
let savedGlobals;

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
    return value === undefined ? actual === null : actual === value;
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
    this.disabled = false;
    this.checked = false;
    this.form = null;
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

function makeWorld() {
  const document = new FakeDocument();
  const instances = new Map();
  const actors = new Map();
  const state = {
    document,
    instances,
    actors,
    createdActors: [],
    cards: [],
    dialogs: [],
    failures: {},
    counters: {},
    currentActor: null,
  };
  const nextId = (prefix) => `${prefix}${(state.counters[prefix] = (state.counters[prefix] ?? 0) + 1)}`;

  function dialogApp(id, form) {
    return {
      id,
      async close() {
        form.remove();
        instances.delete(id);
      },
    };
  }

  function openDialog(message, snapshot) {
    const id = `ApplyEffectDialog-${message.id}`;
    const form = document.createElement('form');
    form.id = id;
    const input = document.createElement('input');
    input.setAttribute('type', 'radio');
    input.setAttribute('name', 'recipient');
    input.setAttribute('value', snapshot.speaker.actorUuid);
    const submit = document.createElement('button');
    submit.setAttribute('type', 'submit');
    submit.form = form;
    submit.disabled = true;
    input.addEventListener('click', () => {
      input.checked = true;
      submit.disabled = false;
    });
    submit.addEventListener('click', () => {
      if (state.failures.submit) throw new Error('forced apply failure');
      assert.equal(input.checked, true, 'recipient was not selected');
      for (const template of snapshot.templates) {
        for (const change of template.changes) {
          if (change.target === 'ap' && change.type === 'add') {
            state.currentActor.system.attributes.ap.value += change.value;
          }
        }
      }
      const effectId = `effect-${message.id}`;
      state.currentActor.effects.push({
        id: effectId,
        name: snapshot.templates[0].name,
        system: {
          applied: {
            templateKey: snapshot.templates[0].key,
            magnitude: snapshot.magnitude,
            messageId: message.id,
          },
        },
      });
      state.currentActor.system.applicationReceipts[effectId] = {
        applicationId: `application-${message.id}`,
        messageId: message.id,
        templateKey: snapshot.templates[0].key,
        sourceName: snapshot.sourceName,
        confirmedTime: 0,
      };
      instances.delete(id);
      form.remove();
    });
    form.append(input, submit);
    instances.set(id, dialogApp(id, form));
    document.body.append(form);
    state.dialogs.push({ id, form, snapshot });
  }

  function addApplyEffectButton(message, html) {
    const snapshot = message.getFlag('oq', 'castSnapshot');
    state.cards.push({ message, snapshot });
    state.onCard?.();
    if (state.failures.hook) throw new Error('forced hook failure');
    const button = document.createElement('button');
    button.className = 'apply-effect';
    button.disabled = state.failures.disabledButton === true;
    button.addEventListener('click', () => openDialog(message, snapshot));
    html.append(button);
  }

  async function createActor(data) {
    if (state.failures.createActor) throw new Error('actor create failed');
    const id = nextId('actor');
    const actor = {
      id,
      uuid: `Actor.${id}`,
      name: data.name,
      type: data.type,
      system: { attributes: { ap: { value: 0 } }, applicationReceipts: {} },
      effects: [],
      items: [],
      async createEmbeddedDocuments(type, documents) {
        if (state.failures.createItem) throw new Error('item creation failed');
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
        if (state.failures.keepActor) return;
        actors.delete(id);
      },
    };
    actors.set(id, actor);
    state.currentActor = actor;
    state.createdActors.push(actor);
    return actor;
  }

  state.game = {
    ready: true,
    release: { generation: 14 },
    world: { id: 'oq-dev' },
    system: { id: 'oq' },
    user: { isGM: true },
    actors,
  };
  state.foundry = {
    applications: { instances },
    utils: { randomID: () => nextId('message') },
  };
  state.hooks = { events: { renderChatMessageHTML: [{ fn: addApplyEffectButton }] } };
  state.Actor = { create: createActor };
  return state;
}

function installWorld(world) {
  globalThis.game = world.game;
  globalThis.foundry = world.foundry;
  globalThis.Hooks = world.hooks;
  globalThis.document = world.document;
  globalThis.Actor = world.Actor;
}

function makeContext() {
  const context = {
    checks: [],
    defers: [],
    notes: {},
    sections: [],
    skipped: {},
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
    skip(name, reason) {
      context.skipped[name] = String(reason);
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

  it('Should apply Protection to a disposable actor and remove it', async function () {
    const world = makeWorld();
    const { context, error, cleanupErrors } = await runSuite(world);

    assert.equal(error, null);
    assert.deepEqual(cleanupErrors, []);
    assert.deepEqual(context.sections, ['fixtures', 'apply effect']);
    assert.ok(context.checks.length >= 5);
    assert.ok(
      context.checks.every((entry) => entry.ok),
      JSON.stringify(context.checks),
    );
    assert.ok(context.checks.some((entry) => entry.name === 'Protection raises AP from 2 to 4'));

    assert.equal(world.instances.size, 0);
    assert.equal(world.document.body.children.length, 0);
    assert.equal(world.actors.size, 0);
    const actorId = world.createdActors[0].id;
    assert.deepEqual(context.notes.fixture, {
      actorId,
      messageId: 'message1',
      appliedEffectId: 'effect-message1',
      apBefore: 2,
      apAfter: 4,
    });

    assert.equal(world.cards.length, 1);
    const snapshot = world.cards[0].snapshot;
    assert.equal(snapshot.sourceName, 'Protection');
    assert.equal(snapshot.magnitude, 2);
    assert.deepEqual(snapshot.templates[0].changes, [{ target: 'ap', type: 'add', value: 2 }]);
    assert.deepEqual(snapshot.templates[0].duration, { clock: 'worldTime', unit: 'minutes', amount: 10 });
    assert.equal(world.dialogs.length, 1);
    assert.equal(world.dialogs[0].snapshot.speaker.actorUuid, `Actor.${actorId}`);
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
    }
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
    assert.ok(
      context.checks.every((entry) => entry.ok),
      JSON.stringify(context.checks),
    );
    assert.deepEqual(context.sections, ['fixtures', 'apply effect']);
  });

  it('Should retain a clear recoverable actor id when cleanup fails', async function () {
    const cases = [
      ['actor delete throws', { deleteActor: true }, /actor delete failed/],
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
      assert.match(cleanupErrors[0].message, new RegExp(`Delete actor ${actorId} in oq-dev`), label);
      assert.equal(world.actors.has(actorId), true, label);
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
    assert.equal(world.instances.size, 0);
    assert.equal(world.document.body.children.length, 0);
  });

  it('Should report a missing Apply effect hook clearly and still remove the fixture', async function () {
    const world = makeWorld();
    world.hooks.events.renderChatMessageHTML = [];
    const { error, cleanupErrors } = await runSuite(world);

    assert.match(error?.message ?? '', /Add Apply effect chat hook is missing/);
    assert.deepEqual(cleanupErrors, []);
    assert.equal(world.actors.size, 0);
    assert.equal(world.instances.size, 0);
  });
});
