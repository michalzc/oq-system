// Disposable actors for the `start-dev test` suites. Each actor's id is recorded in the QA fixture record before the
// actor is created and kept until its deletion succeeds, so a failed cleanup can be retried after a reload with
// tools/qa-fixtures-remove.js.
const WORLD = 'oq-dev';
const SYSTEM = 'oq';
const FIXTURES_KEY = `oq-qa-fixtures:${WORLD}:${SYSTEM}`;

/** Throws unless the page is a ready GM session in the development world. */
export function assertSession() {
  const { game } = globalThis;
  if (
    !game?.ready ||
    game.release?.generation !== 14 ||
    game.world?.id !== WORLD ||
    game.system?.id !== SYSTEM ||
    game.user?.isGM !== true
  ) {
    throw new Error('Requires a ready Foundry 14 GM in oq-dev using the oq system');
  }
}

function fixtureStorage() {
  const storage = globalThis.localStorage;
  if (
    typeof storage?.getItem !== 'function' ||
    typeof storage.setItem !== 'function' ||
    typeof storage.removeItem !== 'function'
  ) {
    throw new Error('localStorage is unavailable; the QA fixture record cannot be saved for recovery');
  }
  return storage;
}

/**
 * Whether nothing a fixture record names exists any more, so there is nothing left to remove or restore. A record this
 * does not fully understand counts as live.
 */
function isStaleRecord(record) {
  const { actors, scenes, combats } = globalThis.game;
  return (
    record?.version === 1 &&
    record.world === WORLD &&
    record.system === SYSTEM &&
    !record.pendingSceneRestore &&
    !record.pendingCombatRestore &&
    Array.isArray(record.actors) &&
    record.actors.every((id) => !actors.has(id)) &&
    !(record.scene && scenes.has(record.scene)) &&
    !(record.combat && combats.has(record.combat))
  );
}

/** Throws if a record of earlier fixtures is left, after clearing one whose fixtures are all gone. */
function assertNoFixtures(storage) {
  if (isStaleRecord(readFixtureRecord(storage))) storage.removeItem(FIXTURES_KEY);
  if (storage.getItem(FIXTURES_KEY) !== null) {
    throw new Error(
      `Fixtures exist already in localStorage['${FIXTURES_KEY}']: reload and run tools/qa-fixtures-remove.js first`,
    );
  }
}

function fixtureRecord(actors) {
  return {
    version: 1,
    world: WORLD,
    system: SYSTEM,
    previousScene: null,
    previousCombat: null,
    actors,
    tokens: {},
  };
}

function readFixtureRecord(storage) {
  const raw = storage.getItem(FIXTURES_KEY);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Starts a suite's fixtures. Refuses an unsafe session, and a record naming earlier fixtures that still exist.
 * @param {{defer: (task: () => Promise<void>) => void}} context the suite's context; each actor is removed at its end
 * @returns {{create: (data: {name: string, type: string}, onId?: (id: string) => void) => Promise<Actor>}} `onId`
 *   gets the actor's id as soon as it is recorded
 */
export function fixtureActors({ defer }) {
  assertSession();
  const storage = fixtureStorage();
  assertNoFixtures(storage);
  /** The ids this suite recorded and has not removed. */
  let recordedIds = [];

  function record(ids) {
    storage.setItem(FIXTURES_KEY, JSON.stringify(fixtureRecord(ids)));
    recordedIds = ids;
  }

  async function remove(fixture) {
    const { actor, id, name, recorded } = fixture;
    const recoveryHint = () => {
      try {
        const stored = readFixtureRecord(fixtureStorage());
        if (Array.isArray(stored?.actors) && stored.actors.includes(id)) {
          return (
            `The fixture record is kept in localStorage['${FIXTURES_KEY}']; ` +
            'reload and run tools/qa-fixtures-remove.js to retry.'
          );
        }
      } catch {
        // Fall back to manual recovery below.
      }
      return `No fixture record was saved; delete actor ${id} in ${WORLD} manually.`;
    };
    const failure = (detail, cause) =>
      new Error(
        `Could not remove QA fixture actor ${id} (${name}): ${detail}. ${recoveryHint()}`,
        cause ? { cause } : undefined,
      );
    try {
      assertSession();
      const collection = globalThis.game.actors;
      if (typeof collection?.has !== 'function') throw new Error('the actor collection is unavailable');
      let target = actor;
      if (!target && typeof collection.get !== 'function') {
        throw new Error('the actor collection cannot be read');
      }
      target ??= collection.get?.(id) ?? null;
      if (target) {
        const deleted = await target.delete();
        if (!deleted) throw new Error('Foundry refused to delete it');
        const current = globalThis.game.actors;
        if (typeof current?.has !== 'function') {
          throw new Error('the actor collection is unavailable after delete');
        }
        if (current.has(id)) throw new Error('it is still present after delete');
      }
    } catch (error) {
      throw failure(error?.message ?? error, error);
    }
    if (!recorded) return;
    try {
      assertSession();
      const currentStorage = fixtureStorage();
      const stored = readFixtureRecord(currentStorage);
      if (stored === null) return;
      if (
        !stored ||
        stored.version !== 1 ||
        stored.world !== WORLD ||
        stored.system !== SYSTEM ||
        !Array.isArray(stored.actors) ||
        !stored.actors.includes(id)
      ) {
        throw new Error(`the record no longer lists actor ${id}`);
      }
      const remaining = stored.actors.filter((actorId) => actorId !== id);
      recordedIds = recordedIds.filter((actorId) => actorId !== id);
      if (remaining.length) {
        currentStorage.setItem(FIXTURES_KEY, JSON.stringify({ ...stored, actors: remaining }));
      } else {
        currentStorage.removeItem(FIXTURES_KEY);
      }
    } catch (error) {
      throw new Error(
        `Removed QA fixture actor ${id} (${name}) but could not clear its record in localStorage['${FIXTURES_KEY}']: ` +
          `${error?.message ?? error}. The record was left unchanged for manual recovery.`,
        { cause: error },
      );
    }
  }

  async function create({ name, type }, onId = () => {}) {
    const fixture = { id: globalThis.foundry.utils.randomID(), name, actor: null, recorded: false };
    defer(() => remove(fixture));
    assertSession();
    if (!recordedIds.length) assertNoFixtures(storage);
    record([...recordedIds, fixture.id]);
    fixture.recorded = true;
    onId(fixture.id);
    fixture.actor = await globalThis.Actor.create(
      { _id: fixture.id, name, type },
      { renderSheet: false, keepId: true },
    );
    if (!fixture.actor) throw new Error('The fixture actor was not created');
    if (fixture.actor.id !== fixture.id) {
      assertSession();
      record(recordedIds.map((id) => (id === fixture.id ? fixture.actor.id : id)));
      fixture.id = fixture.actor.id;
      onId(fixture.id);
    }
    assertSession();
    return fixture.actor;
  }

  return { create };
}
