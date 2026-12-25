---
id: TASK-53
title: 'application 11: Round clocks: five-second rounds, expiry at execution start'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:41Z'
updated_date: '2026-12-25T01:35:25Z'
field_updated_at:
  content: '2026-12-25T01:35:25.958Z'
labels:
  - chunk:Clk1
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-45
documentation:
  - doc-16
ordinal: 53000
workflow_history:
  - at: '2026-12-25T01:33:43Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** In combat, each round adds five seconds of world time, once, when execution starts; declaration adds
nothing. A one-round effect applied during round R's execution survives the next declaration and expires when
execution of R+1 starts. One applied while R+1 is being declared lasts through R+1 and expires when R+2 starts.
Expired effects stay visible and inactive until removed, and the Effects list shows remaining rounds and the expired
state. A round effect applied outside combat warns, in the dialog and on the sheet, that it won't expire automatically;
one whose combat ended or was deleted shows "combat ended" and stays until ended or edited. Effects with no clock never
expire. First slice of chunk **Clk1**; see the spec (doc-16), section "Clocks (Clk1)", and user stories 63–65,
69–73.

The system sets round time to five seconds and turn time to zero. Applied effects get core duration fields from their
recorded round duration and confirmed start; the declaration workflow's round-start dispatch at execution expires them.
The pure module computes start and deadline including the declaration rule, remaining rounds, and which round effects
lost their combat. Before writing code, check in the v14 sources how core computes round-based expiry from the start
round and which lifecycle event expires it under the system's declaration dispatch. Expiry here only marks the effect
expired; HP/MP adjustment and reload catch-up are ticket 13.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Round time is five seconds and turn time zero; starting execution advances world time by five seconds once, declaration advances nothing.
- [ ] #2 Applied round effects carry core duration fields; they expire at the start of execution of the round after the last covered round, never at declaration.
- [ ] #3 An application confirmed during declaration starts in the round being declared.
- [ ] #4 Expired effects are inactive, visible and removable; the Effects list shows remaining rounds and the expired state.
- [ ] #5 Round effects confirmed outside combat warn in the dialog and on the sheet; round effects whose combat ended or was deleted show "combat ended" and stay.
- [ ] #6 Applied-effects module tests: round start and deadline including the declaration rule; remaining rounds; round effects whose combat is gone.
- [ ] #7 Combat test file: entering declaration neither advances world time nor dispatches round-start expiry; starting execution of R+1 advances world time by 5 seconds once and dispatches the event that expires a one-round effect from round R.
- [ ] #8 The Combat documentation page explains five-second rounds and expiry at execution start.
- [ ] #9 Manual: the spec's Clk1 rows "Combat in round R execution", "Combat in declaration for R+1", "Indefinite reminder" and "Round effect, combat deleted" pass, with reloads.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
