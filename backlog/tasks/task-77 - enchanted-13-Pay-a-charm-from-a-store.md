---
id: TASK-77
title: 'enchanted 13: Pay a charm from a store'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:24Z'
updated_date: '2026-12-25T01:35:29Z'
field_updated_at:
  content: '2026-12-25T01:35:29.631Z'
labels:
  - chunk:Ench3
  - chunk:Ench4
  - ready-for-agent
milestone: m-6
dependencies:
  - TASK-72
  - TASK-75
documentation:
  - doc-18
ordinal: 77000
workflow_history:
  - at: '2026-12-25T01:34:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A wielder with MP 1 casts the Mobility charm from the amulet's own 6-point store: the charm cast
dialog shows the payment source selector, the store pays, and personal MP stays 1. With a single-use Protection entry
that has an unpaid success, trying to cast it again from the store is refused as "pending cast"; after Pay now, the
entry is expended once. Belongs to whichever of chunks **Ench3** and **Ench4** lands second; see the
spec (doc-18), section "Delivery and dependencies", and user story 90.

Charm casting gains the same payment-source selector, per-source magnitude range, confirmation recheck and store
payment as spells, including a store on the charm's own item. The stored magnitude stays the ceiling regardless of the
store's funds.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The charm cast dialog offers personal MP (default) and accessible stores, including one on the charm's own item.
- [ ] #2 The selectable magnitude is limited by both the stored magnitude and the selected source's funds.
- [ ] #3 A store-paid charm cast charges the store only; a success expends a single-use entry once.
- [ ] #4 A pending single-use entry is blocked whichever source the second cast would use.
- [ ] #5 Quick casting a charm stays personal-only.
- [ ] #6 Spell-casting harness: charm paid from a store; pending entry blocks a second cast from another source.
- [ ] #7 Manual: the spec's Ench4 row "Single-use entry, unpaid success: try to cast it again from a store" passes, plus a store-paid Mobility cast, with reloads.
- [ ] #8 The Magic documentation page covers paying charms from a store (edit the HTML source, regenerate the journal sources).
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
