import { attributeContribution } from './effect-contributions.js';

/** The actor sheet and declaration tracker use the same rollable actions. */
export function getInitiativeItems(actor) {
  const { skill, specialAbility } = CONFIG.OQ.ItemConfig.itemTypes;
  return actor?.items.filter((item) => [skill, specialAbility].includes(item.type) && item.system.formula) ?? [];
}

export function getInitiativeOptions(actor) {
  return Object.fromEntries(
    getInitiativeItems(actor).map((item) => {
      const value = item.getRollValues()?.value;
      return [item.id, value == null ? item.name : `${item.name} (${value})`];
    }),
  );
}

/**
 * The combat order of the declared item: its prepared value plus the actor's combat order effects (Coordination), as
 * `attributeContribution` combines them. Skill test modifiers and multipliers never reach it. Undefined without a
 * declared item.
 * @returns {ReturnType<typeof attributeContribution>|undefined}
 */
export function declaredOrder(actor) {
  const reference = actor?.system.attributes?.initiative?.reference;
  const item = getInitiativeItems(actor).find((item) => item.id === reference);
  if (!item) return undefined;
  return attributeContribution('combatOrder', item.getRollValues()?.value ?? 0, actor.effectChanges ?? []);
}

/** Read prepared roll values and combat order effects, never a dice roll or the skill's roll modifier. */
export function getDeclaration(actor) {
  const { reference = '', mod = 0 } = actor?.system.attributes?.initiative ?? {};
  const item = getInitiativeItems(actor).find((item) => item.id === reference);
  const value = declaredOrder(actor)?.value ?? 0;
  return { reference: item?.id ?? '', name: item?.name ?? '', mod: actor ? mod : 0, total: actor ? value + mod : 0 };
}
