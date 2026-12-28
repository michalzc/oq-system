---
id: OQ-33
title: 'actor-effects 08: Conditional choices and reminders in the test dialog'
status: Done
assignee:
  - '@michal'
created_date: '2026-12-25T01:33:05Z'
updated_date: '2026-12-28T22:46:49Z'
field_updated_at:
  status: '2026-12-28T22:46:49.736Z'
  assignee: '2026-12-28T22:39:20.165Z'
  content: '2026-12-28T22:46:49.736Z'
  labels: '2026-12-28T22:46:49.736Z'
labels:
  - chunk:Fx6a
milestone: m-3
dependencies:
  - OQ-32
documentation:
  - doc-15
ordinal: 33000
workflow_history:
  - at: '2026-12-25T01:33:07Z'
    status: To Do
  - at: '2026-12-28T22:39:20Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:46:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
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
- [x] #1 Skill test changes gain a conditional flag and condition text in the editor and data model.
- [x] #2 Conditional changes are never applied automatically. The dialog lists only those matching the current test, unchecked every time; selection is not stored on the effect.
- [x] #3 Selected conditional choices join the unconditional modifiers in the strongest-magic-modifier selection.
- [x] #4 The dialog shows a reminders section listing the rules text of active effects contributing unconditionally to this test, plus active reminder-only effects.
- [x] #5 The result card lists the selected conditional entries and their contribution.
- [x] #6 Effect-contributions module tests: conditional choices listed only on matching tests, reminder selection.
- [x] #7 Roll test file: selected conditional choices in the Modified skill.
- [x] #8 The Rolls documentation page explains conditional choices and reminders.
- [x] #9 Manual: the spec's Fx6a row "Skill 60, conditional +20 matching it" (60 unchecked; 80; card lists entry; unchecked again, effect intact) passes, plus cancel-changes-nothing.
- [x] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-28T22:46:49Z

---

Manual QA 2026-12-28, Foundry 14, oq-dev, GM client (headless). Fx6a row "Skill 60, conditional +20 matching it": dialog lists it unticked, target 60; ticked, target 80 and the card lists the entry; next dialog unticked, actor data unchanged; Cancel posts nothing. Same result for a character and an NPC, linked and unlinked. Weapon test: conditional +10 and Demoralise x0.5 on 60 gives 40, with Demoralise and a reminder-only effect in Reminders and a disabled one absent. Shift-click leaves conditionals out. The editor stores flag, condition and selector. A conditional spell template shows its condition in the Apply dialog and the applied copy is offered in the test dialog. Not checked: a player client. Casting and rolled-ability dialogs (OQ-36) and quick-roll behaviour (OQ-37) are unchanged: items opt in through the testedSkill getter.

---
<!-- COMMENTS:END -->
