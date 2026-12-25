---
id: TASK-72
title: 'enchanted 08: Store payment: stale choices, unpaid stores and recovery'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:15Z'
updated_date: '2026-12-25T01:35:28Z'
field_updated_at:
  content: '2026-12-25T01:35:28.802Z'
labels:
  - chunk:Ench3
  - ready-for-agent
milestone: m-6
dependencies:
  - TASK-71
  - TASK-70
documentation:
  - doc-18
ordinal: 72000
workflow_history:
  - at: '2026-12-25T01:34:17Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player selects the ring in the cast dialog, unreadies it in another window, then confirms: the
cast is refused before rolling with "store not equipped", and nothing changes. With a 4-point store and a cost-4 cast,
spending 2 from the store while the dice are resolved makes the card unpaid from that store; personal MP is not touched.
After refilling the store, Pay now pays from the ring once. Two casts from one ring confirmed in turn are paid one after
the other. Completes chunk **Ench3**; see the spec (doc-18), sections "Store payment in the cast dialog (Ench3)",
"Cast operation (Ench2)" (Unpaid, Idempotent steps, Serialization), and user stories 65–67.

On confirmation the casting code rechecks the actor, the store item's identity, its accessibility and affordability at
the chosen magnitude, and refuses a stale choice with what changed. It never lowers the magnitude or switches source.
At payment time a store that is gone, inaccessible or short makes the operation unpaid; there is no fallback to
personal MP. The store item records the operation ids it has been debited for in the same update as the debit, so Pay
now and Finish from a store are idempotent like personal payment.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A stale store choice at confirmation (removed, given away, unequipped, expended, stack above one, unaffordable) is refused before rolling with what changed; nothing is written.
- [ ] #2 A store emptied, removed or made inaccessible during dice resolution makes the cast unpaid from that store; personal MP is never used instead.
- [ ] #3 Pay now and Finish retry the recorded store only; a retry after the store was debited doesn't debit again.
- [ ] #4 Two casts from one store in one client are paid in turn against the current balance.
- [ ] #5 Magic-store module tests: payment possible or not for a store source in each access state; remaining steps with a store debit marker.
- [ ] #6 Spell-casting harness: stale store refused without rolling; store emptied during dice → unpaid, no personal fallback; two casts from one store serialize; retry after store debit doesn't debit twice.
- [ ] #7 Manual: the spec's Ench3 rows "Store selected in dialog: unready the item, then confirm" and "Store 4, cost 4: spend 2 from store during dice resolution" pass, plus Pay now from the store after a refill, with reloads.
- [ ] #8 The Magic documentation page covers unpaid store casts (edit the HTML source, regenerate the journal sources).
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
