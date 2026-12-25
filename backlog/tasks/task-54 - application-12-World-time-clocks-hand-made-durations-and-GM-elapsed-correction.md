---
id: TASK-54
title: >-
  application 12: World-time clocks, hand-made durations and GM elapsed
  correction
status: To Do
assignee: []
created_date: '2026-12-25T01:33:43Z'
updated_date: '2026-12-25T01:35:26Z'
field_updated_at:
  content: '2026-12-25T01:35:26.129Z'
labels:
  - chunk:Clk1
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-53
documentation:
  - doc-16
ordinal: 54000
workflow_history:
  - at: '2026-12-25T01:33:45Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A ten-minute effect applied at world time T expires when 600 seconds pass, in or out of combat,
without waiting for any combatant's turn. The Effects list shows remaining time. The applied duration starts at
confirmation; a GM can enter time already elapsed in the review dialog (rounds or world time), moving the start back,
so an application confirmed three rounds late has a deadline three rounds earlier. A Referee can also give effects they
create by hand a duration (clock, amount, start) in the effect editor and edit it later. Second slice of chunk
**Clk1**; see the spec (doc-16), section "Clocks (Clk1)", and user stories 66–69.

World-time clocks use core duration fields with no expiry event, so they expire on elapsed time alone. One clock per
effect; no conversion between clocks. Before writing code, check in the v14 sources which core duration fields give a
world-time clock with no expiry event.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Applied world-time effects carry core duration fields from the recorded duration and confirmed start and expire on elapsed world time alone.
- [ ] #2 The Effects list shows remaining world time.
- [ ] #3 The review dialog shows a GM-only "already elapsed" field for the effect's clock that moves the start back.
- [ ] #4 The effect editor offers duration controls (clock, amount, start) for actor effects; hand-made effects expire like applied ones.
- [ ] #5 Applied-effects module tests: world-time start and deadline, remaining time, GM elapsed correction for both clocks.
- [ ] #6 The Combat documentation page covers world-time durations and editing durations by hand.
- [ ] #7 Manual: the spec's Clk1 rows "Ten-minute effect applied at world time T" and "Application confirmed 3 rounds late" pass, plus a hand-made effect with a duration.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
