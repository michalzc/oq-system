---
id: OQ-64
title: 'conditions 07: Item passives as condition sources'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:34:01Z'
updated_date: '2026-12-30T20:09:37Z'
field_updated_at:
  content: '2026-12-25T01:35:27.641Z'
  status: '2026-12-30T20:09:37.543Z'
  assignee: '2026-12-30T20:09:37.543Z'
labels:
  - chunk:Cnd2
  - ready-for-agent
milestone: m-5
dependencies:
  - OQ-63
  - OQ-41
documentation:
  - doc-17
ordinal: 64000
workflow_history:
  - at: '2026-12-25T01:34:03Z'
    status: To Do
  - at: '2026-12-30T20:09:37Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A creature's special ability has an "owner while active" passive carrying Paralysed. The token shows
the Paralysed icon, the tracker tooltip and the sheet chip name the ability, and the HUD shows Paralysed source-backed
with a badge of 1. From the condition sources view the Referee switches the passive off: the ability item stays, the
condition clears, and switching it back on restores it. A readied amulet's passive carrying Diseased disappears from the
HUD and token once the amulet is stored, and the view lists it as inactive (item not in an eligible state). Second and
last slice of chunk **Cnd2**; see the spec (doc-17), sections "Source-aware controls (Cnd2)" (passive switch-off)
and "Display surfaces", and user stories 27, 34, 36, 37.

Passive records reach the condition-sources module with owner kind "item", the item id and name, and their suppression
as inactive reason; the module already classifies them (ticket 02). Switching off writes the passive's switch on its
item, following the item's permissions; it never deletes the item and never creates an actor-owned mirror. "Open" on a
passive opens its definition on the item.

**Dependency notes:** 06 (Source-aware HUD and condition sources view),
actor-effects 16 (Creature ability passives) (OQ-41),
which closes Itm2 (owner passives from items and abilities)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Active item passives carrying a condition count on the HUD and show on the token, in the tracker tooltip and in the sheet summary with their item name.
- [ ] #2 The sources view shows passives with their item name; "switch off" sets the passive's switch off on the item, and a switched-off or ineligible passive appears among inactive records with its reason.
- [ ] #3 Switch-off follows the item's permissions; users without them see it read-only.
- [ ] #4 Passives on an unlinked token's items affect only that token's actor.
- [ ] #5 Condition-sources module tests: item-passive sources with item name; a suppressed passive is inactive with its reason and not counted in the HUD state.
- [ ] #6 The Conditions documentation page covers passives as sources, with a creature ability recipe.
- [ ] #7 Manual: the spec's Cnd2 rows "Creature ability passive carrying Paralysed" and "Readied amulet passive carrying Diseased" pass, with reloads.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
