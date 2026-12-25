---
id: TASK-76
title: 'enchanted 12: Apply effect from a charm card'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:23Z'
updated_date: '2026-12-25T01:35:29Z'
field_updated_at:
  content: '2026-12-25T01:35:29.464Z'
labels:
  - chunk:Ench4
  - ready-for-agent
milestone: m-6
dependencies:
  - TASK-74
  - TASK-44
  - TASK-46
documentation:
  - doc-18
ordinal: 76000
workflow_history:
  - at: '2026-12-25T01:34:24Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** The wielder's successful Protection charm cast at magnitude 2 posts a card offering **Apply effect**.
The ally's owner applies it and the ally gains Protection with magnitude 2. Applying never pays MP or expends another
entry. Later the amulet is expended, unequipped and deleted: the applied effect stays, and the card still applies from
its snapshot. An ally who already has Protection from a learned spell sees the review offer keep or replace, because
both share the same template key. Completes chunk **Ench4**; see the spec (doc-18), sections "Charms (Ench4)" (Card
and snapshot, No automatic behavior), and user stories 97–101.

The success card carries App1's cast snapshot built from the entry: entry and item names and identities, cast
magnitude, and the entry's templates with their origin template key. Apply effect is enabled once the operation is
settled, using the same gate as spell cards. The snapshot is independent of later entry or item changes.

**Dependency notes:** 10 (Cast a charm with the wielder's skill), application 02 (Apply effect from a successful spell
card) (TASK-44), application 04 (Conflict
review) (TASK-46), so the duplicate row can be verified
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Successful and critical charm cards with templates store a cast snapshot and offer Apply effect once settled; failed and fumbled charm cards don't.
- [ ] #2 Applying uses the snapshot's magnitude and templates, never pays, casts or expends anything.
- [ ] #3 The card keeps applying after the entry or item is edited, expended or deleted.
- [ ] #4 Effects already applied from a charm stay when the charm is expended, unequipped or given away.
- [ ] #5 Charm templates carry the source spell's template key, so application review treats them as duplicates of the learned spell's effects.
- [ ] #6 Applied-effects or magic-store module tests: snapshot built from an entry, with the origin template key.
- [ ] #7 Manual: the spec's Ench4 rows "Amulet (readied) with single-use Protection 3 charm" (Apply with magnitude 2), "Protection applied from a charm card" and "Ally has learned-Protection effect" pass, with reloads.
- [ ] #8 The Magic documentation page covers applying charm effects (edit the HTML source, regenerate the journal sources).
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
