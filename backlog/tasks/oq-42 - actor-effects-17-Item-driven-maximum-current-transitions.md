---
id: OQ-42
title: 'actor-effects 17: Item-driven maximum/current transitions'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:22Z'
updated_date: '2026-12-29T14:07:32Z'
field_updated_at:
  content: '2026-12-25T01:35:24.072Z'
  status: '2026-12-29T14:07:32.461Z'
  assignee: '2026-12-29T14:07:32.461Z'
labels:
  - chunk:Fx4
  - chunk:Itm2
  - ready-for-agent
milestone: m-3
dependencies:
  - OQ-30
  - OQ-40
documentation:
  - doc-15
ordinal: 42000
workflow_history:
  - at: '2026-12-25T01:33:23Z'
    status: To Do
  - at: '2026-12-29T14:07:32Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** An owner passive that changes the HP or MP normal maximum moves current points exactly like an
actor effect does. Its switch, a change of the item's state, and creating or deleting the item each cause one
transition. Equipping, toggling and reloading never create temporary points or repeat an adjustment, so passives can't
be farmed for HP. This wires item-driven transitions, which the spec gives to whichever of **Fx4** and **Itm2** lands
second; ship it in that chunk's PR. See the spec (doc-15), section "Maximum/current transitions (Fx4)", and user
stories 37, 38, 85.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Passive switch toggles, item state changes and creation or deletion of items carrying passives trigger the same before/after effective-maximum comparison on the initiating client, with one follow-up actor update when the maximum changed.
- [ ] #2 Preparation, reload, re-render and other clients never adjust. Temporary pools are untouched.
- [ ] #3 Changes to item state that leave the effective maximum unchanged move no points.
- [ ] #4 The Actors documentation page notes that item passives move current points like actor effects.
- [ ] #5 Manual: a ring with a +4 HP maximum passive on HP 6/10: ready (10/14), store (6/10), ready again (10/14, not more), switch off and on, delete the ring, reload between steps; repeated on an unlinked token.
- [ ] #6 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
