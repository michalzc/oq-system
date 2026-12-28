---
id: OQ-83
title: 'content 06: Sp2b: alternative templates, Fear and Madness'
status: In Progress
assignee:
  - '@opencode'
created_date: '2026-12-25T01:34:35Z'
updated_date: '2026-12-28T20:24:38Z'
field_updated_at:
  content: '2026-12-25T01:35:30.634Z'
  status: '2026-12-28T20:24:38.187Z'
  assignee: '2026-12-28T20:24:38.187Z'
labels:
  - chunk:Sp2
  - ready-for-agent
milestone: m-7
dependencies:
  - OQ-80
  - OQ-32
documentation:
  - doc-19
ordinal: 83000
workflow_history:
  - at: '2026-12-25T01:34:37Z'
    status: To Do
  - at: '2026-12-28T20:24:38Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster succeeds at Fear, and the Apply dialog lists each lasting branch from the Fear Effects table
with checkboxes, none ticked and Confirm disabled. The Referee ticks Shaken for a target that succeeded its Persistence
test, and that target gets −20 to all skill tests. Fear's fumble HP loss and Madness's permanent INT loss stay as manual
instructions, so nothing irreversible happens from a click. Second and last slice of chunk **Sp2**; see
the spec (doc-19), sections "Template capability extensions" (alternative templates) and "Spell batches", and user
stories 13–19, 22, 35–38.

When a snapshot holds more than one template, the review dialog lists them; Confirm needs at least one. Each chosen
template creates its own applied effect, and the deterministic effect id includes the template id. One-template snapshots
are unchanged. Before writing code, check how the application track handles several templates on one snapshot. The
non-Shaken branches are reminders.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A snapshot with several templates shows them as checkboxes, none preselected; Confirm needs at least one.
- [ ] #2 Each chosen template creates its own applied effect with its own deterministic id, so repeat clicks and double submits stay safe per branch.
- [ ] #3 One-template snapshots behave exactly as before.
- [ ] #4 The pack's Fear and Madness carry one template per lasting branch, keeping their item ids. Shaken has all skills −20. Other branches are reminders. Rules text states the one-off consequences as manual steps.
- [ ] #5 Applied-effects module tests: several templates in a snapshot, none selected refused, per-template ids.
- [ ] #6 Worked example: Fear's Shaken branch gives −20 on a skill test.
- [ ] #7 Fear and Madness flip to Assisted on the coverage page.
- [ ] #8 The Magic documentation page explains alternatives.
- [ ] #9 Manual: the spec's Sp2 "Fear card" row passes on fresh pack copies, plus Madness and a one-template spell, with a reload.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
