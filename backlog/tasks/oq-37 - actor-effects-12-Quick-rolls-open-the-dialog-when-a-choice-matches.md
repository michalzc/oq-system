---
id: OQ-37
title: 'actor-effects 12: Quick rolls open the dialog when a choice matches'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:12Z'
updated_date: '2026-12-29T01:49:38Z'
field_updated_at:
  content: '2026-12-29T00:57:54.242Z'
  status: '2026-12-29T01:49:38.182Z'
  assignee: '2026-12-29T01:49:38.182Z'
labels:
  - chunk:Fx6b
  - ready-for-agent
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
- [ ] #1 Sheet shift-click, macro and hotbar calls, and quick casting of MP spells all consult the same pure predicate.
- [ ] #2 A matching conditional opens that path's normal dialog; no match keeps the roll quick.
- [ ] #3 Quick result cards carry reminders (and the applied unconditional magic modifier, as normal cards do).
- [ ] #4 Non-rolled Divine casting is unchanged.
- [ ] #5 Roll test file: the predicate (matching conditional → dialog; unconditional-only or reminder-only → quick).
- [ ] #6 The Rolls documentation page explains quick-roll behaviour.
- [ ] #7 Manual: the spec's Fx6b rows (Hinder on Stealth; only Demoralise active; matching conditional on a casting skill via shift-click and macro) pass.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T00:57:54Z

---

OQ-36 already shows reminders on every test card, quick rolls included. Check the reminder part of criterion 3 rather than building it.

---
<!-- COMMENTS:END -->
