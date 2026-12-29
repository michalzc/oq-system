/**
 * What the effects list and the effect editor show of an effect, and what the editor saves.
 *
 * Pure logic over plain effect data: no Foundry calls, so it is tested in plain Node. An effect is read as its plain
 * fields: `name`, `img`, `disabled`, `description` (the rules text), `statuses` and `system` (`sourceName`, `changes`).
 * Effect documents and their `toObject()` copies both fit.
 */

import {
  SKILL_SELECTORS,
  EFFECT_TARGETS,
  ACTOR_TARGETS,
  isManagedChange,
  isPassive,
  eligibleStates,
  changeSelector,
  isChosen,
  passiveInactiveReason,
  roleTransfer,
  withSelector,
  withCondition,
  withMinimum,
} from './effect-vocabulary.js';

function displayValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * The sentence the editor shows about an effect's role. A passive of an item without states, such as a special ability,
 * has no eligible states to mention: only its switch turns it off.
 * @param {object} effect plain effect data with a role
 * @param {string} [itemType] the type of the item bearing it
 * @returns {string} localization key
 */
export function roleHint(effect, itemType) {
  const key =
    isPassive(effect) && eligibleStates(effect, itemType) === undefined ? 'ownerWhileEnabled' : effect.system.role;
  return `OQ.Effects.RoleHint.${key}`;
}

/**
 * What the effects list and the effect editor show for one effect.
 * @param {object} effect plain effect data
 * @param {readonly string[]} [targets] the targets the effect may name, from `effectTargets`; actor targets by default
 * @param {object} [owner]
 * @param {Array<{id: string, name: string, slug?: string}>} [owner.skills] the skills of the actor owning the effect,
 *   against which named and standard skill selectors are resolved; without them no target is reported missing
 * @param {{type: string, system: object}} [owner.item] the item bearing the effect, whose state a passive depends on
 * @returns {{name: string, img: string, sourceName: string, rulesText: string,
 *   state: 'enabled'|'disabled'|'ineligible'|'missingTarget'|'noSkillChosen', enabled: boolean,
 *   inactiveReason?: 'disabled'|'ineligible',
 *   changes: Array<{target: string, type: string, value: number|string, selector?: object, conditional?: true,
 *   condition?: string, skillName?: string, missingTarget?: true, noSkillChosen?: true}>,
 *   otherChanges: Array<{key: string, type: string, value: string}>}} a change bound to a skill the owner has gets its
 *   `skillName`; one bound to a skill the owner no longer has is marked `missingTarget`, one bound to none yet
 *   `noSkillChosen`. The effect takes the first of these states, enabled or not: it contributes nothing to those
 *   tests until repaired. `ineligible` is a passive that is switched on while its item is in no eligible state.
 *   `inactiveReason` says why the whole effect works for nobody, also when `state` tells of an unbound change
 */
export function effectListEntry(effect, targets = ACTOR_TARGETS, { skills, item } = {}) {
  const changes = effect.system?.changes ?? [];
  const role = effect.system?.role;
  const managed = (change) => isManagedChange(change, targets);
  const enabled = !effect.disabled;
  const entryChanges = changes
    .filter(managed)
    .map((change) =>
      withSkillTarget(
        change,
        skills,
        withPerMagnitude(
          change,
          withCondition(
            change,
            withSelector(
              change,
              withMinimum(change, { target: change.target, type: change.type, value: change.value }),
              role,
            ),
          ),
        ),
        role,
      ),
    );
  const unboundState = ['missingTarget', 'noSkillChosen'].find((state) => entryChanges.some((change) => change[state]));
  const inactiveReason = enabled ? item && passiveInactiveReason(effect, item) : 'disabled';
  return {
    name: effect.name,
    img: effect.img,
    sourceName: effect.system?.sourceName ?? '',
    rulesText: effect.description ?? '',
    state: unboundState ?? inactiveReason ?? 'enabled',
    enabled,
    ...(inactiveReason && { inactiveReason }),
    changes: entryChanges,
    // Made by a macro or module (keeping core behaviour), or naming a target this version does not know.
    otherChanges: changes
      .filter((change) => !managed(change))
      .map(({ key, target, type, value }) => ({ key: key || target, type, value: displayValue(value) })),
  };
}

/**
 * The changes an effect editor saves: the stored changes it does not manage, exactly as stored, followed by the edited
 * OpenQuest changes.
 * @param {object[]} storedChanges the effect's stored changes
 * @param {Array<{target: string, type: string, value: number|string|null, minimum?: *, selector?: object,
 *   conditional?: boolean, condition?: string, perMagnitude?: boolean}>} edited the OpenQuest changes from the editor;
 *   an operation the target does not allow becomes its first one, without a value;
 *   a damage term is saved as typed, trimmed; `perMagnitude` is kept only when set, `selector` only on targets that
 *   take one and when a skill is chosen, `conditional` only when set on such a target, and `condition` only with it
 * @param {readonly string[]} [targets] the targets the effect may name, from `effectTargets`; actor targets by default
 * @param {string} [role] the effect's item role, whose selector restrictions apply
 * @returns {object[]}
 */
export function effectChangesToSave(storedChanges, edited, targets = ACTOR_TARGETS, role) {
  return [
    ...storedChanges.filter((change) => !isManagedChange(change, targets)),
    ...edited.map(({ target, type, value, minimum, selector, conditional, condition, perMagnitude }) => ({
      key: '',
      ...withPerMagnitude(
        { perMagnitude },
        withCondition(
          { target, conditional, condition },
          withSelector(
            { target, selector },
            withMinimum({ target, minimum }, savedOperation(target, type, value)),
            role,
          ),
        ),
      ),
      phase: 'initial',
    })),
  ];
}

/**
 * What the editor's Conditions field shows: the conditions to choose from and the effect's other stored statuses.
 * @param {readonly object[]} palette the condition palette
 * @param {object} effect plain effect data with its `statuses`
 * @returns {{choices: Array<{id: string, label: string, rulesSummary: string, img: string, selected: boolean}>,
 *   otherStatuses: string[]}|undefined} `choices` are in palette order, with localization keys; `otherStatuses` are
 *   the stored IDs outside the palette. Undefined for an effect whose role keeps it on its item: it marks no creature
 */
export function conditionsField(palette, effect) {
  if (roleTransfer(effect) === false) return undefined;
  const statuses = [...(effect.statuses ?? [])];
  return {
    choices: palette.map(({ id, name, description, img }) => ({
      id,
      label: name,
      rulesSummary: description,
      img,
      selected: statuses.includes(id),
    })),
    otherStatuses: statuses.filter((status) => !palette.some(({ id }) => id === status)),
  };
}

/**
 * The statuses an effect editor saves. Those that stay keep their stored order, so an untouched field changes nothing.
 * @param {readonly object[]} palette the condition palette
 * @param {string[]} storedStatuses the effect's stored statuses; those outside the palette are kept
 * @param {string[]} selected the IDs of the conditions selected in the editor
 * @param {string} [removed] a stored status outside the palette to remove
 * @returns {string[]}
 */
export function statusesToSave(palette, storedStatuses, selected, removed) {
  const paletteIds = palette.map(({ id }) => id);
  return [
    ...storedStatuses.filter((id) => (paletteIds.includes(id) ? selected.includes(id) : id !== removed)),
    ...paletteIds.filter((id) => selected.includes(id) && !storedStatuses.includes(id)),
  ];
}

/** The operation and value saved for an edited change: a row given another target may still hold the old target's. */
function savedOperation(target, type, value) {
  const { types, kind } = EFFECT_TARGETS[target];
  if (!types.includes(type)) return { target, type: types[0], value: kind.blank };
  return { target, type, value: kind.toSaved(value) };
}

/**
 * The values among the edited changes that their target's kind refuses to save: damage terms neither blank nor readable
 * by `damageTerm`.
 * @param {Array<{target: string, value: *}>} edited
 * @returns {string[]} as typed, trimmed
 */
export function unreadableDamageTerms(edited) {
  return edited.flatMap(({ target, value }) => {
    const kind = EFFECT_TARGETS[target]?.kind;
    return !kind || kind.canSave(value) ? [] : [kind.toSaved(value)];
  });
}

/**
 * The given fields of a change, plus, for a change bound to a named or standard skill, that skill's name among the
 * owner's skills, or the mark of a missing target; and, for any change whose selector has no skill, group or
 * characteristic chosen yet, the mark of that. Unchanged without the owner's skills.
 */
function withSkillTarget(change, skills, fields, role) {
  if (!skills || !(EFFECT_TARGETS[change.target]?.selectors?.length > 0)) return fields;
  const selector = changeSelector(change, role);
  if (!selector || !isChosen(selector)) return { ...fields, noSkillChosen: true };
  const { skillKey } = SKILL_SELECTORS[selector.type];
  if (!skillKey) return fields;
  const skill = skills.find((candidate) => candidate[skillKey] === selector.value);
  return skill ? { ...fields, skillName: skill.name } : { ...fields, missingTarget: true };
}

/** The given fields of a change, plus its per-magnitude mark, if set (spell templates only). */
function withPerMagnitude(change, fields) {
  return change.perMagnitude ? { ...fields, perMagnitude: true } : fields;
}
