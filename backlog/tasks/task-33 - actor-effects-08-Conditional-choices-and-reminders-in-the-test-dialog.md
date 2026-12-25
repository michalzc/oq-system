---
id: TASK-33
title: 'actor-effects 08: Conditional choices and reminders in the test dialog'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:05Z'
updated_date: '2026-12-25T01:35:22Z'
field_updated_at:
  content: '2026-12-25T01:35:22.529Z'
labels:
  - chunk:Fx6a
  - ready-for-agent
milestone: m-3
dependencies:
  - TASK-32
documentation:
  - doc-15
ordinal: 33000
workflow_history:
  - at: '2026-12-25T01:33:07Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee marks a skill test change as conditional with a human-readable condition ("STR-based
Athletics only"). When a player opens a matching skill or weapon test, the dialog lists it unchecked, with source,
condition and contribution. Ticking it counts only for that roll, under the strongest-modifier rule, and the result card
records the selected entries. Nothing is consumed; next time it is unchecked again. A separate reminders section lists
the rules text of effects that contribute unconditionally to the test and of active reminder-only effects. Cancelling
changes nothing. First slice of chunk **Fx6a**; see the spec (doc-15), section "Test resolution", and user
stories 55–58, 62, 63, 65.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Skill test changes gain a conditional flag and condition text in the editor and data model.
- [ ] #2 Conditional changes are never applied automatically. The dialog lists only those matching the current test, unchecked every time; selection is not stored on the effect.
- [ ] #3 Selected conditional choices join the unconditional modifiers in the strongest-magic-modifier selection.
- [ ] #4 The dialog shows a reminders section listing the rules text of active effects contributing unconditionally to this test, plus active reminder-only effects.
- [ ] #5 The result card lists the selected conditional entries and their contribution.
- [ ] #6 Effect-contributions module tests: conditional choices listed only on matching tests, reminder selection.
- [ ] #7 Roll test file: selected conditional choices in the Modified skill.
- [ ] #8 The Rolls documentation page explains conditional choices and reminders.
- [ ] #9 Manual: the spec's Fx6a row "Skill 60, conditional +20 matching it" (60 unchecked; 80; card lists entry; unchecked again, effect intact) passes, plus cancel-changes-nothing.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
