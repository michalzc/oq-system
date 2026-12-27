// Chrome DevTools evaluate_script, function mode. Removes what qa-fixtures-create.js created, also after a reload.
async () => {
  const WORLD = 'oq-dev';
  const SYSTEM = 'oq';
  const KEY = `oq-qa-fixtures:${WORLD}:${SYSTEM}`;
  if (
    !game?.ready ||
    game.release?.generation !== 14 ||
    game.world?.id !== WORLD ||
    game.system?.id !== SYSTEM ||
    game.user?.isGM !== true
  ) {
    throw new Error('Requires a ready Foundry 14 GM in oq-dev using the oq system');
  }

  const stored = localStorage.getItem(KEY);
  if (!stored) return 'No fixtures recorded';
  let ids;
  try {
    ids = JSON.parse(stored);
  } catch {
    throw new Error('Recorded fixtures are not valid JSON; they were left unchanged');
  }
  const isId = (value) => typeof value === 'string' && value.length > 0;
  const isOptionalId = (value) => value === null || value === undefined || isId(value);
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
    Array.isArray(ids.actors) &&
    ids.actors.every(isId) &&
    ids.tokens &&
    typeof ids.tokens === 'object' &&
    !Array.isArray(ids.tokens) &&
    Object.values(ids.tokens).every(isId);
  if (!valid) {
    throw new Error('Recorded fixtures are invalid or not for oq-dev using the oq system; they were left unchanged');
  }

  const save = () => localStorage.setItem(KEY, JSON.stringify(ids));
  const errors = [];
  const describe = (error) => (error?.message ? error.message : String(error));

  // Restore the previous scene before deleting the fixture scene if it is the one in view.
  if (canvas.scene?.id === ids.scene) {
    try {
      await game.scenes.get(ids.previousScene)?.view();
    } catch (error) {
      errors.push('restore previous scene: ' + describe(error));
    }
  }

  if (ids.combat !== undefined) {
    const combat = game.combats.get(ids.combat);
    if (combat) {
      try {
        await combat.delete();
      } catch (error) {
        errors.push('delete combat ' + ids.combat + ': ' + describe(error));
      }
    }
    if (!game.combats.has(ids.combat)) {
      delete ids.combat;
      save();
    }
  }

  if (ids.scene !== undefined) {
    const scene = game.scenes.get(ids.scene);
    if (scene) {
      try {
        await scene.delete();
      } catch (error) {
        errors.push('delete scene ' + ids.scene + ': ' + describe(error));
      }
    }
    if (!game.scenes.has(ids.scene)) {
      delete ids.scene;
      ids.tokens = {};
      save();
    }
  }

  for (const id of [...ids.actors]) {
    const actor = game.actors.get(id);
    if (actor) {
      try {
        await actor.delete();
      } catch (error) {
        errors.push('delete actor ' + id + ': ' + describe(error));
      }
    }
    if (!game.actors.has(id)) {
      ids.actors = ids.actors.filter((actorId) => actorId !== id);
      save();
    }
  }

  try {
    await game.combats.get(ids.previousCombat)?.activate();
  } catch (error) {
    errors.push('restore previous combat: ' + describe(error));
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
    throw new Error('Fixture cleanup failed: ' + errors.join('; ') + '. Remaining IDs stay recorded for retry');
  }
  localStorage.removeItem(KEY);
  return 'Removed';
};
