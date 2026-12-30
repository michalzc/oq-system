---
id: OQ-64
title: 'conditions 07: Item passives as condition sources'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:34:01Z'
updated_date: '2026-12-30T20:29:17Z'
field_updated_at:
  status: '2026-12-30T20:18:50.258Z'
  assignee: '2026-12-30T20:09:37.543Z'
  labels: '2026-12-30T20:18:50.258Z'
  content: '2026-12-30T20:29:17.305Z'
labels:
  - chunk:Cnd2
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
  - at: '2026-12-30T20:18:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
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
- [x] #1 Active item passives carrying a condition count on the HUD and show on the token, in the tracker tooltip and in the sheet summary with their item name.
- [x] #2 The sources view shows passives with their item name; "switch off" sets the passive's switch off on the item, and a switched-off or ineligible passive appears among inactive records with its reason.
- [x] #3 Switch-off follows the item's permissions; users without them see it read-only.
- [x] #4 Passives on an unlinked token's items affect only that token's actor.
- [x] #5 Condition-sources module tests: item-passive sources with item name; a suppressed passive is inactive with its reason and not counted in the HUD state.
- [x] #6 The Conditions documentation page covers passives as sources, with a creature ability recipe.
- [x] #7 Manual: the spec's Cnd2 rows "Creature ability passive carrying Paralysed" and "Readied amulet passive carrying Diseased" pass, with reloads.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-30T20:18:50Z

---

Manual QA 2026-12-30, Foundry 14, world oq-dev, GM client plus a temporary player. Linked and unlinked tokens of a character and an NPC, each step checked again after a page reload.

- Special ability passive carrying Paralysed: HUD badge 1, one token icon, tracker tooltip and sheet chip name the ability. Switched off from the condition sources view: ability kept, passive disabled, condition cleared on HUD, token, tracker and sheet. Switched on again: all restored. No effect on the actor at any point; the second unlinked token of the same actor did not change.
- Readied amulet passive carrying Diseased: shown the same way; stored, the badge and icons are gone and the view lists it as "Item not in an eligible state" (the view row by the browser suite, on a linked character).
- Player observer: rules text only, no actions. Player owner: open, switch, add marker.

Browser suites: condition-sources 83/83, item-passives 69/69, effect-editor 62/62, effect 14/14, roll-dialog 109/109. No screenshots were compared.

Review (standards and spec, against master): the switch now shows its real position on every passive row, also of an ineligible or expired one, and uses the shared `toggleEffect` handler; the recipe no longer sends the reader to the HUD to switch a passive on again. The switch works both ways in the view, although the spec lists only switching off.

Known limit, not changed: an item effect without a role that transfers (made before v0.9 or by a macro) counts as a source and has the switch, but the actor sheet's "Effects from items" does not list it. Once it is switched off and the view is closed, switch it on again on the item's sheet.

---

created: 2026-12-30T20:29:17Z

---

The known limit above, transferring item effects without a role missing from the actor sheet, is OQ-119. The undine recipe was followed as written in-world on 2026-12-30 (unlinked NPC token): every stated result appeared.

---
<!-- COMMENTS:END -->
