---
id: TASK-75
title: 'enchanted 11: Unpaid charm casts and the pending-entry block'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:21Z'
updated_date: '2026-12-25T01:35:29Z'
field_updated_at:
  content: '2026-12-25T01:35:29.296Z'
labels:
  - chunk:Ench4
  - ready-for-agent
milestone: m-6
dependencies:
  - TASK-74
  - TASK-70
documentation:
  - doc-18
ordinal: 75000
workflow_history:
  - at: '2026-12-25T01:34:22Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A wielder casts the single-use Protection charm and succeeds, but their MP drops during dice
resolution, so the card is unpaid and the entry is **not** yet expended. The Charms group shows the entry blocked with
"pending cast", and casting it again is refused. After Pay now, the entry is expended exactly once, even if Pay now or
Finish is repeated or the world reloads. Voiding the cast leaves the entry available again. Third slice of chunk
**Ench4**; see the spec (doc-18), sections "Cast operation (Ench2)" (Idempotent steps, Serialization) and "Charms
(Ench4)" (Casting), and user stories 95–96.

Expending the entry follows the success-only rule as a remaining step after payment or adjudicated payment. The entry's
recorded expending operation id is the marker a retry consults, so settlement and expenditure happen together and never
twice. A single-use entry with an incomplete (pending or unpaid) operation on its owning actor can't be cast again.
Operation records copied from another actor are inert and don't block the copy's entries.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An unpaid successful charm cast doesn't expend its entry; Pay now or adjudicated payment expends it once; void leaves it unexpended.
- [ ] #2 Finish after a failed entry write expends it without paying again; a retry never expends twice.
- [ ] #3 A single-use entry with a pending or unpaid operation shows "pending cast" and can't be cast again.
- [ ] #4 Inert operation records copied with an actor don't block that actor's entries.
- [ ] #5 Magic-store module tests: remaining steps for charm operations (paid but not expended, expended but card missing); pending-entry blocking; inert copies don't block.
- [ ] #6 Spell-casting harness: unpaid success leaves the entry; Pay now expends once; pending entry blocks a second cast.
- [ ] #7 Manual: the spec's Ench4 row "Single-use entry, unpaid success" passes with a personal second attempt (the store variant is ticket 13), with reloads.
- [ ] #8 The Magic documentation page covers unpaid charm casts (edit the HTML source, regenerate the journal sources).
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
