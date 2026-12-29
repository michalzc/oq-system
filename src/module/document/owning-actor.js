/**
 * The actor whose own effects or items a parent holds: the parent itself or, for an unlinked token, the synthetic actor
 * of the ActorDelta that core works on. Undefined for an item.
 * @param {Document} [parent]
 * @returns {OQBaseActor|undefined}
 */
export function owningActor(parent) {
  const actor = parent?.documentName === 'ActorDelta' ? parent.syntheticActor : parent;
  return actor?.documentName === 'Actor' ? actor : undefined;
}

/**
 * After an operation on an actor's items, its own effects or the effects of its items, the client that made it moves
 * current HP and MP with their maximums, in at most one update. The operation callbacks of the item and effect classes
 * call it: core awaits them, so whoever awaits the operation finds the points already moved.
 * @param {{parent: Document}} operation
 * @param {User} user who made the operation
 */
export async function followMaximums({ parent }, user) {
  if (!user?.isSelf) return;
  await owningActor(parent?.documentName === 'Item' ? parent.parent : parent)?.followMaximums();
}
