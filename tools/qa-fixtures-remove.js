// Chrome DevTools evaluate_script, function mode. Removes what qa-fixtures-create.js created, also after a reload.
async () => {
  const KEY = 'oq-qa-fixtures';
  const stored = localStorage.getItem(KEY);
  if (!stored) return 'No fixtures recorded';
  const ids = JSON.parse(stored);

  if (canvas.scene?.id === ids.scene) await game.scenes.get(ids.previousScene)?.view();
  await game.combats.get(ids.combat)?.delete();
  await game.scenes.get(ids.scene)?.delete();
  await Actor.deleteDocuments(ids.actors.filter((id) => game.actors.has(id)));
  await game.combats.get(ids.previousCombat)?.activate();

  const left = [
    game.combats.get(ids.combat),
    game.scenes.get(ids.scene),
    ...ids.actors.map((id) => game.actors.get(id)),
  ];
  if (left.some(Boolean)) throw new Error('Some fixtures were not removed; their IDs stay recorded');
  localStorage.removeItem(KEY);
  return 'Removed';
};
