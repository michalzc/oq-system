/**
 * Pure effect logic over plain effect data: no Foundry calls, so it is tested in plain Node.
 *
 * An effect is read as its plain fields: `name`, `img`, `disabled`, `description` (the rules text) and `system`
 * (`sourceName`, `changes`). Effect documents and their `toObject()` copies both fit.
 */

import { hpNormalMaximum, mpNormalMaximum } from './resource-points.js';
import { isMaster } from './roll.js';
import { minMaxValue, withoutNoise } from './utils.js';

/** The characteristics, in sheet order. Each is a change target of its own. */
export const CHARACTERISTICS = Object.freeze(['str', 'con', 'dex', 'siz', 'int', 'pow', 'cha']);

/**
 * The skill groups a group selector may name, as skills store them in `system.type`. Custom skills share one stored
 * group whatever their group name, so they are not offered.
 */
export const SKILL_GROUPS = Object.freeze(['resistance', 'combat', 'knowledge', 'practical', 'magic']);

/**
 * The SRD basic skills a standard-skill selector may name, by their name slug. Kept aligned with the basic-skills
 * pack; the editor offers them as a fixed list.
 */
export const STANDARD_SKILLS = Object.freeze([
  Object.freeze({ slug: 'athletics', name: 'Athletics' }),
  Object.freeze({ slug: 'close-combat', name: 'Close Combat' }),
  Object.freeze({ slug: 'craft', name: 'Craft' }),
  Object.freeze({ slug: 'culture-other', name: 'Culture (Other)' }),
  Object.freeze({ slug: 'culture-own', name: 'Culture (Own)' }),
  Object.freeze({ slug: 'deception', name: 'Deception' }),
  Object.freeze({ slug: 'dodge', name: 'Dodge' }),
  Object.freeze({ slug: 'driving', name: 'Driving' }),
  Object.freeze({ slug: 'engineering', name: 'Engineering' }),
  Object.freeze({ slug: 'healing', name: 'Healing' }),
  Object.freeze({ slug: 'influence', name: 'Influence' }),
  Object.freeze({ slug: 'language-other', name: 'Language (Other)' }),
  Object.freeze({ slug: 'language-own', name: 'Language (Own)' }),
  Object.freeze({ slug: 'lore-area-of-knowledge', name: 'Lore (Area of Knowledge)' }),
  Object.freeze({ slug: 'mechanisms', name: 'Mechanisms' }),
  Object.freeze({ slug: 'natural-lore', name: 'Natural Lore' }),
  Object.freeze({ slug: 'perception', name: 'Perception' }),
  Object.freeze({ slug: 'performance', name: 'Performance' }),
  Object.freeze({ slug: 'persistence', name: 'Persistence' }),
  Object.freeze({ slug: 'personal-magic-casting', name: 'Personal Magic Casting' }),
  Object.freeze({ slug: 'ranged-combat', name: 'Ranged Combat' }),
  Object.freeze({ slug: 'religion-other', name: 'Religion (Other)' }),
  Object.freeze({ slug: 'religion-own', name: 'Religion (Own)' }),
  Object.freeze({ slug: 'resilience', name: 'Resilience' }),
  Object.freeze({ slug: 'riding', name: 'Riding' }),
  Object.freeze({ slug: 'sailing', name: 'Sailing' }),
  Object.freeze({ slug: 'shamanism', name: 'Shamanism' }),
  Object.freeze({ slug: 'sorcery-casting', name: 'Sorcery Casting' }),
  Object.freeze({ slug: 'streetwise', name: 'Streetwise' }),
  Object.freeze({ slug: 'trade', name: 'Trade' }),
  Object.freeze({ slug: 'unarmed-combat', name: 'Unarmed Combat' }),
]);

/**
 * The selectors of skill test changes, by type, in the order the editor offers them.
 * @type {Readonly<Object<string, SkillSelector>>}
 *
 * @typedef {object} SkillSelector
 * @property {string} label localization key of the type
 * @property {(value: string, test: EffectTest) => boolean} matches whether a selector with the value applies to a test
 * @property {string} [valueLabel] localization key naming what is chosen; absent when the type takes no value
 * @property {string} [choose] localization key of the blank option shown while nothing is chosen
 * @property {Array<{value: string, label: string}>} [options] the values to choose from, with localization keys; absent
 *   when they are the owner's skills
 * @property {'id'|'slug'} [skillKey] the field of a skill the value names. Such a value is kept when it names nothing
 *   known, and the owner may be missing the skill; any other unknown value counts as nothing chosen
 * @property {string} [missing] localization key of the option that keeps a value naming nothing known
 */
export const SKILL_SELECTORS = Object.freeze({
  // One skill item. Binds by item ID, so a change whose skill was deleted applies to no test, not even of a same-named
  // skill added later.
  skill: Object.freeze({
    label: 'OQ.Effects.Selectors.skill',
    valueLabel: 'OQ.Effects.Skill',
    choose: 'OQ.Effects.ChooseSkill',
    missing: 'OQ.Effects.MissingSkillOption',
    skillKey: 'id',
    matches: (value, test) => Boolean(test.id) && value === test.id,
  }),
  // A standard skill by its name slug, so it works on any recipient whose skill has that slug.
  standard: Object.freeze({
    label: 'OQ.Effects.Selectors.standard',
    valueLabel: 'OQ.Effects.StandardSkill',
    choose: 'OQ.Effects.ChooseStandardSkill',
    missing: 'OQ.Effects.MissingStandardSkillOption',
    skillKey: 'slug',
    options: STANDARD_SKILLS.map(({ slug }) => ({ value: slug, label: `OQ.Effects.StandardSkills.${slug}` })),
    matches: (value, test) => Boolean(test.slug) && value === test.slug,
  }),
  group: Object.freeze({
    label: 'OQ.Effects.Selectors.group',
    valueLabel: 'OQ.Effects.SkillGroup',
    choose: 'OQ.Effects.ChooseGroup',
    options: SKILL_GROUPS.map((group) => ({ value: group, label: `OQ.SkillTypes.${group}` })),
    matches: (value, test) => Boolean(test.group) && value === test.group,
  }),
  // Tests whose own formula references the characteristic directly, those of rolled special abilities included.
  characteristic: Object.freeze({
    label: 'OQ.Effects.Selectors.characteristic',
    valueLabel: 'OQ.Effects.Characteristic',
    choose: 'OQ.Effects.ChooseCharacteristic',
    options: CHARACTERISTICS.map((key) => ({ value: key, label: `OQ.Labels.CharacteristicsNames.${key}.label` })),
    matches: (value, test) => referencedCharacteristics(test.formula).includes(value),
  }),
  // Every test, those of rolled special abilities included.
  all: Object.freeze({ label: 'OQ.Effects.Selectors.all', matches: () => true }),
});

/** The types of `SKILL_SELECTORS`. */
export const SKILL_TEST_SELECTORS = Object.freeze(Object.keys(SKILL_SELECTORS));

/** The selectors spell templates may use: a template belongs to its recipient, never to a skill item of the caster. */
export const TEMPLATE_SKILL_TEST_SELECTORS = Object.freeze(SKILL_TEST_SELECTORS.filter((type) => type !== 'skill'));

/**
 * The curated change vocabulary: every target an OpenQuest change may name, with the operations it allows, whether a
 * multiplied value rounds down and whether a change may carry a minimum. Later chunks add targets here; the effect
 * editor offers only these.
 */
export const EFFECT_TARGETS = Object.freeze({
  ap: { label: 'OQ.Effects.Targets.ap', types: ['add', 'multiply', 'override'], roundsDown: true },
  // The SRD states no rounding for movement, so a multiplied rate keeps its fraction.
  mr: { label: 'OQ.Effects.Targets.mr', types: ['add', 'multiply', 'override'], allowsMinimum: true },
  // Diminish: "a characteristic may not go below 1 through use of this spell".
  ...Object.fromEntries(
    CHARACTERISTICS.map((key) => [
      key,
      {
        label: `OQ.Labels.CharacteristicsNames.${key}.label`,
        types: ['add', 'multiply', 'override'],
        roundsDown: true,
        allowsMinimum: true,
      },
    ]),
  ),
  // Added to the maximum worked out from CON and SIZ (HP) or unmodified POW (MP). Current points follow the maximum
  // when such an effect starts, changes or ends (`OQBaseActor#followMaximums`).
  hpMax: { label: 'OQ.Effects.Targets.hpMax', types: ['add'] },
  mpMax: { label: 'OQ.Effects.Targets.mpMax', types: ['add'] },
  // On tests its selector matches: a flat magic modifier, of which the strongest applies (`skillTestModifier`), or a
  // multiplier of the effective skill, rounded down (`skillTestMultiplier`).
  skillTest: {
    label: 'OQ.Effects.Targets.skillTest',
    types: ['add', 'multiply'],
    roundsDown: true,
    selectors: SKILL_TEST_SELECTORS,
  },
  // Added to the declared item's value when combat order is worked out; never reached by skill test changes.
  combatOrder: { label: 'OQ.Effects.Targets.combatOrder', types: ['add'] },
  // A flat magic modifier on tests with the weapon bearing it, competing with its skill's (`weaponTestContributions`).
  weaponHit: { label: 'OQ.Effects.Targets.weaponHit', types: ['add'] },
  // A damage formula term (1D4, -1), added after the Damage Modifier: of the weapon bearing it on a "this item" effect,
  // of every weapon of the actor with a damage formula on an actor effect (`weaponDamage`).
  weaponDamage: { label: 'OQ.Effects.Targets.weaponDamage', types: ['add'], formula: true },
});

/**
 * The targets spell templates may name. A template's skill test changes name a standard skill, a skill group, a
 * characteristic or all skills, never a named skill item: a template applies to its recipient, not to the caster's
 * skill list.
 */
export const TEMPLATE_TARGETS = Object.freeze([
  'ap',
  'mr',
  ...CHARACTERISTICS,
  'hpMax',
  'mpMax',
  'combatOrder',
  'skillTest',
  'weaponDamage',
]);

/** The targets actor effects may name. */
export const ACTOR_TARGETS = TEMPLATE_TARGETS;

/**
 * The roles an item-borne effect may have, each with whether it transfers to the item's owner and the targets it may
 * name. "This item" changes only the weapon bearing it. "Apply to recipient" is a dormant template: it never counts
 * anywhere, enabled or not, until a cast places a copy of it on a recipient.
 */
export const EFFECT_ROLES = Object.freeze({
  thisItem: {
    label: 'OQ.Effects.Roles.thisItem',
    transfer: false,
    targets: Object.freeze(['weaponHit', 'weaponDamage']),
  },
  applyToRecipient: {
    label: 'OQ.Effects.Roles.applyToRecipient',
    transfer: false,
    targets: TEMPLATE_TARGETS,
    selectors: TEMPLATE_SKILL_TEST_SELECTORS,
    dormant: true,
  },
});

/**
 * Whether an effect is a dormant template, which no calculation reads.
 * @param {object} effect plain effect data or an effect document
 * @returns {boolean}
 */
export function isTemplate(effect) {
  return EFFECT_ROLES[effect.system?.role]?.dormant ?? false;
}

/**
 * The `transfer` an effect's role requires, which no other setting may change.
 * @param {object} effect plain effect data
 * @returns {boolean|undefined} undefined for an effect without a role
 */
export function roleTransfer(effect) {
  return EFFECT_ROLES[effect.system?.role]?.transfer;
}

/**
 * The targets an effect's editor offers: those of its role, or the actor targets for an actor effect. An item effect
 * without a role (stored before v0.9) is offered none; its changes keep core behaviour.
 * @param {object} effect plain effect data
 * @param {string} [parentDocumentName] `Actor` or `Item`
 * @returns {readonly string[]} keys of `EFFECT_TARGETS`
 */
export function effectTargets(effect, parentDocumentName) {
  const role = EFFECT_ROLES[effect.system?.role];
  if (role) return role.targets;
  return parentDocumentName === 'Actor' ? ACTOR_TARGETS : [];
}

/**
 * Whether a stored change is an OpenQuest change. Such changes name a `target` and are applied only by this module;
 * core key-path application skips them. Changes without a target were made by macros or modules and keep core
 * behaviour.
 * @param {object} change
 * @returns {boolean}
 */
export function isOpenQuestChange(change) {
  return Boolean(change?.target);
}

/**
 * An OpenQuest change whose target and operation the vocabulary knows, so this system can apply and edit it.
 * @param {object} change
 * @param {readonly string[]} [targets] the targets the change's effect may name; any in the vocabulary by default
 */
function isManagedChange(change, targets) {
  if (targets && !targets.includes(change?.target)) return false;
  return EFFECT_TARGETS[change?.target]?.types.includes(change.type) ?? false;
}

function isActive(effect) {
  if (isTemplate(effect)) return false;
  // Effect documents also report suppression through `active`; plain data has only `disabled`.
  return effect.active ?? !effect.disabled;
}

function displayValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * What the effects list and the effect editor show for one effect.
 * @param {object} effect plain effect data
 * @param {readonly string[]} [targets] the targets the effect may name, from `effectTargets`; actor targets by default
 * @param {object} [owner]
 * @param {Array<{id: string, name: string, slug?: string}>} [owner.skills] the skills of the actor owning the effect,
 *   against which named and standard skill selectors are resolved; without them no target is reported missing
 * @returns {{name: string, img: string, sourceName: string, rulesText: string,
 *   state: 'enabled'|'disabled'|'missingTarget'|'noSkillChosen', enabled: boolean, changes: Array<{target: string,
 *   type: string, value: number|string, selector?: object, conditional?: true, condition?: string, skillName?: string,
 *   missingTarget?: true, noSkillChosen?: true}>,
 *   otherChanges: Array<{key: string, type: string, value: string}>}} a change bound to a skill the owner has gets its
 *   `skillName`; one bound to a skill the owner no longer has is marked `missingTarget`, one bound to none yet
 *   `noSkillChosen`. The effect takes the first of these states, enabled or not: it contributes nothing to those
 *   tests until repaired
 */
export function effectListEntry(effect, targets = ACTOR_TARGETS, { skills } = {}) {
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
  return {
    name: effect.name,
    img: effect.img,
    sourceName: effect.system?.sourceName ?? '',
    rulesText: effect.description ?? '',
    state: unboundState ?? (enabled ? 'enabled' : 'disabled'),
    enabled,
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

/** The operation and value saved for an edited change: a row given another target may still hold the old target's. */
function savedOperation(target, type, value) {
  const { types, formula } = EFFECT_TARGETS[target];
  if (!types.includes(type)) return { target, type: types[0], value: formula ? '' : 0 };
  return { target, type, value: formula ? String(value ?? '').trim() : Number(value) || 0 };
}

/**
 * The damage terms among the edited changes that are neither blank nor readable by `damageTerm`, which the editor
 * refuses to save.
 * @param {Array<{target: string, value: *}>} edited
 * @returns {string[]} as typed
 */
export function unreadableDamageTerms(edited) {
  return edited
    .filter(({ target }) => EFFECT_TARGETS[target]?.formula)
    .map(({ value }) => String(value ?? '').trim())
    .filter((value) => value && !damageTerm(value));
}

/** A change that leaves its target as it is, such as a row just added in the editor. */
function changesNothing(type, value) {
  return (type === 'add' && value === 0) || (type === 'multiply' && value === 1);
}

const DAMAGE_TERM = /^[+-]?(\d*D\d+|\d+)([+-](\d*D\d+|\d+))*$/;
// Changes nothing, such as the 0 of a new row kept when its target is changed to a damage formula.
const ZERO_TERM = /^[+-]0+$/;

/**
 * A damage formula term as it is added to a damage formula: signed, without spaces, dice in capitals (`+1D4`, `-1`,
 * `+2D6+1`). Undefined for anything else, such as a blank value or a formula with references.
 * @param {*} value
 * @returns {string|undefined}
 */
export function damageTerm(value) {
  const term = String(value ?? '')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (!DAMAGE_TERM.test(term)) return undefined;
  return /^[+-]/.test(term) ? term : `+${term}`;
}

/**
 * A change's value counted once per point of magnitude. A damage term has its dice and numbers multiplied: `1D6+1` at
 * magnitude 3 is `+3D6+3`. A blank or unreadable term stays as it is.
 * @param {{target: string, value: number|string}} change
 * @param {number} magnitude
 * @returns {number|string}
 */
export function valueAtMagnitude({ target, value }, magnitude) {
  if (!EFFECT_TARGETS[target].formula) return value * magnitude;
  const multiplied = (dice, count, faces, number) =>
    faces ? `${(count === '' ? 1 : Number(count)) * magnitude}D${faces}` : `${Number(number) * magnitude}`;
  return damageTerm(value)?.replace(/(\d*)D(\d+)|(\d+)/g, multiplied) ?? value;
}

/**
 * Whether a recorded change value can be applied: a finite number, or for a damage formula target a readable term or a
 * blank one, which adds nothing.
 * @param {{target: string, value: *}} change
 * @returns {boolean}
 */
export function isReadableValue({ target, value }) {
  if (!EFFECT_TARGETS[target]?.formula) return Number.isFinite(value);
  return value === '' || damageTerm(value) !== undefined;
}

/** What a change applies: a number, or a damage term for formula targets. Undefined if it changes nothing. */
function changeValue(change) {
  if (EFFECT_TARGETS[change.target].formula) {
    const term = damageTerm(change.value);
    return ZERO_TERM.test(term) ? undefined : term;
  }
  const value = Number(change.value);
  return Number.isFinite(value) && !changesNothing(change.type, value) ? value : undefined;
}

/** The given fields of a change, plus the minimum it sets, if any. */
function withMinimum(change, fields) {
  const minimum = changeMinimum(change);
  return minimum === undefined ? fields : { ...fields, minimum };
}

/**
 * The selector types a change target may name for an effect of the given role: its target's selectors, narrowed by the
 * role's own restriction (templates never name a skill by item ID).
 * @param {string} target a key of `EFFECT_TARGETS`
 * @param {string} [role] the effect's item role, if any
 * @returns {readonly string[]}
 */
export function selectorTypes(target, role) {
  const selectors = EFFECT_TARGETS[target]?.selectors ?? [];
  const roleSelectors = EFFECT_ROLES[role]?.selectors;
  return Object.freeze(roleSelectors ? selectors.filter((type) => roleSelectors.includes(type)) : selectors);
}

/**
 * Whether changes to the target name the tests they apply to with a selector of the type, such as `skill`.
 * @param {string} target a key of `EFFECT_TARGETS`
 * @param {string} selectorType
 * @param {string} [role] the effect's item role, if any
 * @returns {boolean}
 */
export function takesSelector(target, selectorType, role) {
  return selectorTypes(target, role).includes(selectorType);
}

/**
 * The selector a change names (`SKILL_SELECTORS`), if its target takes one for the effect's role. Its value is blank
 * while nothing is chosen yet, and for a type that takes none. Undefined without a selector of a type the target takes
 * for the role.
 */
function changeSelector(change, role) {
  const { type, value } = change.selector ?? {};
  if (!takesSelector(change.target, type, role)) return undefined;
  const { valueLabel, skillKey, options } = SKILL_SELECTORS[type];
  const known = valueLabel && (skillKey || options.some((option) => option.value === value));
  return { type, value: (known && value) || '' };
}

/** Whether a selector has its value chosen, or takes none. */
function isChosen(selector) {
  return !SKILL_SELECTORS[selector.type].valueLabel || Boolean(selector.value);
}

/** The given fields of a change, plus its selector, if its target takes one and one is chosen. */
function withSelector(change, fields, role) {
  const selector = changeSelector(change, role);
  return selector ? { ...fields, selector } : fields;
}

/**
 * The given fields of a change, plus its conditional mark and condition text, if set on a target that takes selectors
 * (skill tests). Other targets are never conditional, as nobody chooses them for a roll.
 */
function withCondition(change, fields) {
  if (!change.conditional || !EFFECT_TARGETS[change.target]?.selectors) return fields;
  const condition = String(change.condition ?? '').trim();
  return { ...fields, conditional: true, ...(condition && { condition }) };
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

/** The minimum a change sets, if its target allows one. */
function changeMinimum(change) {
  const minimum = change.minimum === null || change.minimum === '' ? NaN : Number(change.minimum);
  return EFFECT_TARGETS[change.target].allowsMinimum && Number.isFinite(minimum) ? minimum : undefined;
}

/**
 * The OpenQuest changes of the active effects, each with the identity, name, source name and rules text of its
 * effect. Changes that change nothing are left out.
 * @param {Iterable<object>} effects plain effect data or effect documents
 * @param {readonly string[]} [targets] only changes naming these targets, such as `ACTOR_TARGETS`; any by default
 * @returns {Array<{effectId: string, name: string, sourceName: string, rulesText: string, target: string,
 *   type: string, value: number|string, minimum?: number, selector?: object, conditional?: true, condition?: string}>}
 *   `minimum` only when the change sets one its target allows; a `conditional` change counts only on a test for which
 *   it is chosen (`skillTestOptions`)
 */
export function activeEffectChanges(effects, targets) {
  const changes = [];
  for (const effect of effects) {
    if (!isActive(effect)) continue;
    for (const change of effect.system?.changes ?? []) {
      if (!isManagedChange(change, targets)) continue;
      const value = changeValue(change);
      if (value === undefined) continue;
      changes.push(
        withCondition(
          change,
          withSelector(
            change,
            withMinimum(change, {
              effectId: effect.id ?? effect._id,
              name: effect.name,
              sourceName: effect.system?.sourceName ?? '',
              rulesText: effect.description ?? '',
              target: change.target,
              type: change.type,
              value,
            }),
            effect.system?.role,
          ),
        ),
      );
    }
  }
  return changes;
}

/**
 * The effective value of one attribute and the effects that contributed to it. Multipliers apply to the unmodified
 * value (rounded down where the target rounds), then additions, then an override replaces the result; of several
 * overrides the highest wins. Last, the highest minimum any contributing change sets is a floor the effects cannot
 * push the value below; it never raises a value that is already lower without effects (Slow: "may not go below one
 * metre through use of this spell").
 * `needsReview` marks results a human should adjudicate: multiplied and added amounts together, or several overrides.
 * @param {string} target a key of `EFFECT_TARGETS`
 * @param {number} unmodified the value without effects
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {{value: number, unmodified: number, needsReview: boolean, minimum?: number, contributions:
 *   Array<{effectId: string, name: string, sourceName: string, type: string, value: number, minimum?: number}>}}
 *   contributions in the order they are applied; `minimum` only when a change sets one
 */
export function attributeContribution(target, unmodified, changes) {
  const ofType = (type) =>
    changes
      .filter((change) => change.target === target && change.type === type)
      .map((change) => {
        const { effectId, name, sourceName, value } = change;
        return withMinimum(change, { effectId, name, sourceName, type, value });
      });
  const multipliers = ofType('multiply');
  const additions = ofType('add');
  const overrides = ofType('override');
  // In the order they are applied.
  const contributions = [...multipliers, ...additions, ...overrides];
  const sum = (amounts) => amounts.reduce((total, { value }) => total + value, 0);

  const factor = multipliers.reduce((product, { value }) => product * value, 1);
  const multiplied = withoutNoise(unmodified * factor);
  const calculated = withoutNoise(
    (EFFECT_TARGETS[target].roundsDown ? Math.floor(multiplied) : multiplied) + sum(additions),
  );
  // Several overrides are a conflict for a human to adjudicate; the highest is used so the result is deterministic.
  const replaced = overrides.length ? Math.max(...overrides.map(({ value }) => value)) : calculated;
  const minimums = contributions.filter(({ minimum }) => minimum !== undefined).map(({ minimum }) => minimum);
  const minimum = minimums.length ? Math.max(...minimums) : undefined;
  return {
    value: minimum === undefined ? replaced : Math.max(replaced, Math.min(minimum, unmodified)),
    unmodified,
    needsReview: (multipliers.length > 0 && additions.length > 0) || overrides.length > 1,
    ...(minimum === undefined ? {} : { minimum }),
    contributions,
  };
}

/**
 * Whether a skill test change applies to a test, by its selector's rule in `SKILL_SELECTORS`.
 * @param {{selector?: {type: string, value: string}}} change
 * @param {EffectTest} test
 *
 * @typedef {object} EffectTest what effects match a test by
 * @property {string} [id] the tested skill's item ID; absent for a special ability, as are `slug` and `group`
 * @property {string} [slug] the skill's name slug
 * @property {string} [group] the skill's group
 * @property {string} [formula] the skill's or special ability's own base formula
 */
function matchesTest({ selector }, test) {
  return SKILL_SELECTORS[selector?.type]?.matches(selector.value, test) ?? false;
}

/**
 * The magic modifier of a test of one skill or special ability. Under the SRD's one-modifier rule only the strongest of
 * the matching modifiers applies, whatever their signs and independently of difficulty. When the strongest positive and
 * negative modifiers are equal and opposite, neither applies: the tie is reported for a human to resolve. Conditional
 * modifiers are left out; `withConditionalChoices` adds the chosen ones.
 * @param {EffectTest} test
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {{value: number, applied?: {effectId: string, name: string, sourceName: string, value: number},
 *   tie?: Array<{effectId: string, name: string, sourceName: string, value: number}>}} `value` is the applied
 *   modifier, 0 when none applies; `tie` lists the strongest positive and then the strongest negative modifier
 */
export function skillTestModifier(test, changes) {
  return strongestModifier(skillTestModifiers(test, changes));
}

/** What a result lists of a change or conditional choice that contributed to it. */
function toContribution({ effectId, name, sourceName, value }) {
  return { effectId, name, sourceName, value };
}

/** Whether a change counts on a test without anybody choosing it. */
function appliesUnconditionally(change, test) {
  return change.target === 'skillTest' && !change.conditional && matchesTest(change, test);
}

/** The matching unconditional flat skill test modifiers of a test; see `skillTestModifier`. */
function skillTestModifiers(test, changes) {
  return changes.filter((change) => change.type === 'add' && appliesUnconditionally(change, test)).map(toContribution);
}

/**
 * The magic modifier of one test from the modifiers that compete for it: the strongest applies, or none when the
 * strongest positive and negative are equal and opposite; see `skillTestModifier`.
 * @param {Array<{effectId: string, name: string, sourceName: string, value: number}>} modifiers
 */
function strongestModifier(modifiers) {
  const strongest = (candidates) =>
    candidates.reduce((best, modifier) => (Math.abs(modifier.value) > Math.abs(best.value) ? modifier : best));
  const positive = modifiers.filter(({ value }) => value > 0);
  const negative = modifiers.filter(({ value }) => value < 0);
  const bestPositive = positive.length ? strongest(positive) : undefined;
  const bestNegative = negative.length ? strongest(negative) : undefined;
  if (bestPositive && bestNegative && bestPositive.value === -bestNegative.value) {
    return { value: 0, applied: undefined, tie: [bestPositive, bestNegative] };
  }
  const applied = modifiers.length ? strongest(modifiers) : undefined;
  return { value: applied?.value ?? 0, applied, tie: undefined };
}

/**
 * The skill multiplier of a test of one skill or special ability: the product of the matching multipliers (Demoralise
 * halves combat skills). It applies to the effective skill, rounded down, before difficulty and the magic modifier;
 * see `multipliedSkill` in `utils.js`. Conditional multipliers are left out, as in `skillTestModifier`.
 * @param {EffectTest} test
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {{value: number, contributions: Array<{effectId: string, name: string, sourceName: string,
 *   value: number}>}} `value` is 1 when no multiplier matches
 */
export function skillTestMultiplier(test, changes) {
  return combinedMultiplier(
    changes.filter((change) => change.type === 'multiply' && appliesUnconditionally(change, test)).map(toContribution),
  );
}

/** The product of the given multipliers, with the multipliers. */
function combinedMultiplier(contributions) {
  return {
    value: withoutNoise(contributions.reduce((product, { value }) => product * value, 1)),
    contributions,
  };
}

/**
 * What effects contribute to one test of a skill or special ability: the magic modifier and, when any multiplier
 * matches, the skill multiplier. Skills, weapons, spells and rolled abilities keep both in their roll values.
 * @param {EffectTest} test
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {{magicModifier: ReturnType<typeof skillTestModifier>,
 *   skillMultiplier: ReturnType<typeof skillTestMultiplier>|undefined}}
 */
export function skillTestContributions(test, changes) {
  const multiplier = skillTestMultiplier(test, changes);
  return {
    magicModifier: skillTestModifier(test, changes),
    skillMultiplier: multiplier.contributions.length ? multiplier : undefined,
  };
}

/** Whether rules text says anything: an emptied editor leaves a blank paragraph. */
function hasRulesText(effect) {
  return Boolean((effect.description ?? '').replace(/<\/?(p|br)\b[^>]*>|&nbsp;|\s/g, ''));
}

/**
 * What the dialog of one skill or weapon test shows for the person rolling to decide on.
 * @param {EffectTest} test for a weapon, that of its skill
 * @param {object[]} changes the actor's changes, from `activeEffectChanges`
 * @param {Iterable<object>} actorEffects the actor's own effects, plain data or documents
 * @param {Iterable<object>} [itemEffects] the tested weapon's own effects
 * @returns {{choices: ConditionalChoice[], reminders: Array<{effectId: string, name: string, sourceName: string,
 *   rulesText: string}>}} `choices` are the conditional changes matching the test, none of which counts until chosen
 *   (`withConditionalChoices`). `reminders` are the active effects with rules text that contribute to the test
 *   unconditionally, whether or not theirs is the modifier applied, or that have no changes at all
 *
 * @typedef {object} ConditionalChoice
 * @property {string} effectId
 * @property {string} name
 * @property {string} sourceName
 * @property {string} condition when it applies, for people to read; blank when the effect does not say
 * @property {'add'|'multiply'} type
 * @property {number} value
 */
export function skillTestOptions(test, changes, actorEffects, itemEffects = []) {
  const contributing = new Set(
    [
      ...changes.filter((change) => appliesUnconditionally(change, test)),
      ...itemLocalChanges(itemEffects, 'weaponHit'),
    ].map(({ effectId }) => effectId),
  );
  const ownEffects = [...itemEffects].filter((effect) => effect.system?.role === 'thisItem');
  return {
    choices: changes
      .filter((change) => change.target === 'skillTest' && change.conditional && matchesTest(change, test))
      .map(({ effectId, name, sourceName, condition = '', type, value }) => ({
        effectId,
        name,
        sourceName,
        condition,
        type,
        value,
      })),
    reminders: [...actorEffects, ...ownEffects]
      .filter((effect) => isActive(effect) && hasRulesText(effect))
      .filter((effect) => !effect.system?.changes?.length || contributing.has(effect.id ?? effect._id))
      .map((effect) => ({
        effectId: effect.id ?? effect._id,
        name: effect.name,
        sourceName: effect.system?.sourceName ?? '',
        rulesText: effect.description,
      })),
  };
}

/**
 * The contributions of effects to one test with the conditional choices ticked for it: chosen modifiers compete with
 * the unconditional ones for the single magic modifier, and chosen multipliers join the skill multiplier.
 * @param {ReturnType<typeof skillTestContributions>} contributions the test's unconditional contributions
 * @param {ConditionalChoice[]} selectedChoices
 * @returns {ReturnType<typeof skillTestContributions> & {selectedChoices: ConditionalChoice[]}}
 */
export function withConditionalChoices({ magicModifier, skillMultiplier }, selectedChoices) {
  const chosen = (chosenType) => selectedChoices.filter(({ type }) => type === chosenType).map(toContribution);
  // The strongest unconditional modifiers stand for all of them: a weaker one could not win or tie against them.
  const unconditional = magicModifier?.tie ?? [magicModifier?.applied].filter(Boolean);
  const multipliers = [...(skillMultiplier?.contributions ?? []), ...chosen('multiply')];
  return {
    magicModifier: strongestModifier([...unconditional, ...chosen('add')]),
    skillMultiplier: multipliers.length ? combinedMultiplier(multipliers) : undefined,
    selectedChoices,
  };
}

/**
 * The effective characteristics: each unmodified characteristic (base plus native modifier) with the effects that
 * change it, as `attributeContribution` combines them.
 * @param {Object<string, number>} unmodified unmodified values by characteristic key
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {Object<string, ReturnType<typeof attributeContribution>>} by characteristic key
 */
export function effectiveCharacteristics(unmodified, changes) {
  return Object.fromEntries(
    Object.entries(unmodified).map(([key, value]) => [key, attributeContribution(key, value, changes)]),
  );
}

/**
 * The HP and MP normal maximums. HP follows the effective SIZ and CON. MP follows unmodified POW, so Enhance and
 * Diminish POW never change it, as the SRD says of both spells. Direct maximum changes are added to both; a fractional
 * result rounds down, because points are whole.
 * @param {Object<string, {value: number, unmodified: number}>} characteristics from `effectiveCharacteristics`
 * @param {{hp: number, mp: number}} mods the native HP and MP modifiers
 * @param {object[]} changes from `activeEffectChanges`
 * @returns {{hp: NormalMaximum, mp: NormalMaximum}}
 *
 * @typedef {object} NormalMaximum
 * @property {number} value
 * @property {number} unmodified the maximum without any effects, those on characteristics included
 * @property {object[]} contributions the direct maximum changes only, as `attributeContribution` lists them
 */
export function normalMaximums(characteristics, mods, changes) {
  const { siz, con, pow } = characteristics;
  const maximum = (target, calculated, unmodified) => {
    const { value, contributions } = attributeContribution(target, calculated, changes);
    return { value: Math.floor(value), unmodified, contributions };
  };
  const mp = mpNormalMaximum(pow.unmodified, mods.mp);
  return {
    hp: maximum(
      'hpMax',
      hpNormalMaximum(siz.value, con.value, mods.hp),
      hpNormalMaximum(siz.unmodified, con.unmodified, mods.hp),
    ),
    mp: maximum('mpMax', mp, mp),
  };
}

/**
 * A skill's effective and learned values. The effective value, from effective characteristics, is the one tested.
 * The learned value, from unmodified characteristics, is what training gave: Master eligibility reads it, so a skill
 * pushed to 100% only by an effect does not make its owner a Master.
 * @param {{base: number, learnedBase: number, advancement: number}} skill the skill formula's value with effective and
 *   with unmodified characteristics, and the skill's advancement
 * @param {object} rules the Rule Options, usually `CONFIG.OQ.Rules`
 * @returns {{value: number, baseValue: number, learnedValue: number, learnedBaseValue: number, mastered: boolean,
 *   changedByEffects: boolean}} values within the range the rules allow
 */
export function skillValues({ base, learnedBase, advancement }, rules) {
  const value = minMaxValue(base + advancement, rules);
  const learnedValue = minMaxValue(learnedBase + advancement, rules);
  return {
    value,
    baseValue: base,
    learnedValue,
    learnedBaseValue: learnedBase,
    mastered: isMaster(learnedValue, value, rules),
    changedByEffects: base !== learnedBase,
  };
}

const CHARACTERISTIC_REFERENCE = new RegExp(`@\\{?(${CHARACTERISTICS.join('|')})\\b`, 'g');

/**
 * The characteristics a formula references directly, as `@int` or `@{int}`, each once, in the order they first appear.
 * No recursion through skill references, no inference from names, no algebra: `@int - @int + 50` references INT.
 * @param {string} [formula]
 * @returns {string[]} characteristic keys
 */
export function referencedCharacteristics(formula) {
  return [...new Set([...(formula ?? '').matchAll(CHARACTERISTIC_REFERENCE)].map((match) => match[1]))];
}

/**
 * One contribution's operation and amount as the contributions tooltip and the Apply dialog show it. A damage term is
 * shown as the damage formula writes it.
 * @param {{type: string, value: number|string}} contribution
 * @returns {string}
 */
export function formatContribution({ type, value }) {
  if (typeof value === 'string') return damageTerm(value) ?? value;
  switch (type) {
    case 'multiply':
      return `×${value}`;
    case 'override':
      return `= ${value}`;
    default:
      return value < 0 ? `−${-value}` : `+${value}`;
  }
}

/**
 * What effects contribute to one test with a weapon: those of tests of its skill (`skillTestContributions`), with the
 * hit modifiers of the weapon's own "this item" definitions competing with the skill's modifiers for the single magic
 * modifier. Hit modifiers never reach the skill, other weapons using it, or combat order.
 * @param {EffectTest} test that of the weapon's skill
 * @param {object[]} changes the actor's changes, from `activeEffectChanges`
 * @param {Iterable<object>} itemEffects the weapon's own effects, plain data or documents
 * @returns {ReturnType<typeof skillTestContributions>}
 */
export function weaponTestContributions(test, changes, itemEffects) {
  const local = itemLocalChanges(itemEffects, 'weaponHit').map(({ effectId, name, sourceName, value }) => ({
    effectId,
    name,
    sourceName,
    value,
  }));
  const multiplier = skillTestMultiplier(test, changes);
  return {
    magicModifier: strongestModifier([...skillTestModifiers(test, changes), ...local]),
    skillMultiplier: multiplier.contributions.length ? multiplier : undefined,
  };
}

/**
 * The changes naming one target of an item's own enabled "this item" definitions.
 * @param {Iterable<object>} itemEffects the item's own effects, plain data or documents
 * @param {string} target a key of `EFFECT_TARGETS` the "this item" role offers
 */
function itemLocalChanges(itemEffects, target) {
  return activeEffectChanges(
    [...itemEffects].filter((effect) => effect.system?.role === 'thisItem'),
    EFFECT_ROLES.thisItem.targets,
  ).filter((change) => change.target === target);
}

/**
 * A weapon's damage formula with, after the Damage Modifier, the damage terms of its own "this item" definitions and
 * then the actor-wide ones. A weapon with a blank damage formula of its own gets no actor-wide terms.
 * @param {{formula: string, dm: string}} weapon the weapon's damage formula and the Damage Modifier it adds, blank when
 *   it adds none
 * @param {object[]} changes the actor's changes, from `activeEffectChanges`
 * @param {Iterable<object>} itemEffects the weapon's own effects, plain data or documents
 * @returns {{formula: string, unmodified: string, contributions: Array<{effectId: string, name: string,
 *   sourceName: string, term: string}>}} `unmodified` without the terms of effects
 */
export function weaponDamage({ formula, dm }, changes, itemEffects) {
  const unmodified = [formula, dm].filter(Boolean).join(' ');
  const local = itemLocalChanges(itemEffects, 'weaponDamage');
  const actorWide = formula ? changes.filter(({ target }) => target === 'weaponDamage') : [];
  const contributions = [...local, ...actorWide].map(({ effectId, name, sourceName, value }) => ({
    effectId,
    name,
    sourceName,
    term: value,
  }));
  return {
    formula: [unmodified, ...contributions.map(({ term }) => term)].filter(Boolean).join(' '),
    unmodified,
    contributions,
  };
}
