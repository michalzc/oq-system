/**
 * What the changes of effects contribute to attributes, tests and damage. OpenQuest changes are applied only by this
 * module.
 *
 * Pure logic over plain effect data: no Foundry calls, so it is tested in plain Node. An effect is read as its plain
 * fields: `name`, `disabled`, `description` (the rules text) and `system` (`role`, `sourceName`, `changes`). Effect
 * documents and their `toObject()` copies both fit.
 */

import { VALUE_KINDS } from './effect-value-kinds.js';
import {
  SKILL_SELECTORS,
  EFFECT_TARGETS,
  EFFECT_ROLES,
  effectKey,
  effectSource,
  isTemplate,
  isManagedChange,
  withSelector,
  withCondition,
  withMinimum,
} from './effect-vocabulary.js';
import { hpNormalMaximum, mpNormalMaximum } from './resource-points.js';
import { isMaster } from './roll.js';
import { minMaxValue, withoutNoise } from './utils.js';

function isActive(effect) {
  if (isTemplate(effect)) return false;
  // Effect documents also report suppression through `active`; plain data has only `disabled`.
  return effect.active ?? !effect.disabled;
}

/**
 * A change's value counted once per point of magnitude, as its target's kind of value scales.
 * @param {{target: string, value: number|string}} change
 * @param {number} magnitude
 * @returns {number|string}
 */
export function valueAtMagnitude({ target, value }, magnitude) {
  return EFFECT_TARGETS[target].kind.atMagnitude(value, magnitude);
}

/**
 * Whether a recorded change value can be applied: one its target's kind can apply, or that kind's blank one, which
 * changes nothing. A target this version does not know takes a number.
 * @param {{target: string, value: *}} change
 * @returns {boolean}
 */
export function isReadableValue({ target, value }) {
  const kind = EFFECT_TARGETS[target]?.kind ?? VALUE_KINDS.number;
  return value === kind.blank || kind.isGiven(value);
}

/**
 * The OpenQuest changes of the active effects, each with the identity (`effectKey`), name, source (`effectSource`) and
 * rules text of its effect. Changes that change nothing are left out.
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
      const value = EFFECT_TARGETS[change.target].kind.applied(change.value, change.type);
      if (value === undefined) continue;
      changes.push(
        withCondition(
          change,
          withSelector(
            change,
            withMinimum(change, {
              effectId: effectKey(effect),
              name: effect.name,
              sourceName: effectSource(effect),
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
 * What the dialog of one test shows for the person rolling to decide on. The result card shows the reminders too.
 * @param {EffectTest} test for a weapon or a spell, that of its skill
 * @param {object[]} changes the actor's changes, from `activeEffectChanges`
 * @param {Iterable<object>} actorEffects the actor's own effects and its items' passives, plain data or documents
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
      .filter((effect) => !effect.system?.changes?.length || contributing.has(effectKey(effect)))
      .map((effect) => ({
        effectId: effectKey(effect),
        name: effect.name,
        sourceName: effectSource(effect),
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
