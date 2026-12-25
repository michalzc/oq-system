---
id: TASK-32
title: 'actor-effects 07: Group/all selectors, skill multipliers, combat order'
status: Done
assignee: []
created_date: '2026-12-25T01:33:03Z'
updated_date: '2026-12-25T01:35:22Z'
field_updated_at:
  status: '2026-12-25T01:35:22.356Z'
  content: '2026-12-25T01:35:22.356Z'
labels:
  - chunk:Fx5
milestone: m-3
dependencies:
  - TASK-31
documentation:
  - doc-15
ordinal: 32000
workflow_history:
  - at: '2026-12-25T01:33:05Z'
    status: To Do
  - at: '2026-12-25T01:35:22Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee applies Demoralise (combat skills halved) with one change: a sword test at Close Combat 65
rolls against 32 while Dodge is unaffected. Fanaticism-style effects target a skill group or all skills. Coordination
raises combat order (+10% per magnitude) without raising DEX, and skill test modifiers never reorder the round. Second
and last slice of chunk **Fx5**; see the spec (doc-15), sections "Curated change vocabulary", "Actor preparation
order" (step 3) and "Test resolution" (matching), and user stories 44, 45, 51, 52.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The skill test modifier target gains skill-group and all-skills selectors, and a multiply operation that rounds down. A multiplier applies to the effective skill value before difficulty and the magic modifier.
- [x] #2 Rolled special-ability tests match the all-skills selector against the ability's own value.
- [x] #3 The editor offers a combat order target (add). Combat order adds its contributions to the declared item's value in derived data and shows a contributions tooltip. Skill test modifiers never reach combat order.
- [x] #4 The dialog and card show the multiplier and its source.
- [x] #5 Effect-contributions module tests: group and all matching, multiplier rounding (65 halved → 32), combat order contributions separate from test modifiers.
- [x] #6 The Actors and Rolls documentation pages gain Demoralise and Coordination recipes.
- [x] #7 Manual: the spec's Fx5 rows "Close Combat 65, Demoralise ×0.5 combat group" and "Declared Close Combat 50, Coordination +20 order, +20 Dodge" pass, including the combat tracker declaration.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:22Z

---

- 2026-12-15: Implemented on `feature/v09-fx5-group-selectors-multipliers-combat-order`. The `skillTest` target gains
  `multiply` (rounds down) and the selectors `group` (value: a key of `SKILL_GROUPS`, the stored `system.type`; custom
  skills are not offered, as they share one stored group) and `all` (value `''`). Matching is `matchesTest(change,
  {id, group})`: special abilities pass `{}`, so only `all` matches them. New `skillTestMultiplier(test, changes)`
  (product of matching multipliers, each listed; glossary "Skill multiplier"); skills, weapons and rolled abilities store `rollValues.skillMultiplier` (through `skillTestContributions`)
  when any matches; `evaluateTestRoll` applies `multipliedSkill` (in `utils.js`, to avoid a roll ↔ effect-contributions
  import cycle) before difficulty, the magic modifier and Other Mods. New `combatOrder` target (add): `declaredOrder`
  in `utils/initiative.js` runs `attributeContribution('combatOrder', declared value, actor.effectChanges)`, and
  `getDeclaration` (sheet, tracker, round start) uses it; skill test changes never reach it. Judgement calls:
  - Combat order effects apply only to a declared item's value; with no declared action the total is the modifier
    alone, as before.
  - `combatOrder` is also offered on spell templates (Coordination is a spell); `skillTest` still is not.
  - A skill or group selector with nothing chosen is now stored as `{type, value: ''}`, keeping its type; the state
    label reads "No skill or group chosen".
  - The editor names the selector type field `selector.kind`: core's change listener throws on any select whose name
    ends in `.type` (found in QA). Changing it saves the effect and clears the chosen value.
  - The initiative tooltip shows the total (with the declaration modifier) against the total without effects.
- 2026-12-15 in-world QA (Foundry 14.370, `oq-dev` world, GM client): passed. Fixtures `QA Fx5-07` (character, Close
  Combat adv. 49 → 65, Sword on Close Combat) and `QA Fx5-07 NPC`.
  - Editor: Add change, target Skill test modifier offers Add and Multiply by; Applies to lists Named skill, Skill
    group, All skills. Switching Named skill (Close Combat chosen) → Skill group saved `{group, ''}`, redrew the row
    with "Choose a skill group" and the five groups, state "No skill or group chosen"; Combat chosen → Enabled.
    All skills shows no value list and saves `{all, ''}`. No errors on any of the changes.
  - Demoralise ×0.5 on Combat: Sword dialog "Value 65 / Skill multiplied by ×0.5 Demoralise (Demoralise)", card the
    same, `1d100 ⩽ 32`. Dodge (resistance) has no multiplier, 18.
  - Close Combat adv. 34 (50) declared, Coordination 2 (+20 combat order, +20 named Dodge): initiative 70 with the
    wand marker; tooltip "Without effects 50, Coordination 2 (Coordination) +20". Dodge magic modifier +20 from
    Coordination; Close Combat test magic modifier 0 and, with Demoralise disabled, no multiplier. With Demoralise
    enabled the order stays 70. Tracker declaration shows Close Combat (50) and 70; Start round froze initiative 70
    and the declaration snapshot total 70.
  - NPC: Close Combat 50 declared, Coordination +20: 70 with marker and tooltip on the NPC sheet. An All skills +10
    change gives the rolled special ability Bite (40) and Close Combat a +10 magic modifier.
  - The initiative marker wrapped under the value in the narrow row; fixed with a scoped style, rechecked on both
    sheets. No console errors or warnings.
  - Not checked: unlinked tokens, a player client.
- 2026-12-15: The user accepted two judgement calls: group selectors leave out custom skills, and spell templates
  offer the Combat order target.

---
<!-- COMMENTS:END -->
