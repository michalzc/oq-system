---
id: TASK-56
title: 'application 14: Vigour grants a temporary-HP pool linked to its effect'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:47Z'
updated_date: '2026-12-25T01:35:26Z'
field_updated_at:
  content: '2026-12-25T01:35:26.466Z'
labels:
  - chunk:Clk2
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-45
  - TASK-22
documentation:
  - doc-16
ordinal: 56000
workflow_history:
  - at: '2026-12-25T01:33:48Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A recipient at HP 6/10 with pool B=3 receives Vigour magnitude 6. Applying creates the applied effect
and a new temporary-HP pool of 10 (2 × magnitude, capped at the normal HP maximum) after B, labelled with the source
and linked to the effect: HP 6/10, B=3. Damage takes the Vigour pool in its FIFO place before ordinary HP. Ending
Vigour removes only its remaining pool; other pools and ordinary HP are untouched. Reopening the card, retrying or
reloading never refills the pool; a new grant needs an explicit new application and joins the end of the queue. First
slice of chunk **Clk2**; see the spec (doc-16), section "Vigour (Clk2)", and user stories 76–78, 80–82.

A template can carry a **temporary HP grant** definition (2 per magnitude, capped at the recipient's normal HP
maximum), stored apart from its curated changes and recorded in the snapshot; the cap is resolved per recipient at
application. After creating the applied effect the writer grants the pool through the resources track's actor-level
interface, with an optional effect link on the pool record, and the receipt records the grant as done, so a retry after
a failed grant finishes only the grant. Deleting the linked effect removes its pool in the same client action.
Suspension while disabled and discard on expiry are ticket 15.

**Dependency notes:** 03 (Application receipts, repeat clicks and the double-submit guard), resources 04 (Temporary HP on the
token HUD and canvas bar) (TASK-22) (closes Res1)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Templates can define a temporary HP grant; the snapshot records it and the plan resolves `min(2 × magnitude, normal HP maximum)` per recipient.
- [ ] #2 A confirmed new application grants one pool at the end of the queue, labelled with the source name and linked to the applied effect's id; the receipt records the grant.
- [ ] #3 Repeat clicks, retries and reloads never grant again; a retry after a failed grant completes only the grant.
- [ ] #4 Deleting the linked effect removes its pool and nothing else.
- [ ] #5 The pool editor shows the link; manual correction of a linked pool keeps working.
- [ ] #6 The SRD Vigour spell ships with its template; the coverage inventory row is updated once it exists.
- [ ] #7 Applied-effects module tests: Vigour's capped grant; outcomes and retry set when the grant fails after the effect was created.
- [ ] #8 Resource-points module tests: removing a linked pool leaves the others.
- [ ] #9 The Magic documentation page explains Vigour's pool.
- [ ] #10 Manual: the spec's Clk2 rows "HP 6/10, pool B=3: Apply Vigour magnitude 6", "HP 6/10, Vigour 4: take 3 damage; end Vigour" and "Vigour applied: reopen card, retry, reload" pass.
- [ ] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
