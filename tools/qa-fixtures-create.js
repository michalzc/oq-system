// Chrome DevTools evaluate_script, function mode. Run against a ready oq-dev tab; remove with qa-fixtures-remove.js.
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
  // The rule of isStaleRecord in tools/foundry/fixture-actors.mjs, which this script cannot import: a record is cleared
  // only when nothing it names exists any more. One that is not fully understood counts as live.
  const isStale = (stored) => {
    let record;
    try {
      record = JSON.parse(stored);
    } catch {
      return false;
    }
    return (
      record?.version === 1 &&
      record.world === WORLD &&
      record.system === SYSTEM &&
      !record.pendingSceneRestore &&
      !record.pendingCombatRestore &&
      Array.isArray(record.actors) &&
      record.actors.every((id) => !game.actors.has(id)) &&
      !(record.scene && game.scenes.has(record.scene)) &&
      !(record.combat && game.combats.has(record.combat))
    );
  };
  if (isStale(localStorage.getItem(KEY))) localStorage.removeItem(KEY);
  if (localStorage.getItem(KEY) !== null) {
    throw new Error('Fixtures exist already: run qa-fixtures-remove.js first');
  }

  // Saved after every document, so that a failure halfway can still be cleaned up.
  const ids = {
    version: 1,
    world: WORLD,
    system: SYSTEM,
    previousScene: canvas.scene?.id ?? null,
    previousCombat: game.combat?.id ?? null,
    actors: [],
    tokens: {},
  };
  const save = () => {
    assertSession();
    localStorage.setItem(KEY, JSON.stringify(ids));
  };

  assertSession();
  const scene = await foundry.documents.Scene.implementation.create({
    name: 'QA fixtures',
    width: 2000,
    height: 2000,
    grid: { size: 100 },
  });
  ids.scene = scene.id;
  save();

  // Two tokens of each unlinked actor, to see that a change to one leaves the other alone. Token names differ from the
  // actors', or Foundry would lose effects created in a batch (docs/foundry-v14-notes.md, Unlinked tokens).
  const kinds = [
    { type: 'character', actorLink: true, tokens: ['characterLinked'] },
    { type: 'character', actorLink: false, tokens: ['characterUnlinked', 'characterUnlinkedOther'] },
    { type: 'npc', actorLink: true, tokens: ['npcLinked'] },
    { type: 'npc', actorLink: false, tokens: ['npcUnlinked', 'npcUnlinkedOther'] },
  ];
  // Average characteristics with full points, so that tests and casts work at once.
  const stats = {
    characteristics: Object.fromEntries(
      ['str', 'con', 'dex', 'siz', 'int', 'pow', 'cha'].map((key) => [key, { base: 12 }]),
    ),
    attributes: { hp: { value: 12 }, mp: { value: 12 } },
  };
  for (const [column, { type, actorLink, tokens }] of kinds.entries()) {
    const name = `QA ${type} ${actorLink ? 'linked' : 'unlinked'}`;
    assertSession();
    const actor = await Actor.create(
      { name, type, prototypeToken: { actorLink }, system: structuredClone(stats) },
      { renderSheet: false },
    );
    ids.actors.push(actor.id);
    save();
    for (const [row, key] of tokens.entries()) {
      const position = { x: 400 + column * 300, y: 400 + row * 300, name: `QA ${key}` };
      const token = await actor.getTokenDocument(position);
      assertSession();
      const [created] = await scene.createEmbeddedDocuments('Token', [token.toObject()]);
      ids.tokens[key] = created.id;
      save();
    }
  }

  assertSession();
  const combat = await Combat.create({ scene: scene.id });
  ids.combat = combat.id;
  save();
  const combatants = scene.tokens.map((token) => ({ tokenId: token.id, sceneId: scene.id, actorId: token.actorId }));
  assertSession();
  await combat.createEmbeddedDocuments('Combatant', combatants);
  assertSession();
  await combat.activate();
  assertSession();
  await scene.view();
  return ids;
};
