---
id: OQ-37
title: 'actor-effects 12: Quick rolls open the dialog when a choice matches'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:12Z'
updated_date: '2026-12-29T02:19:15Z'
field_updated_at:
  status: '2026-12-29T02:02:13.885Z'
  assignee: '2026-12-29T01:49:38.182Z'
  labels: '2026-12-29T02:02:13.885Z'
  content: '2026-12-29T02:19:15.802Z'
labels:
  - chunk:Fx6b
milestone: m-3
dependencies:
  - OQ-36
documentation:
  - doc-15
ordinal: 37000
workflow_history:
  - at: '2026-12-25T01:33:14Z'
    status: To Do
  - at: '2026-12-29T01:49:38Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T02:02:13Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player shift-clicks a skill, weapon, rolled ability or MP spell. If a conditional choice matches
the test, the normal dialog opens with that choice unchecked; otherwise the roll stays quick and the result card carries
the reminders (only Demoralise active: shift-clicking Close Combat rolls immediately and the card shows the Demoralise
reminder). Hotbar and macro rolls follow the same rule. Second and last slice of chunk **Fx6b**; see the
spec (doc-15), section "Test resolution" (quick rolls), and user stories 66–69.

Every skip-dialog entry point asks one pure predicate: does any conditional choice match this test?
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sheet shift-click, macro and hotbar calls, and quick casting of MP spells all consult the same pure predicate.
- [x] #2 A matching conditional opens that path's normal dialog; no match keeps the roll quick.
- [x] #3 Quick result cards carry reminders (and the applied unconditional magic modifier, as normal cards do).
- [x] #4 Non-rolled Divine casting is unchanged.
- [x] #5 Roll test file: the predicate (matching conditional → dialog; unconditional-only or reminder-only → quick).
- [x] #6 The Rolls documentation page explains quick-roll behaviour.
- [x] #7 Manual: the spec's Fx6b rows (Hinder on Stealth; only Demoralise active; matching conditional on a casting skill via shift-click and macro) pass.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T00:57:54Z

---

OQ-36 already shows reminders on every test card, quick rolls included. Check the reminder part of criterion 3 rather than building it.

---

created: 2026-12-29T02:02:13Z

---

Implemented in 57bb1b9, review fixes in 970e22b. The predicate is `hasMatchingChoice` in `src/module/utils/roll.js`.

Criterion 1, hotbar: `game.oq.rollItem`, which hotbar macros call, never skipped the dialog, and the Items page documents that. It still always opens the dialog, so a matching choice is always offered but the predicate is not asked. Criterion 1 and story 69 are read as "every call that asks to skip the dialog"; script macros get that with `item.rollItemTest(true)`.

QA in oq-dev (2026-12-29, GM client): all Fx6b rows pass, with the Hinder effect made by hand because the shipped spell has no template yet (OQ-87). Also checked: weapon, rolled ability, Divine spell, hotbar script macros, cancelling a cast (no MP spent). Browser suite roll-dialog: 109 of 109. Not covered: Shift-clicks on an NPC sheet, a player client.

Code review (standards and spec): no defects in the code; findings in documentation, the sheet hint and tests are fixed.

---

created: 2026-12-29T02:19:15Z

---

Decided 2026-12-29: hotbar macros keep opening the dialog, like a plain click. doc-15 (story 69 and "Quick rolls") now says so; the code and the Items page already did.

---
<!-- COMMENTS:END -->
