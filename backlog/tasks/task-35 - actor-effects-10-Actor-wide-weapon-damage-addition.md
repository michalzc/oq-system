---
id: TASK-35
title: 'actor-effects 10: Actor-wide weapon damage addition'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:09Z'
updated_date: '2026-12-25T01:35:22Z'
field_updated_at:
  content: '2026-12-25T01:35:22.865Z'
labels:
  - chunk:Fx6a
  - ready-for-agent
milestone: m-3
dependencies:
  - TASK-27
documentation:
  - doc-15
ordinal: 35000
workflow_history:
  - at: '2026-12-25T01:33:10Z'
    status: To Do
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
- [ ] #1 The editor offers an actor-wide weapon damage addition target that adds a formula term.
- [ ] #2 Weapons append actor-wide damage terms after the Damage Modifier when preparing their damage roll values. STR and the Damage Modifier are unchanged.
- [ ] #3 Weapon damage changed by effects shows a marker and a contributions tooltip.
- [ ] #4 Effect-contributions module tests: actor-wide damage terms for a weapon, several sources combined.
- [ ] #5 The Actors documentation page gains a Strength recipe.
- [ ] #6 Manual: the spec's Fx6a row "Strength +2 damage, sword 1D8 + DM" passes; rolling damage uses the shown formula.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
