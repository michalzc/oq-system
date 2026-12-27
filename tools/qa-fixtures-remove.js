// Chrome DevTools evaluate_script, function mode. Removes what qa-fixtures-create.js created, also after a reload.
async () => {
  const WORLD = 'oq-dev';
  const SYSTEM = 'oq';
  const KEY = `oq-qa-fixtures:${WORLD}:${SYSTEM}`;
  const assertSession = () => {
    if (
      !game?.ready ||
      game.release?.generation !== 14 ||
      game.world?.id !== WORLD ||
      game.system?.id !== SYSTEM ||
      game.user?.isGM !== true
    ) {
      throw new Error('Requires a ready Foundry 14 GM in oq-dev using the oq system');
    }
  };
  assertSession();

  const stored = localStorage.getItem(KEY);
  if (stored === null) return 'No fixtures recorded';
  let ids;
  try {
    ids = JSON.parse(stored);
  } catch {
    throw new Error('Recorded fixtures are not valid JSON; they were left unchanged');
  }
  const isId = (value) => typeof value === 'string' && value.length > 0;
  const isOptionalId = (value) => value === null || value === undefined || isId(value);
  const isOptionalBoolean = (value) => value === undefined || typeof value === 'boolean';
  const valid =
    ids &&
    typeof ids === 'object' &&
    !Array.isArray(ids) &&
    ids.version === 1 &&
    ids.world === WORLD &&
    ids.system === SYSTEM &&
    isOptionalId(ids.scene) &&
    isOptionalId(ids.combat) &&
    isOptionalId(ids.previousScene) &&
    isOptionalId(ids.previousCombat) &&
    isOptionalBoolean(ids.pendingSceneRestore) &&
    isOptionalBoolean(ids.pendingCombatRestore) &&
    Array.isArray(ids.actors) &&
    ids.actors.every(isId) &&
    ids.tokens &&
    typeof ids.tokens === 'object' &&
    !Array.isArray(ids.tokens) &&
    Object.values(ids.tokens).every(isId);
  if (!valid) {
    throw new Error('Recorded fixtures are invalid or not for oq-dev using the oq system; they were left unchanged');
  }

  const errors = [];
  const describe = (error) => (error?.message ? error.message : String(error));
  const save = () => {
    assertSession();
    localStorage.setItem(KEY, JSON.stringify(ids));
  };
  async function removeDocument(label, id, collection, clear) {
    const document = collection.get(id);
    if (document) {
      assertSession();
      try {
        await document.delete();
      } catch (error) {
        errors.push('delete ' + label + ' ' + id + ': ' + describe(error));
      }
    }
    if (!collection.has(id)) {
      clear();
      save();
    }
  }

  // Restore the previous scene before deleting the fixture scene if it is in view, or finish a failed restore.
  const sceneRestoreNeeded =
    ids.pendingSceneRestore ||
    (ids.scene !== undefined &&
      canvas.scene?.id === ids.scene &&
      ids.previousScene !== undefined &&
      ids.previousScene !== null);
  if (sceneRestoreNeeded) {
    let restored = true;
    if (ids.previousScene && canvas.scene?.id !== ids.previousScene) {
      const previous = game.scenes.get(ids.previousScene);
      if (previous) {
        assertSession();
        try {
          await previous.view();
        } catch (error) {
          restored = false;
          errors.push('restore previous scene: ' + describe(error));
        }
      }
    }
    if (restored) {
      if (ids.pendingSceneRestore) {
        delete ids.pendingSceneRestore;
        save();
      }
    } else {
      ids.pendingSceneRestore = true;
      save();
    }
  }

  // Only restore the previous combat when the fixture combat displaced it.
  if (
    ids.combat !== undefined &&
    game.combat?.id === ids.combat &&
    ids.previousCombat &&
    ids.previousCombat !== ids.combat
  ) {
    ids.pendingCombatRestore = true;
  }

  if (ids.combat !== undefined) {
    await removeDocument('combat', ids.combat, game.combats, () => {
      delete ids.combat;
    });
  }
  if (ids.scene !== undefined) {
    await removeDocument('scene', ids.scene, game.scenes, () => {
      delete ids.scene;
      ids.tokens = {};
    });
  }
  for (const id of [...ids.actors]) {
    await removeDocument('actor', id, game.actors, () => {
      ids.actors = ids.actors.filter((actorId) => actorId !== id);
    });
  }

  if (ids.pendingCombatRestore) {
    let restored = true;
    if (ids.previousCombat && game.combat?.id !== ids.previousCombat) {
      const previous = game.combats.get(ids.previousCombat);
      if (previous) {
        assertSession();
        try {
          await previous.activate();
        } catch (error) {
          restored = false;
          errors.push('restore previous combat: ' + describe(error));
        }
      }
    }
    if (restored) {
      delete ids.pendingCombatRestore;
      save();
    } else {
      save();
    }
  }

  const left = [
    ids.combat !== undefined && game.combats.has(ids.combat) ? 'combat ' + ids.combat : null,
    ids.scene !== undefined && game.scenes.has(ids.scene) ? 'scene ' + ids.scene : null,
    ...ids.actors.filter((id) => game.actors.has(id)).map((id) => 'actor ' + id),
  ].filter(Boolean);
  if (left.length > 0) {
    errors.push('not removed: ' + left.join(', '));
  }
  if (errors.length > 0) {
    save();
    throw new Error('Fixture cleanup failed: ' + errors.join('; ') + '. The record is kept for retry');
  }
  assertSession();
  localStorage.removeItem(KEY);
  return 'Removed';
};
