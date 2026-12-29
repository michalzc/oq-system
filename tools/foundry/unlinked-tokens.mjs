// Unlinked tokens for the `start-dev test` suites.

/**
 * The actors of new unlinked tokens of one actor, on a temporary scene removed at the end of the suite. The scene is
 * not in the fixture record: after a reload in the middle of the suite, delete it by hand.
 * @param {{defer: Function, note: Function}} context the suite's context
 * @param {Actor} actor
 * @param {string[]} names one token each; names other than the actor's
 */
export async function unlinkedActors({ defer, note }, actor, names) {
  const scene = await globalThis.foundry.documents.Scene.implementation.create({
    name: `QA scene of ${actor.name}`,
    active: false,
    navigation: false,
  });
  defer(() => scene.delete());
  note(`scene of ${names.join(', ')}`, { sceneId: scene.id });
  const tokens = [];
  for (const name of names) {
    const token = await actor.getTokenDocument({ name, x: 0, y: 0, actorLink: false }, { parent: scene });
    tokens.push(...(await scene.createEmbeddedDocuments('Token', [token.toObject()])));
  }
  return tokens.map((token) => token.actor);
}

/**
 * Leaves an unlinked token's items as a page load does: their sources are copies of the entries in the token's delta,
 * not the same objects (`docs/foundry-v14-notes.md`, Unlinked tokens). Call it before each operation under test, since
 * an operation on an item links them again.
 */
export function unlinkSources(actor) {
  const sources = actor.token.delta._source.items;
  sources.splice(0, sources.length, ...globalThis.foundry.utils.deepClone(sources));
}
