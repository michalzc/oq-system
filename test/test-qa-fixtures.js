import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const KEY = 'oq-qa-fixtures:oq-dev:oq';
const SESSION_ERROR = /Requires a ready Foundry 14 GM in oq-dev using the oq system/;

const factories = new Map();
async function loadScript(name) {
  if (!factories.has(name)) {
    const source = await readFile(new URL(`../tools/${name}`, import.meta.url), 'utf8');
    const expression = source.trim().replace(/;$/, '');
    factories.set(
      name,
      new Function('game', 'canvas', 'foundry', 'Actor', 'Combat', 'localStorage', `return (\n${expression}\n);`),
    );
  }
  return factories.get(name);
}

async function runScript(name, world) {
  const factory = await loadScript(name);
  const script = factory(world.game, world.canvas, world.foundry, world.Actor, world.Combat, world.localStorage);
  return await script();
}

function makeWorld() {
  const storage = new Map();
  const scenes = new Map();
  const actors = new Map();
  const combats = new Map();
  const failures = {
    scenes: new Set(),
    actors: new Set(),
    combats: new Set(),
    viewScenes: new Set(),
    activateCombats: new Set(),
  };
  const hooks = { storageWrite: null };
  const calls = { tokens: 0, storageWrites: 0 };
  let sequence = 0;
  const nextId = (type) => `${type}-${++sequence}`;

  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => {
      calls.storageWrites++;
      storage.set(key, String(value));
      hooks.storageWrite?.();
    },
    removeItem: (key) => {
      calls.storageWrites++;
      storage.delete(key);
      hooks.storageWrite?.();
    },
  };

  const collection = (map) => ({
    get: (id) => map.get(id),
    has: (id) => map.has(id),
  });

  const canvas = { scene: null };

  function makeScene(data) {
    const scene = {
      id: nextId('scene'),
      name: data.name,
      tokens: [],
      views: 0,
      viewCalls: 0,
      async createEmbeddedDocuments(type, documents) {
        assert.equal(type, 'Token');
        calls.tokens++;
        if (failures.tokenCall === calls.tokens) throw new Error('token creation failed');
        return documents.map((document) => {
          const token = { id: nextId('token'), ...document };
          scene.tokens.push(token);
          return token;
        });
      },
      async view() {
        scene.viewCalls++;
        if (failures.viewScenes.has(scene.id)) throw new Error('scene view failed');
        scene.views++;
        canvas.scene = scene;
      },
      async delete() {
        if (failures.scenes.has(scene.id)) throw new Error('scene delete failed');
        scenes.delete(scene.id);
        if (canvas.scene === scene) canvas.scene = null;
      },
    };
    return scene;
  }

  function makeActor(data) {
    const actor = {
      id: nextId('actor'),
      name: data.name,
      type: data.type,
      prototypeToken: data.prototypeToken,
      async getTokenDocument(position) {
        return {
          toObject: () => ({ ...position, actorId: actor.id, actorLink: actor.prototypeToken?.actorLink }),
        };
      },
      async delete() {
        if (failures.actors.has(actor.id)) throw new Error('actor delete failed');
        actors.delete(actor.id);
      },
    };
    return actor;
  }

  function makeCombat(data) {
    const combat = {
      id: nextId('combat'),
      scene: data.scene,
      combatants: [],
      activateCalls: 0,
      async createEmbeddedDocuments(type, documents) {
        assert.equal(type, 'Combatant');
        if (failures.failCombatants) throw new Error('combatant creation failed');
        const created = documents.map((document) => ({ id: nextId('combatant'), ...document }));
        combat.combatants.push(...created);
        return created;
      },
      async activate() {
        combat.activateCalls++;
        if (failures.activateCombats.has(combat.id)) throw new Error('combat activation failed');
        game.combat = combat;
      },
      async delete() {
        if (failures.combats.has(combat.id)) throw new Error('combat delete failed');
        combats.delete(combat.id);
        if (game.combat === combat) game.combat = null;
      },
    };
    return combat;
  }

  const foundry = {
    documents: {
      Scene: {
        implementation: {
          async create(data) {
            const scene = makeScene(data);
            scenes.set(scene.id, scene);
            return scene;
          },
        },
      },
    },
  };

  const Actor = {
    async create(data) {
      const actor = makeActor(data);
      actors.set(actor.id, actor);
      return actor;
    },
  };

  const Combat = {
    async create(data) {
      const combat = makeCombat(data);
      combats.set(combat.id, combat);
      return combat;
    },
  };

  const game = {
    ready: true,
    release: { generation: 14 },
    world: { id: 'oq-dev' },
    system: { id: 'oq' },
    user: { isGM: true },
    actors: collection(actors),
    scenes: collection(scenes),
    combats: collection(combats),
    combat: null,
  };

  return {
    game,
    canvas,
    foundry,
    Actor,
    Combat,
    localStorage,
    storage,
    scenes,
    actors,
    combats,
    failures,
    hooks,
    calls,
    async seedScene(name = 'Existing scene') {
      return await foundry.documents.Scene.implementation.create({ name });
    },
    async seedActor(name = 'Existing actor') {
      return await Actor.create({ name, type: 'character' });
    },
    async seedCombat(scene) {
      return await Combat.create({ scene: scene.id });
    },
  };
}

function documentSnapshot(world) {
  return {
    scenes: [...world.scenes.keys()].sort(),
    actors: [...world.actors.keys()].sort(),
    combats: [...world.combats.keys()].sort(),
    activeScene: world.canvas.scene?.id ?? null,
    activeCombat: world.game.combat?.id ?? null,
  };
}

function storageSnapshot(world) {
  return [...world.storage.entries()];
}

async function createFixtures(world) {
  return await runScript('qa-fixtures-create.js', world);
}

async function removeFixtures(world) {
  return await runScript('qa-fixtures-remove.js', world);
}

async function seedPrevious(world) {
  const previousScene = await world.seedScene('Previous scene');
  const previousCombat = await world.seedCombat(previousScene);
  world.canvas.scene = previousScene;
  world.game.combat = previousCombat;
  return { previousScene, previousCombat };
}

async function assertLeavesUnchanged(world, action, pattern) {
  const documentsBefore = documentSnapshot(world);
  const storageBefore = storageSnapshot(world);
  world.calls.storageWrites = 0;
  await assert.rejects(action, pattern);
  assert.deepEqual(documentSnapshot(world), documentsBefore);
  assert.deepEqual(storageSnapshot(world), storageBefore);
  assert.equal(world.calls.storageWrites, 0);
}

describe('tools/qa-fixtures-*.js', function () {
  const unsafeSessions = [
    ['not ready', (world) => (world.game.ready = false)],
    ['wrong world', (world) => (world.game.world.id = 'other-world')],
    ['wrong system', (world) => (world.game.system.id = 'other-system')],
    ['wrong generation', (world) => (world.game.release.generation = 13)],
    ['not a GM', (world) => (world.game.user.isGM = false)],
  ];

  for (const [label, breakSession] of unsafeSessions) {
    it(`Should leave records and documents unchanged on creation when ${label}`, async function () {
      const world = makeWorld();
      await seedPrevious(world);
      await world.seedActor();
      breakSession(world);

      await assertLeavesUnchanged(world, () => createFixtures(world), SESSION_ERROR);
    });

    it(`Should leave records and documents unchanged on removal when ${label}`, async function () {
      const world = makeWorld();
      await seedPrevious(world);
      await createFixtures(world);
      breakSession(world);

      await assertLeavesUnchanged(world, () => removeFixtures(world), SESSION_ERROR);
    });
  }

  it('Should bind stored fixtures to oq-dev and the oq system', async function () {
    const world = makeWorld();
    await createFixtures(world);
    const record = JSON.parse(world.storage.get(KEY));
    assert.equal(record.world, 'oq-dev');
    assert.equal(record.system, 'oq');
  });

  it('Should remove only recorded fixtures and restore the previous scene and combat', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    const unrelatedActor = await world.seedActor('Unrelated actor');

    const ids = await createFixtures(world);
    assert.equal(world.canvas.scene.id, ids.scene);
    assert.equal(world.game.combat.id, ids.combat);
    assert.ok(ids.actors.every((id) => world.actors.has(id)));
    assert.equal(Object.keys(ids.tokens).length, 6);

    const result = await removeFixtures(world);

    assert.equal(result, 'Removed');
    assert.equal(world.scenes.has(ids.scene), false);
    assert.equal(world.combats.has(ids.combat), false);
    assert.ok(ids.actors.every((id) => !world.actors.has(id)));
    assert.equal(world.actors.has(unrelatedActor.id), true);
    assert.equal(world.scenes.has(previousScene.id), true);
    assert.equal(world.combats.has(previousCombat.id), true);
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(previousScene.views, 1);
    assert.equal(previousCombat.activateCalls, 1);
    assert.equal(world.storage.has(KEY), false);
  });

  it('Should leave a fixture record that belongs to another world or system untouched', async function () {
    for (const field of ['world', 'system']) {
      const world = makeWorld();
      const scene = await world.seedScene();
      const actor = await world.seedActor();
      const combat = await world.seedCombat(scene);
      world.canvas.scene = scene;
      world.game.combat = combat;
      const record = {
        version: 1,
        world: field === 'world' ? 'other-world' : 'oq-dev',
        system: field === 'system' ? 'other-system' : 'oq',
        previousScene: scene.id,
        previousCombat: combat.id,
        scene: scene.id,
        combat: combat.id,
        actors: [actor.id],
        tokens: {},
      };
      world.storage.set(KEY, JSON.stringify(record));

      await assertLeavesUnchanged(world, () => removeFixtures(world), /not for oq-dev using the oq system/);
    }
  });

  it('Should leave a corrupt fixture record untouched', async function () {
    const world = makeWorld();
    await world.seedScene();
    world.storage.set(KEY, '{not JSON');

    await assertLeavesUnchanged(world, () => removeFixtures(world), /not valid JSON/);
    assert.equal(world.storage.get(KEY), '{not JSON');
  });

  it('Should treat an empty fixture record as present and invalid', async function () {
    const createWorld = makeWorld();
    await createWorld.seedScene();
    createWorld.storage.set(KEY, '');
    await assertLeavesUnchanged(createWorld, () => createFixtures(createWorld), /Fixtures exist already/);

    const removeWorld = makeWorld();
    await removeWorld.seedScene();
    removeWorld.storage.set(KEY, '');
    await assertLeavesUnchanged(removeWorld, () => removeFixtures(removeWorld), /not valid JSON/);
  });

  it('Should replace a record of which nothing exists any more', async function () {
    const world = makeWorld();
    const stale = {
      version: 1,
      world: 'oq-dev',
      system: 'oq',
      scene: 'gone',
      combat: 'gone',
      actors: ['gone'],
      tokens: {},
    };
    world.storage.set(KEY, JSON.stringify(stale));

    const ids = await createFixtures(world);
    assert.equal(ids.actors.length, 4);
    assert.deepEqual(JSON.parse(world.storage.get(KEY)), JSON.parse(JSON.stringify(ids)));
  });

  it('Should refuse to create over a record that still names something or that it does not understand', async function () {
    const world = makeWorld();
    const scene = await world.seedScene();
    const actor = await world.seedActor();
    const stale = { version: 1, world: 'oq-dev', system: 'oq', actors: ['gone'], tokens: {} };
    for (const change of [
      { actors: ['gone', actor.id] },
      { scene: scene.id },
      { pendingSceneRestore: true },
      { pendingCombatRestore: true },
      { version: 2 },
      { world: 'other-world' },
      { actors: undefined },
    ]) {
      world.storage.set(KEY, JSON.stringify({ ...stale, ...change }));
      await assertLeavesUnchanged(world, () => createFixtures(world), /Fixtures exist already/);
    }
  });

  it('Should leave a malformed fixture record untouched', async function () {
    for (const change of [
      { version: 2 },
      { actors: 'not-an-array' },
      { tokens: null },
      { scene: 42 },
      { pendingSceneRestore: 'yes' },
      { pendingCombatRestore: 1 },
    ]) {
      const world = makeWorld();
      const scene = await world.seedScene();
      const actor = await world.seedActor();
      const record = {
        version: 1,
        world: 'oq-dev',
        system: 'oq',
        previousScene: null,
        previousCombat: null,
        scene: scene.id,
        actors: [actor.id],
        tokens: {},
        ...change,
      };
      world.storage.set(KEY, JSON.stringify(record));

      await assertLeavesUnchanged(world, () => removeFixtures(world), /invalid or not for oq-dev using the oq system/);
    }
  });

  it('Should ignore a record under the old unscoped storage key', async function () {
    const world = makeWorld();
    const scene = await world.seedScene();
    const actor = await world.seedActor();
    const record = { previousScene: null, previousCombat: null, scene: scene.id, actors: [actor.id], tokens: {} };
    world.storage.set('oq-qa-fixtures', JSON.stringify(record));
    const documentsBefore = documentSnapshot(world);
    const storageBefore = storageSnapshot(world);
    world.calls.storageWrites = 0;

    assert.equal(await removeFixtures(world), 'No fixtures recorded');

    assert.deepEqual(documentSnapshot(world), documentsBefore);
    assert.deepEqual(storageSnapshot(world), storageBefore);
    assert.equal(world.calls.storageWrites, 0);
  });

  it('Should remove only fixtures recorded before a partial creation failure', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    const unrelatedActor = await world.seedActor('Unrelated actor');
    world.failures.tokenCall = 4;

    await assert.rejects(createFixtures(world), /token creation failed/);

    const record = JSON.parse(world.storage.get(KEY));
    assert.equal(record.scene !== undefined, true);
    assert.deepEqual(record.actors.length, 3);
    assert.deepEqual(Object.keys(record.tokens).length, 3);
    const recordedActors = [...record.actors];

    // A reload resets failures and any in-memory state; recovery reads only the stored record.
    delete world.failures.tokenCall;
    const lateActor = await world.seedActor('Created after failure');
    assert.equal(await removeFixtures(world), 'Removed');

    assert.equal(world.scenes.has(record.scene), false);
    assert.ok(recordedActors.every((id) => !world.actors.has(id)));
    assert.equal(world.actors.has(unrelatedActor.id), true);
    assert.equal(world.actors.has(lateActor.id), true);
    assert.equal(world.scenes.has(previousScene.id), true);
    assert.equal(world.combats.has(previousCombat.id), true);
    assert.equal(previousScene.views, 0);
    assert.equal(previousCombat.activateCalls, 0);
    assert.equal(world.storage.has(KEY), false);
  });

  it('Should not reactivate the previous combat when partial creation never activated the fixture', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    world.failures.failCombatants = true;

    await assert.rejects(createFixtures(world), /combatant creation failed/);
    const record = JSON.parse(world.storage.get(KEY));
    assert.ok(record.combat);
    assert.equal(world.game.combat.id, previousCombat.id);

    delete world.failures.failCombatants;
    assert.equal(await removeFixtures(world), 'Removed');

    assert.equal(world.combats.has(record.combat), false);
    assert.equal(world.combats.has(previousCombat.id), true);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(previousScene.views, 0);
    assert.equal(previousCombat.activateCalls, 0);
    assert.equal(world.storage.has(KEY), false);
  });

  it('Should keep retry information when scene cleanup fails and continue other removals', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    const ids = await createFixtures(world);
    world.failures.scenes.add(ids.scene);

    await assert.rejects(removeFixtures(world), new RegExp(`Fixture cleanup failed.*${ids.scene}`));

    assert.equal(world.combats.has(ids.combat), false);
    assert.equal(world.scenes.has(ids.scene), true);
    assert.ok(ids.actors.every((id) => !world.actors.has(id)));
    const record = JSON.parse(world.storage.get(KEY));
    assert.equal(record.scene, ids.scene);
    assert.equal(record.combat, undefined);
    assert.deepEqual(record.actors, []);
    assert.equal(record.previousScene, previousScene.id);
    assert.equal(record.previousCombat, previousCombat.id);
    await assertLeavesUnchanged(world, () => createFixtures(world), /Fixtures exist already/);

    world.failures.scenes.delete(ids.scene);
    assert.equal(await removeFixtures(world), 'Removed');
    assert.equal(world.scenes.has(ids.scene), false);
    assert.equal(world.storage.has(KEY), false);
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(previousScene.views, 1);
    assert.equal(previousCombat.activateCalls, 1);
  });

  it('Should keep retry information for an actor whose cleanup failed', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    await createFixtures(world);
    const record = JSON.parse(world.storage.get(KEY));
    const blocked = record.actors[1];
    world.failures.actors.add(blocked);

    await assert.rejects(removeFixtures(world), new RegExp(`Fixture cleanup failed.*${blocked}`));

    assert.equal(world.scenes.has(record.scene), false);
    assert.equal(world.combats.has(record.combat), false);
    assert.deepEqual([...world.actors.keys()], [blocked]);
    assert.deepEqual(JSON.parse(world.storage.get(KEY)).actors, [blocked]);
    assert.equal(previousScene.views, 1);
    assert.equal(previousCombat.activateCalls, 1);

    world.failures.actors.delete(blocked);
    world.canvas.scene = null;
    world.game.combat = null;
    assert.equal(await removeFixtures(world), 'Removed');
    assert.equal(world.actors.size, 0);
    assert.equal(world.storage.has(KEY), false);
    assert.equal(previousScene.views, 1);
    assert.equal(previousCombat.activateCalls, 1);
    assert.equal(world.canvas.scene, null);
    assert.equal(world.game.combat, null);
  });

  it('Should retry a failed previous-scene restoration after reload', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    await createFixtures(world);
    const record = JSON.parse(world.storage.get(KEY));
    world.failures.viewScenes.add(previousScene.id);

    await assert.rejects(removeFixtures(world), /Fixture cleanup failed.*restore previous scene/);

    assert.equal(world.scenes.has(record.scene), false);
    assert.equal(world.combats.has(record.combat), false);
    assert.ok(record.actors.every((id) => !world.actors.has(id)));
    assert.equal(previousScene.views, 0);
    assert.equal(previousScene.viewCalls, 1);
    assert.equal(previousCombat.activateCalls, 1);
    const failed = JSON.parse(world.storage.get(KEY));
    assert.equal(failed.pendingSceneRestore, true);
    assert.equal(failed.previousScene, previousScene.id);
    assert.equal(failed.previousCombat, previousCombat.id);

    const otherScene = await world.seedScene('Other scene');
    world.canvas.scene = otherScene;
    world.failures.viewScenes.delete(previousScene.id);
    assert.equal(await removeFixtures(world), 'Removed');

    assert.equal(previousScene.views, 1);
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(previousCombat.activateCalls, 1);
    assert.equal(world.storage.has(KEY), false);
  });

  it('Should retry a failed previous-combat restoration after reload', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    await createFixtures(world);
    const record = JSON.parse(world.storage.get(KEY));
    world.failures.activateCombats.add(previousCombat.id);

    await assert.rejects(removeFixtures(world), /Fixture cleanup failed.*restore previous combat/);

    assert.equal(world.scenes.has(record.scene), false);
    assert.equal(world.combats.has(record.combat), false);
    assert.ok(record.actors.every((id) => !world.actors.has(id)));
    assert.equal(world.game.combat, null);
    const failed = JSON.parse(world.storage.get(KEY));
    assert.equal(failed.pendingCombatRestore, true);
    assert.equal(failed.previousCombat, previousCombat.id);
    assert.equal(failed.previousScene, previousScene.id);

    world.failures.activateCombats.delete(previousCombat.id);
    assert.equal(await removeFixtures(world), 'Removed');

    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(previousCombat.activateCalls, 2);
    assert.equal(world.storage.has(KEY), false);
  });

  it('Should stop creation after a later write when the session becomes unsafe', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    world.hooks.storageWrite = () => {
      world.hooks.storageWrite = null;
      world.game.user.isGM = false;
    };

    await assert.rejects(createFixtures(world), SESSION_ERROR);

    const record = JSON.parse(world.storage.get(KEY));
    assert.ok(record.scene);
    assert.deepEqual(record.actors, []);
    assert.equal(record.combat, undefined);
    assert.equal(world.scenes.size, 2);
    assert.equal(world.actors.size, 0);
    assert.equal(world.combats.size, 1);
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(world.calls.storageWrites, 1);
  });

  it('Should stop removal after a later write when the session becomes unsafe', async function () {
    const world = makeWorld();
    const { previousScene, previousCombat } = await seedPrevious(world);
    const ids = await createFixtures(world);
    world.hooks.storageWrite = () => {
      world.hooks.storageWrite = null;
      world.game.user.isGM = false;
    };

    await assert.rejects(removeFixtures(world), SESSION_ERROR);

    assert.equal(world.combats.has(ids.combat), false);
    assert.equal(world.scenes.has(ids.scene), true);
    assert.ok(ids.actors.every((id) => world.actors.has(id)));
    const record = JSON.parse(world.storage.get(KEY));
    assert.equal(record.combat, undefined);
    assert.equal(record.pendingCombatRestore, true);
    assert.equal(record.scene, ids.scene);
    assert.deepEqual(record.actors, ids.actors);

    world.game.user.isGM = true;
    assert.equal(await removeFixtures(world), 'Removed');
    assert.equal(world.scenes.has(ids.scene), false);
    assert.ok(ids.actors.every((id) => !world.actors.has(id)));
    assert.equal(world.canvas.scene.id, previousScene.id);
    assert.equal(world.game.combat.id, previousCombat.id);
    assert.equal(world.storage.has(KEY), false);
  });
});
