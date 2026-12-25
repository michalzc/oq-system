---
id: TASK-31
title: 'actor-effects 06: Named-skill test modifiers and the strongest magic modifier'
status: Done
assignee: []
created_date: '2026-12-25T01:33:02Z'
updated_date: '2026-12-25T01:35:22Z'
field_updated_at:
  status: '2026-12-25T01:35:22.191Z'
  content: '2026-12-25T01:35:22.191Z'
labels:
  - chunk:Fx5
milestone: m-3
dependencies:
  - TASK-27
documentation:
  - doc-15
ordinal: 31000
workflow_history:
  - at: '2026-12-25T01:33:03Z'
    status: To Do
  - at: '2026-12-25T01:35:22Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee adds Enhance Skill +10 to one named skill. Tests of that skill, and weapon and casting
tests that use it, roll against the higher Modified skill, while the learned skill and Master status are unchanged
(skill 95 + 10 rolls against 100, not mastered). When several magic modifiers apply, only the strongest counts,
independently of difficulty. Equal and opposite modifiers are shown as a tie and neither is applied. The test dialog
and result card show the magic modifier and its source. First slice of chunk **Fx5**; see the spec (doc-15),
sections "Test resolution" and "Pure effect-contributions module" (skill test contributions, missing targets), and user
stories 43, 46–50, 53, 54.

The Modified skill is: effective skill value, plus difficulty, plus the single strongest magic modifier, plus the
dialog's existing "other modifier" field (prefill from native modifiers kept, still editable). Skills expose their
effect test contributions to weapons and spells that reference them. A named selector binds by skill identity. When
that skill is deleted, the effect shows a missing target and contributes nothing until someone rebinds it in the
editor. It never attaches to a same-named skill.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The editor offers a skill test modifier target with a named-skill selector and add. The change data model gains the selector field.
- [x] #2 Skill, weapon and MP casting tests apply the strongest magic modifier from matching unconditional changes. Ties between equal and opposite modifiers are reported with both sources and neither is applied.
- [x] #3 Test modifiers never change the learned skill, effective skill value or Master eligibility.
- [x] #4 Test dialog and result card show the applied magic modifier and its source, or the tie.
- [x] #5 A deleted named target shows a "missing target" state on the Effects list row and in the editor, and contributes nothing. The editor can rebind it to an existing skill.
- [x] #6 Effect-contributions module tests: named matching, strongest selection, ties, missing target.
- [x] #7 Roll test file: Modified skill with difficulty, magic modifier and other-modifier field; skill 95 + 10 not mastered; skill 60, difficulty +20, magic +20 and −30 → 50.
- [x] #8 The Rolls documentation page explains the magic modifier, the one-modifier rule and ties; the Actors page gains an Enhance Skill recipe.
- [x] #9 Manual: the spec's Fx5 rows "Skill 95: Enhance Skill +10", "Skill 60, +20 and −30 at difficulty +20", "Skill 60, +20 and −20" and "Enhance bound to skill A: delete A, import same-named skill" pass, with reloads.
- [x] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:22Z

---

- 2026-12-15: Implemented on `feature/v09-fx5-named-skill-test-modifiers`. The vocabulary gains the `skillTest` target
  (add only); a change stores `selector: {type: 'skill', value: <skill item ID>}` (new optional `selector` field on
  the change schema; `CHANGE_FIELDS` in the pack-content test). The seam is `skillTestModifier(skill, changes)` in
  `utils/effect-contributions.js`: the single strongest matching modifier by absolute value; when the strongest
  positive and negative are equal and opposite it returns `tie` with both and applies 0. Skills store it as
  `rollValues.magicModifier` (from `getDataForItems().effectChanges`), weapons and spells take their skill's;
  `evaluateTestRoll` adds it between difficulty and Other Mods. `effectListEntry` takes the owner's skills and marks
  changes and the effect `missingTarget`. Judgement calls:
  - Templates ("apply to recipient") do not offer `skillTest`: a named selector would name a skill of the caster, not
    the recipient (`TEMPLATE_TARGETS`). The App track decides how templates bind skills.
  - Two equal modifiers of the same sign apply once (the first), not summed.
  - A change with no skill chosen yet gets its own state, "No skill chosen" (review fix); neither it nor a missing
    target contributes. Either state is shown in place of Enabled/Disabled, since the effect needs repair either way;
    the toggle still shows whether it is enabled.
  - The sheet's skill values are unchanged by test modifiers; only the dialogs and cards show them.
- 2026-12-15 in-world QA (Foundry 14.370, `oq-dev` world, GM client): passed. Fixture `Fx5 QA` (character): High
  Skill `0` adv. 95, Mid Skill `0` adv. 60 (combat), QA Sword and QA Spell (sorcery, MP) on Mid Skill.
  - Enhance High (+10): shift-click roll against 100, no Mastered mark; skill still 95, learned 95, not mastered.
  - Blessed +20 and Cursed −30 on Mid Skill, dialog at Simple (+20): dialog shows "Magic modifier −30 Cursed (Curse)",
    card the same, `1d100 ⩽ 50`. Sword quick roll `⩽ 30` with the same source.
  - Cursed edited to −20: dialog, skill card, cast dialog and cast card show "Tie, neither applied: +20 Blessed
    (Bless) −20 Cursed (Curse)", rolled against 60. Same after reload.
  - High Skill deleted and a same-named copy created: Enhance High contributes 0, the row shows "Missing target";
    after reload the editor's Skill list shows "Missing skill (deleted)" with the hint. Choosing High Skill and
    submitting stores the new ID; +10 applies again, the state is Enabled.
  - New effect from the sheet: Add change, target Skill test modifier (operations: Add only), "Choose a skill"
    blank option, Mid Skill +15 saved; with +20/−20 still a tie. No console errors or warnings.
  - NPC `Fx5 QA NPC` (Lore adv. 60), unlinked token: Enhance Lore +10 on the token's actor; its roll `⩽ 70`, state
    Enabled; the base actor has no effect and a 0 modifier.
  - Not checked in the world: a player client.
- 2026-12-15 review fixes: the Enhance Skill recipe no longer uses Close Combat (the SRD limits Enhance Skill to
  non-combat skills); the Rolls page quotes the SRD's "only one modifier is used during a test" and presents the
  strongest-magic-modifier rule as the system's application of it; the 95 + 10 roll test passes `mastered: true` so
  the learned value is what blocks Mastery; glossary entry **Magic modifier**. Re-checked in the world: an unbound
  change shows "No skill chosen" with no "skill is gone" hint. Open: the editor's Skill list is not redrawn if the
  actor's skills change while it is open.
- 2026-12-15: skills now read the actor's effect changes through `getDataForItems().effectChanges` (empty for the
  learned variant) and call `skillTestModifier` themselves, as CLAUDE.md's "Items may read only
  `actor.getDataForItems()`" requires; `OQBaseActor#skillTestModifier` is gone. `getRollData` leaves
  `effectChanges` out of roll formula data. Re-checked in the world: +10, the tie on skill, sword and spell, and
  roll data without `effectChanges`; no console errors.

---
<!-- COMMENTS:END -->
