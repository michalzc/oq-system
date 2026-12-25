---
id: TASK-57
title: 'application 15: Disabled or expired Vigour suspends or discards its pool'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:48Z'
updated_date: '2026-12-25T01:35:26Z'
field_updated_at:
  content: '2026-12-25T01:35:26.634Z'
labels:
  - chunk:Clk2
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-56
  - TASK-55
documentation:
  - doc-16
ordinal: 57000
workflow_history:
  - at: '2026-12-25T01:33:50Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** With HP 6/10, Vigour pool A=4 first and pool B=3 second, disabling Vigour suspends A: taking 5
damage empties B and drops HP to 4/10 while A keeps its 4 unavailable. Re-enabling restores exactly 4 in A's original
first place. A suspended Vigour whose deadline passes is expired and its pool discarded; re-enabling or reloading
recreates nothing. Second and last slice of chunk **Clk2**; see the spec (doc-16), section "Vigour (Clk2)", and
user stories 79, 80.

Preparation derives each linked pool's availability from its effect (unavailable while disabled, suppressed or
expired); nothing about availability is stored. The resource-points module's spend operation skips unavailable pools
without changing their position. Expiry removes linked pools in the active GM's expiry write, catch-up removes them too,
and catch-up removes linked pools whose effect no longer exists.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Linked pool availability is derived in preparation from the effect's state; the sheet total counts only available points.
- [ ] #2 Spending skips unavailable pools and keeps their position; restoring availability returns exactly the remainder.
- [ ] #3 Expiry and catch-up discard the linked pool once; orphaned linked pools are removed by catch-up.
- [ ] #4 The pool editor shows the suspended state.
- [ ] #5 Resource-points module tests: spending skips unavailable linked pools and keeps their position; restoring availability returns exactly the remainder.
- [ ] #6 Applied-effects module tests: catch-up selection of orphaned linked pools.
- [ ] #7 The Magic documentation page covers suspended and expired Vigour.
- [ ] #8 Manual: the spec's Clk2 rows "Disable Vigour; take 5; enable" and "Vigour suspended, deadline passes" pass, with reloads, on a linked and an unlinked token.
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
