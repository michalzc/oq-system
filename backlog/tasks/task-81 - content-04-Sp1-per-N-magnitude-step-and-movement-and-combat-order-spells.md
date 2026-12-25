---
id: TASK-81
title: 'content 04: Sp1: per-N-magnitude step and movement and combat order spells'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:31Z'
updated_date: '2026-12-25T01:35:30Z'
field_updated_at:
  content: '2026-12-25T01:35:30.296Z'
labels:
  - chunk:Sp1
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-28
  - TASK-32
documentation:
  - doc-19
ordinal: 81000
workflow_history:
  - at: '2026-12-25T01:34:33Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster succeeds at Haste magnitude 3 and clicks **Apply effect**: the recipient's movement rises by
3m and combat order by 10, because the order bonus counts only full pairs of magnitude. Close Combat tests and Master
status don't change. Mobility, Slow, Hamper and Rout work the same way from the pack, with Slow never below 1m and Hamper
never below 0m. This is chunk **Sp1**; see the spec (doc-19), sections "Template capability extensions" (per-N step),
"Template authoring rules" and "Spell batches", and user stories 13–19, 22–27.

A per-magnitude value may carry a step N: contribution = value × floor(magnitude / N), default 1. The editor offers it
and snapshot resolution computes it, so a recorded card keeps the resolved number.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Per-magnitude template values can have a step N in the editor and data model; the default is 1 and existing templates are unchanged.
- [ ] #2 Snapshot resolution applies the step and rounds odd magnitudes down.
- [ ] #3 The pack's Mobility, Slow, Haste, Hamper and Rout carry the templates in the spec's Sp1 table, keeping their item ids. Durations come from each spell's Duration trait.
- [ ] #4 Rout's rules text carries the unit cap, escape direction, no defence and attacks through blockers.
- [ ] #5 Applied-effects module tests cover the step: magnitude 2 and 3 with N 2; default N.
- [ ] #6 Worked examples: the spec's Sp1 rows (MR 15 with Haste 3, Hamper 3 and Slow 8; MR 4 with Hamper 6).
- [ ] #7 Mobility, Slow, Haste and Hamper flip to Automated and Rout to Assisted on the coverage page.
- [ ] #8 The Magic documentation page explains the step.
- [ ] #9 Manual: on fresh pack copies, every Sp1 row passes, including Close Combat 50 with Haste 3 declared (order 60, test still 50, not Master), on a character and an NPC with a reload.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
