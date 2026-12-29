---
id: OQ-42
title: 'actor-effects 17: Item-driven maximum/current transitions'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:22Z'
updated_date: '2026-12-29T14:39:12Z'
field_updated_at:
  status: '2026-12-29T14:39:12.735Z'
  assignee: '2026-12-29T14:07:32.461Z'
  content: '2026-12-29T14:39:12.735Z'
  labels: '2026-12-29T14:39:12.735Z'
labels:
  - chunk:Fx4
  - chunk:Itm2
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
  - at: '2026-12-29T14:39:12Z'
    author: '@claude'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6]}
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
- [x] #1 Passive switch toggles, item state changes and creation or deletion of items carrying passives trigger the same before/after effective-maximum comparison on the initiating client, with one follow-up actor update when the maximum changed.
- [x] #2 Preparation, reload, re-render and other clients never adjust. Temporary pools are untouched.
- [x] #3 Changes to item state that leave the effective maximum unchanged move no points.
- [x] #4 The Actors documentation page notes that item passives move current points like actor effects.
- [x] #5 Manual: a ring with a +4 HP maximum passive on HP 6/10: ready (10/14), store (6/10), ready again (10/14, not more), switch off and on, delete the ring, reload between steps; repeated on an unlinked token.
- [x] #6 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-29T14:39:12Z

---

Manual QA, 2026-12-29: Foundry 14.371, world oq-dev, a page reload between steps.
- Ring with +4 HP maximum on HP 6/10, sequence ready, store, ready, switch off, switch on, delete: 10/14, 6/10, 10/14, 6/10, 10/14, 6/10 on a linked character, an unlinked NPC and an unlinked character. Temporary HP 4 stayed 4 (linked character and unlinked character).
- The first run failed on unlinked tokens: switching the passive after a reload left a wrong maximum (6/14) and further clicks lost HP. Core keeps the item and its delta entry as separate copies after a load, so the next actor write reverted the effect. Fixed in db56752 for every operation on an item's effects; it also affected other passives such as AP. See docs/foundry-v14-notes.md, Unlinked tokens. The steps above were repeated on both unlinked tokens after the fix, with and without reloads.
- MP maximum +3: 9/13 and 6/10. HP maximum -3: 3/7 and 6/10.
- Second client (GM and player each acting): only the initiating client sent the one follow-up update.
- Browser suites on the final code: effect 14, item-passives 69, roll-dialog 109, all passed.
- Not checked in-world: two clients acting at the same time; a negative maximum reaching the zero floor (unit tested).

Review (Standards and Spec, since b9506a6), accepted as they are:
- Creating an actor that already has items (duplicate, import, default items) moves no points; the Actors page says so.
- User story 36 floors each transition at zero, so storing and readying an item with a large negative maximum can gain HP (1/10, then 0/2, then 8/10 under -8).
- A modifyBatch that combines an item change with an HP write is unsupported; noted in docs/agents/effects.md.
Open doubt: a future migration that changes an item passive's maximum may move points when it is stored. Read from the code, not tested.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Switching, editing, creating or deleting item passives, and item state changes, move current HP and MP with their maximums, on linked actors and unlinked tokens.
<!-- SECTION:FINAL_SUMMARY:END -->
