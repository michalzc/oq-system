---
id: OQ-35
title: 'actor-effects 10: Actor-wide weapon damage addition'
status: Done
assignee:
  - '@michal'
created_date: '2026-12-25T01:33:09Z'
updated_date: '2026-12-29T00:02:12Z'
field_updated_at:
  status: '2026-12-28T23:57:56.718Z'
  assignee: '2026-12-28T23:53:05.883Z'
  labels: '2026-12-28T23:57:56.718Z'
  content: '2026-12-29T00:02:12.853Z'
labels:
  - chunk:Fx6a
milestone: m-3
dependencies:
  - OQ-27
documentation:
  - doc-15
ordinal: 35000
workflow_history:
  - at: '2026-12-25T01:33:10Z'
    status: To Do
  - at: '2026-12-28T23:53:05Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T23:57:56Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee adds Strength (+1 damage per magnitude, nonmagical) to an actor, and every weapon's damage
formula shows the bonus after the Damage Modifier (sword 1D8 + DM becomes 1D8 +1D4 +2) without raising STR. Part of
chunk **Fx6a**; see the spec (doc-15), sections "Curated change vocabulary", "Pure effect-contributions module"
(weapon contributions) and "Actor preparation order" (step 2), and user story 64.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The editor offers an actor-wide weapon damage addition target that adds a formula term.
- [x] #2 Weapons append actor-wide damage terms after the Damage Modifier when preparing their damage roll values. STR and the Damage Modifier are unchanged.
- [x] #3 Weapon damage changed by effects shows a marker and a contributions tooltip.
- [x] #4 Effect-contributions module tests: actor-wide damage terms for a weapon, several sources combined.
- [x] #5 The Actors documentation page gains a Strength recipe.
- [x] #6 Manual: the spec's Fx6a row "Strength +2 damage, sword 1D8 + DM" passes; rolling damage uses the shown formula.
- [x] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-28T23:57:56Z

---

Manual QA 2026-12-29, Foundry 14, oq-dev, GM client (headless), world character and NPC through the extended roll-dialog suite: a Weapon damage change of 2 built in the editor turns a sword 1d8 + 1d4 into 1d8 + 1d4 + 2, STR 14 and DM +1d4 unchanged; the sheet shows the marker and tooltip; the damage roll uses the shown formula and its card lists the term; disabling restores it. By hand on a character: a QA spell with a per-magnitude template of 1 cast at magnitude 2 and applied through the dialog gives +2; a bow without DM gets the terms too, a weapon with no damage gets none; an unlinked token keeps its own effect apart. No console errors. Not checked: a player client.

Implementation notes: the actor target reuses weaponDamage, and templates offer it too, so OQ-87 can author Strength and Enhance Unit without new code. Terms of the weapon itself come before actor-wide ones. Special ability damage is not changed. Found on the way, not changed: the NPC sheet does not list a weapon whose corresponding skill is missing.

---

created: 2026-12-29T00:02:12Z

---

Review (standards and spec) of db10546, fixes on top: a row switched to a target that does not allow its operation (a multiplier made Weapon damage or a maximum) became uneditable, and now becomes a blank addition; a number no damage term can be, such as 2.5, is cleared instead of silently refusing the switch; a weapon with a blank damage formula gets no actor-wide terms whatever the Damage Modifier (before, one with a Damage Modifier did); wording on the Actors and Items pages. Both in-world suites pass again. Left as is: a zero written as 0D6 still shows in the formula; the branches on formula targets are not gathered into one map; the pack worked-example fixtures have no weapon yet, which OQ-87 needs to add to test Strength and Enhance Unit.

---
<!-- COMMENTS:END -->
