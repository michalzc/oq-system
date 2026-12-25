---
id: TASK-55
title: 'application 13: Expiry moves HP/MP once, and the GM catches up after a reload'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:45Z'
updated_date: '2026-12-25T01:35:26Z'
field_updated_at:
  content: '2026-12-25T01:35:26.295Z'
labels:
  - chunk:Clk1
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-54
  - TASK-30
documentation:
  - doc-16
ordinal: 55000
workflow_history:
  - at: '2026-12-25T01:33:46Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A creature at HP 10/14 under a +4 HP maximum effect, with a temporary-HP pool B=3, has the effect's
deadline pass while nobody is connected. When the GM loads the world, the effect is marked expired and HP becomes 6/10
with B=3 untouched; reloading again changes nothing. Effects that expire while the GM is connected adjust current points
the same way, exactly once, like disabling them. Third and last slice of chunk **Clk1**; see the spec (doc-16),
section "Clocks (Clk1)" (expiry transitions and catch-up), and user stories 74, 75.

Expiry is a lifecycle event for the actor-effects maximum/current transition, run once by the active GM that persists
the expiry. On ready, the active GM asks the pure module for effects past their deadline but not marked expired, on
world actors and on unlinked token actors in every scene, marks them expired and runs their transitions once. A
persisted expired state is never processed again. Before writing code, check in the v14 sources whether core's registry
already covers unlinked token actors on inactive scenes.

**Dependency notes:** 12 (World-time clocks), actor-effects 05 (HP/MP maximum effects move current
points) (TASK-30) (closes Fx4)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Expiry of an effect that changed an HP or MP maximum runs the maximum/current transition once, in the active GM's expiry write; other clients never adjust.
- [ ] #2 On world ready the active GM catches up elapsed but unmarked effects on world actors and on unlinked token actors in every scene, once.
- [ ] #3 Already expired effects and effects without a clock are never processed.
- [ ] #4 Applied-effects module tests: catch-up selection (elapsed but unmarked, already marked, no clock, combat gone).
- [ ] #5 The Combat documentation page explains catch-up on load.
- [ ] #6 Manual: the spec's Clk1 row "HP 10/14 under a +4 maximum effect, deadline passed while offline, pool B=3" passes on a world actor and an unlinked token on an inactive scene, with a second reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
