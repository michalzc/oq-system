import assert from 'node:assert/strict';

const GLOBALS = ['CONFIG', 'foundry', 'game', 'ui'];

let savedGlobals;
let ApplyEffectDialog;
let activeActor;

const SNAPSHOT = {
  version: 1,
  sourceName: 'Fear',
  sourceUuid: 'Item.fear000000001',
  sourceType: 'spell',
  speaker: { actorUuid: 'Actor.caster', tokenUuid: null },
  magnitude: 1,
  outcome: 'success',
  templates: [
    {
      key: 'Item.fear000000001.ActiveEffect.fearTemplate01',
      name: 'Fear',
      img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
      rulesText: '<p>Frightful.</p>',
      changes: [{ target: 'ap', type: 'add', value: 1 }],
      duration: { clock: 'none' },
    },
  ],
};

function makeEffect(data) {
  return {
    id: data._id,
    _id: data._id,
    name: data.name,
    img: data.img,
    description: data.description,
    disabled: data.disabled,
    system: structuredClone(data.system),
    duration: structuredClone(data.duration),
    toObject() {
      return {
        _id: this.id,
        name: this.name,
        img: this.img,
        description: this.description,
        disabled: this.disabled,
        system: structuredClone(this.system),
        duration: structuredClone(this.duration),
      };
    },
  };
}

function makeActor({ failCreate = false } = {}) {
  return {
    id: 'actor1',
    uuid: 'Actor.actor1',
    name: 'Target',
    isOwner: true,
    failCreate,
    effects: [],
    flags: {},
    system: { applicationReceipts: {} },
    createCalls: [],
    updateCalls: [],
    getFlag(scope, key) {
      return this.flags[`${scope}.${key}`];
    },
    async setFlag(scope, key, value) {
      this.flags[`${scope}.${key}`] = structuredClone(value);
    },
    async unsetFlag(scope, key) {
      delete this.flags[`${scope}.${key}`];
    },
    async createEmbeddedDocuments(type, documents) {
      this.createCalls.push(structuredClone(documents));
      if (this.failCreate) throw new Error('forced create failure');
      const ids = documents.map(({ _id }) => _id);
      if (this.effects.some((effect) => ids.includes(effect.id))) {
        throw new Error('_id already exists within the parent collection');
      }
      const created = documents.map(makeEffect);
      this.effects.push(...created);
      return created;
    },
    async deleteEffects(ids) {
      this.effects = this.effects.filter((effect) => !ids.includes(effect.id));
    },
    async update(changes) {
      this.updateCalls.push(structuredClone(changes));
      const patch = changes.system?.applicationReceipts ?? {};
      for (const [id, value] of Object.entries(patch)) {
        if (value instanceof foundry.data.operators.ForcedDeletion) delete this.system.applicationReceipts[id];
        else this.system.applicationReceipts[id] = structuredClone(value);
      }
    },
  };
}

function makeDialog(actor, { snapshot = SNAPSHOT } = {}) {
  const message = {
    id: 'message1',
    alias: 'Caster',
    getFlag: (scope, key) => (scope === 'oq' && key === 'castSnapshot' ? snapshot : undefined),
  };
  const dialog = new ApplyEffectDialog({ message });
  dialog.choices = [
    {
      key: actor.uuid,
      name: actor.name,
      tokenUuid: null,
      actorUuid: actor.uuid,
      self: true,
      targeted: false,
      permitted: true,
      review: {
        earlier: [],
        requiresNewApplication: false,
        action: 'apply',
        existing: [],
        complete: true,
        endIds: [],
      },
    },
  ];
  dialog.renders = 0;
  dialog.closes = 0;
  dialog.render = async () => {
    dialog.renders++;
    return dialog;
  };
  dialog.close = async () => {
    dialog.closes++;
  };
  const submit = {
    attrs: new Map(),
    setAttribute(name, value) {
      this.attrs.set(name, String(value));
    },
    removeAttribute(name) {
      this.attrs.delete(name);
    },
    get disabled() {
      return this.attrs.has('disabled');
    },
  };
  const form = {
    querySelector(selector) {
      if (selector === 'input[name=recipient]:checked') return { value: actor.uuid };
      if (selector === 'button[type=submit]') return submit;
      return null;
    },
    querySelectorAll() {
      return [];
    },
    elements: { namedItem: () => null },
  };
  return { dialog, form, submit };
}

describe('ApplyEffectDialog confirmation', function () {
  before(async function () {
    savedGlobals = Object.fromEntries(GLOBALS.map((key) => [key, globalThis[key]]));
    globalThis.CONFIG = {
      OQ: {
        SYSTEM_ID: 'oq',
        ChatConfig: { MessageFlags: { castSnapshot: 'castSnapshot' } },
      },
    };
    globalThis.foundry = {
      applications: {
        api: {
          ApplicationV2: class {
            constructor(options) {
              this.options = options;
              this.id = options.id;
            }
          },
          HandlebarsApplicationMixin: (Base) => class extends Base {},
        },
      },
      utils: {
        randomID: () => 'application00001',
        fromUuidSync: (uuid) => (activeActor?.uuid === uuid ? activeActor : null),
      },
      data: { operators: { ForcedDeletion: class ForcedDeletion {} } },
    };
    globalThis.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };
    ({ ApplyEffectDialog } = await import('../src/module/application/apply-effect-dialog.js'));
  });

  after(function () {
    for (const key of GLOBALS) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  beforeEach(function () {
    activeActor = makeActor();
    globalThis.game = {
      ready: true,
      user: { id: 'user1', isGM: true },
      time: { worldTime: 100 },
      combat: null,
      i18n: { format: (key) => key, localize: (key) => key },
    };
  });

  it('applies once when submitted twice synchronously in the same task', async function () {
    const actor = activeActor;
    const { dialog, form, submit } = makeDialog(actor);
    const handler = ApplyEffectDialog.DEFAULT_OPTIONS.form.handler;

    const first = handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });
    assert.equal(submit.disabled, true, 'the submit button is disabled synchronously');
    const second = handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });
    await Promise.all([first, second]);

    assert.equal(actor.createCalls.length, 1);
    assert.equal(actor.effects.length, 1);
    assert.equal(Object.keys(actor.system.applicationReceipts).length, 1);
    assert.equal(actor.system.applicationReceipts[actor.effects[0].id].messageId, 'message1');
    assert.equal(actor.getFlag('oq', 'pendingApplication'), undefined);
    assert.equal(dialog.closes, 1);
    assert.equal(dialog.renders, 0);
  });

  it('releases the guard after an early refusal so the dialog can be submitted again', async function () {
    const actor = activeActor;
    const { dialog, form, submit } = makeDialog(actor, { snapshot: { ...SNAPSHOT, version: 2 } });
    const handler = ApplyEffectDialog.DEFAULT_OPTIONS.form.handler;

    await handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });

    assert.equal(actor.createCalls.length, 0);
    assert.equal(submit.disabled, false);
    assert.equal(dialog.closes, 0);
    assert.equal(dialog.renders, 0);

    dialog.snapshot = SNAPSHOT;
    await handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });
    assert.equal(actor.effects.length, 1);
    assert.equal(dialog.closes, 1);
  });

  it('releases the guard after a failed write and after an unexpected error', async function () {
    const actor = (activeActor = makeActor({ failCreate: true }));
    const { dialog, form, submit } = makeDialog(actor);
    const handler = ApplyEffectDialog.DEFAULT_OPTIONS.form.handler;

    await handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });

    assert.equal(actor.effects.length, 0);
    assert.equal(submit.disabled, false);
    assert.equal(dialog.closes, 0);
    assert.equal(dialog.renders, 1);
    assert.equal(actor.getFlag('oq', 'pendingApplication'), undefined);

    const getFlag = actor.getFlag;
    actor.getFlag = () => {
      throw new Error('unexpected read failure');
    };
    await assert.rejects(
      handler.call(dialog, {}, form, { object: { recipient: actor.uuid } }),
      /unexpected read failure/,
    );
    assert.equal(submit.disabled, false);
    assert.equal(dialog.renders, 1);

    actor.getFlag = getFlag;
    actor.failCreate = false;
    await handler.call(dialog, {}, form, { object: { recipient: actor.uuid } });
    assert.equal(actor.effects.length, 1);
    assert.equal(dialog.closes, 1);
  });
});
