/**
 * The vocabulary of OpenQuest effect changes: the targets, the kind of value each takes, the skill selectors and the
 * item roles, and how a change's fields are read by them. What the editor lists and saves is in `effect-editing.js`,
 * what changes contribute in `effect-calculations.js`.
 *
 * Pure logic over plain effect data: no Foundry calls, so it is tested in plain Node.
 */

import { VALUE_KINDS } from './effect-value-kinds.js';

/** The characteristics, in sheet order. Each is a change target of its own. */
export const CHARACTERISTICS = Object.freeze(['str', 'con', 'dex', 'siz', 'int', 'pow', 'cha']);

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
 *
 * @typedef {object} EffectTest what effects match a test by
 * @property {string} [id] the tested skill's item ID; absent for a special ability, as are `slug` and `group`
 * @property {string} [slug] the skill's name slug
 * @property {string} [group] the skill's group
 * @property {string} [formula] the skill's or special ability's own base formula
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
 * The curated change vocabulary: every target an OpenQuest change may name, with the kind of value it takes
 * (`VALUE_KINDS`), the operations it allows, whether a multiplied value rounds down and whether a change may carry a
 * minimum. Later chunks add targets here; the effect editor offers only these.
 */
export const EFFECT_TARGETS = Object.freeze({
  ap: {
    label: 'OQ.Effects.Targets.ap',
    kind: VALUE_KINDS.number,
    types: ['add', 'multiply', 'override'],
    roundsDown: true,
  },
  // The SRD states no rounding for movement, so a multiplied rate keeps its fraction.
  mr: {
    label: 'OQ.Effects.Targets.mr',
    kind: VALUE_KINDS.number,
    types: ['add', 'multiply', 'override'],
    allowsMinimum: true,
  },
  // Diminish: "a characteristic may not go below 1 through use of this spell".
  ...Object.fromEntries(
    CHARACTERISTICS.map((key) => [
      key,
      {
        label: `OQ.Labels.CharacteristicsNames.${key}.label`,
        kind: VALUE_KINDS.number,
        types: ['add', 'multiply', 'override'],
        roundsDown: true,
        allowsMinimum: true,
      },
    ]),
  ),
  // Added to the maximum worked out from CON and SIZ (HP) or unmodified POW (MP). Current points follow the maximum
  // when such an effect starts, changes or ends, on the actor or its item (`OQBaseActor#followMaximums`).
  hpMax: { label: 'OQ.Effects.Targets.hpMax', kind: VALUE_KINDS.number, types: ['add'] },
  mpMax: { label: 'OQ.Effects.Targets.mpMax', kind: VALUE_KINDS.number, types: ['add'] },
  // On tests its selector matches: a flat magic modifier, of which the strongest applies (`skillTestModifier`), or a
  // multiplier of the effective skill, rounded down (`skillTestMultiplier`).
  skillTest: {
    label: 'OQ.Effects.Targets.skillTest',
    kind: VALUE_KINDS.number,
    types: ['add', 'multiply'],
    roundsDown: true,
    selectors: SKILL_TEST_SELECTORS,
  },
  // Added to the declared item's value when combat order is worked out; never reached by skill test changes.
  combatOrder: { label: 'OQ.Effects.Targets.combatOrder', kind: VALUE_KINDS.number, types: ['add'] },
  // A flat magic modifier on tests with the weapon bearing it, competing with its skill's (`weaponTestContributions`).
  weaponHit: { label: 'OQ.Effects.Targets.weaponHit', kind: VALUE_KINDS.number, types: ['add'] },
  // A damage formula term (1D4, -1), added after the Damage Modifier: of the weapon bearing it on a "this item" effect,
  // of every weapon of the actor with a damage formula on an actor effect or owner passive (`weaponDamage`).
  weaponDamage: { label: 'OQ.Effects.Targets.weaponDamage', kind: VALUE_KINDS.damageTerm, types: ['add'] },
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

/** The targets actor effects and owner passives may name. */
export const ACTOR_TARGETS = TEMPLATE_TARGETS;

/**
 * The roles an item-borne effect may have, each with whether it transfers to the item's owner and the targets it may
 * name. "This item" changes only the weapon bearing it. "Owner while active" is an owner passive: it changes the actor
 * owning the item while the item is in an eligible state (`passiveInactiveReason`). "Apply to recipient" is a dormant
 * template: it never counts anywhere, enabled or not, until a cast places a copy of it on a recipient.
 */
export const EFFECT_ROLES = Object.freeze({
  thisItem: {
    label: 'OQ.Effects.Roles.thisItem',
    transfer: false,
    targets: Object.freeze(['weaponHit', 'weaponDamage']),
  },
  ownerWhileActive: {
    label: 'OQ.Effects.Roles.ownerWhileActive',
    transfer: true,
    targets: ACTOR_TARGETS,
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

/** The states each item type with states may be in, in the order the sheets list them. */
export const ITEM_STATES = Object.freeze({
  weapon: Object.freeze(['readied', 'carried', 'stored', 'natural']),
  armour: Object.freeze(['worn', 'carried', 'stored', 'natural']),
  equipment: Object.freeze(['readied', 'carried', 'stored']),
});

/** The states in which each item type's passives work unless their definition says otherwise. */
const DEFAULT_ELIGIBLE_STATES = Object.freeze({
  weapon: Object.freeze(['readied', 'natural']),
  armour: Object.freeze(['worn', 'natural']),
  equipment: Object.freeze(['readied']),
});

/**
 * Whether an effect is an owner passive, which an item supplies to the actor owning it.
 * @param {object} effect plain effect data or an effect document
 * @returns {boolean}
 */
export function isPassive(effect) {
  return effect.system?.role === 'ownerWhileActive';
}

/**
 * The item states in which a passive works: those its definition stores, or the defaults of its item's type.
 * @param {object} effect plain effect data or an effect document
 * @param {string} itemType
 * @returns {string[]|undefined} undefined for item types without states, whose passives only their switch turns off
 */
export function eligibleStates(effect, itemType) {
  if (!ITEM_STATES[itemType]) return undefined;
  return [...(effect.system?.eligibleStates ?? DEFAULT_ELIGIBLE_STATES[itemType])];
}

/**
 * Why a passive does not work: its switch is off, or its item is in no eligible state.
 * @param {object} effect plain effect data or an effect document
 * @param {{type: string, system: {state?: string}}} item the item bearing it, plain data or a document
 * @returns {'disabled'|'ineligible'|undefined} undefined for a working passive and for effects of other roles
 */
export function passiveInactiveReason(effect, item) {
  if (!isPassive(effect)) return undefined;
  if (effect.disabled) return 'disabled';
  const states = eligibleStates(effect, item.type);
  return !states || states.includes(item.system.state) ? undefined : 'ineligible';
}

/**
 * What tells an effect apart among all those reaching one actor. Copies of an item keep the IDs of its effects, so a
 * passive's includes its item's.
 * @param {object} effect plain effect data or an effect document
 * @returns {string}
 */
export function effectKey(effect) {
  const id = effect.id ?? effect._id;
  return isPassive(effect) && effect.parent ? `${effect.parent.id}.${id}` : id;
}

/**
 * Where an effect is shown to come from: the item of a passive, the stored source name of any other effect.
 * @param {object} effect plain effect data or an effect document
 * @returns {string}
 */
export function effectSource(effect) {
  return (isPassive(effect) && effect.parent?.name) || (effect.system?.sourceName ?? '');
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
 * Whether an effect's role keeps it on its item, so the effect itself never works on a creature ("this item" effects
 * and templates, whose copies do). Such an effect marks no one and no token shows its icon.
 * @param {object} effect plain effect data
 * @returns {boolean}
 */
export function staysOnItem(effect) {
  return roleTransfer(effect) === false;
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
 * Whether a stored change is an OpenQuest change. Such changes name a `target` and are applied only by
 * `effect-calculations.js`; core key-path application skips them. Changes without a target were made by macros or
 * modules and keep core behaviour.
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
export function isManagedChange(change, targets) {
  if (targets && !targets.includes(change?.target)) return false;
  return EFFECT_TARGETS[change?.target]?.types.includes(change.type) ?? false;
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
export function changeSelector(change, role) {
  const { type, value } = change.selector ?? {};
  if (!takesSelector(change.target, type, role)) return undefined;
  const { valueLabel, skillKey, options } = SKILL_SELECTORS[type];
  const known = valueLabel && (skillKey || options.some((option) => option.value === value));
  return { type, value: (known && value) || '' };
}

/** Whether a selector has its value chosen, or takes none. */
export function isChosen(selector) {
  return !SKILL_SELECTORS[selector.type].valueLabel || Boolean(selector.value);
}

/** The given fields of a change, plus its selector, if its target takes one and one is chosen. */
export function withSelector(change, fields, role) {
  const selector = changeSelector(change, role);
  return selector ? { ...fields, selector } : fields;
}

/**
 * The given fields of a change, plus its conditional mark and condition text, if set on a target that takes selectors
 * (skill tests). Other targets are never conditional, as nobody chooses them for a roll.
 */
export function withCondition(change, fields) {
  if (!change.conditional || !EFFECT_TARGETS[change.target]?.selectors) return fields;
  const condition = String(change.condition ?? '').trim();
  return { ...fields, conditional: true, ...(condition && { condition }) };
}

/** The minimum a change sets, if its target allows one. */
function changeMinimum(change) {
  const minimum = change.minimum === null || change.minimum === '' ? NaN : Number(change.minimum);
  return EFFECT_TARGETS[change.target].allowsMinimum && Number.isFinite(minimum) ? minimum : undefined;
}

/** The given fields of a change, plus the minimum it sets, if any. */
export function withMinimum(change, fields) {
  const minimum = changeMinimum(change);
  return minimum === undefined ? fields : { ...fields, minimum };
}
