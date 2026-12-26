---
id: TASK-59
title: >-
  conditions 02: Condition sources, removal notification and sheet condition
  summary
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:52Z'
updated_date: '2026-12-26T23:07:33Z'
field_updated_at:
  status: '2026-12-26T22:58:22.633Z'
  assignee: '2026-12-26T22:48:10.999Z'
  labels: '2026-12-26T22:58:22.633Z'
  content: '2026-12-26T23:07:33.926Z'
labels:
  - chunk:Cnd1
milestone: m-5
dependencies:
  - TASK-58
  - TASK-26
documentation:
  - doc-17
ordinal: 59000
workflow_history:
  - at: '2026-12-25T01:33:54Z'
    status: To Do
  - at: '2026-12-26T22:48:10Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T22:58:22Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** An actor has a hand-made "Ghoul venom" effect carrying Paralysed and a standalone Paralysed marker.
The Referee removes the standalone marker from the HUD: the venom effect is untouched, a notification names it as
still supplying Paralysed, and the Paralysed icon stays. On the actor's sheet, the Effects list opens with a
**condition summary**: one chip per active condition with its icon and label, and a tooltip listing its active sources
and the palette rules summary. Each effect row shows the markers it carries. Disabled records stay listed with their
inactive reason and supply no chip. Second slice of chunk **Cnd1**; see the spec (doc-17), sections "Pure
condition-sources module (the seam)", "Markers and standalone markers" (removal notification) and "Display surfaces"
(actor sheet), and user stories 6, 7, 24–26, 44, 45.

This slice creates the main seam: a pure condition-sources module, free of Foundry calls at import time, taking the
palette and the actor's effect records as plain data (id, name, icon, source name, statuses, whether it has curated
changes, show-icon setting, whether it is temporary, active state and inactive reason, owner kind: actor or item with
item id and name, and whether its id is a palette standalone id). This ticket gives it:

- **active sources per condition**: each palette condition and each out-of-palette stored status, with its active
  sources classified as standalone marker, actor effect or item passive. Disabled, suppressed and expired records are
  excluded and returned separately with their reason. Item passives and expiry arrive with later tracks, but the
  module handles them from plain data now and the tests cover them;
- **summary data** for the sheet chips (and later the tracker tooltips): per condition, its label, rules summary and
  source names;
- **toggle plan** for a HUD click or a defeated toggle, in its Cnd1 form: create standalone, remove standalone, or
  remove standalone and report the remaining sources. Ticket 06 adds "open the sources view".

The status toggle keeps core behaviour for the standalone marker; the system only adds the notification. Before writing
code, check in the v14 sources whether an effect's active state already excludes expired effects (read the v14 notes
doc first).

**Dependency notes:** 01 (Condition palette replaces the core status list),
actor-effects 01 (Effects list with reminder-only effects) (TASK-26),
which adds the Effects list this ticket extends
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Removing a standalone marker from the HUD or unmarking defeated from the tracker, while other active sources still supply the condition, removes only the standalone marker and shows a notification naming those sources.
- [x] #2 The Effects list on characters and NPCs opens with the condition summary chips; each chip's tooltip lists active sources and the rules summary. Effect rows show their markers (palette icon and label).
- [x] #3 Disabled effects carrying a condition stay listed with their reason and supply no chip.
- [x] #4 Effects with statuses outside the palette (Stunned, Shocked) stay listed with their stored icon and status and appear in the summary under their stored status id; they have no HUD entry.
- [x] #5 Everything acts on the token's actor, which for an unlinked token is its synthetic actor.
- [x] #6 Condition-sources module tests (new test file): active sources per condition with standalone, actor-effect and item-passive sources; exclusion of disabled, suppressed and expired records with their reason; multi-status effects; out-of-palette stored statuses; summary data; toggle plans for off, standalone only, and removal with remaining sources (including Dead from the defeated toggle).
- [x] #7 The Actors documentation page explains the condition summary and row markers (edit the HTML source and regenerate the journal sources).
- [x] #8 Manual: the spec's Cnd1 rows "Character, skill 60: add standalone Prone" (now including the sheet chip), "Actor with a hand-made Ghoul venom effect carrying Paralysed" (the venom effect is created by giving a reminder-only effect the status from the browser console or a macro until ticket 03 adds the editor field) and "v0.8 world" (the old Dead marker notification and the Stunned effect) pass, on a character and an NPC, linked and unlinked, with reloads.
- [x] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-26T22:58:22Z

---

Manual QA 2026-12-26, Foundry 14.371, world oq-dev, GM client. Character and NPC, linked and unlinked, with effects stored before a reload. All fixtures removed.
- Prone from the HUD: chip on the sheet, tooltip with the rules summary and "Standalone marker"; icon in the tracker; kept after reload; skill test at 60.
- "Ghoul venom" carrying Paralysed plus a standalone Paralysed: removing the marker from the HUD keeps the venom and its chip, and a notification names it.
- Old Dead effect (random id): unmarking defeated in the tracker names it, with or without a standalone Dead; the combatant stays defeated until it is deleted. Stunned stays listed under "stun" with its own icon.
- Disabled effect: listed as Disabled with its marker, no chip. Another token of the same actor and the base actor unchanged. Legacy transferred item effect: chip naming the item.
Not covered: the venom's own icon is not drawn on the token, as it has no duration (icon visibility is TASK-61). The v0.8 rows used core status ids and random ids, not a world saved by v0.8. No player client.

---

author: @claude
created: 2026-12-26T22:58:22Z

---

Review 2026-12-26 (standards and spec): no blocking findings. Fixed: two sentences of the documentation, expired before disabled as the inactive reason (as on receipts), wording of the record types. Left: a disabled effect bound to a missing skill still reads "Missing target" in its row, the documented precedence of effectListEntry.
Checked in the v14 sources: an effect's `active` already excludes expired effects.
Found, not caused by this ticket (reproduced on a master build): Foundry 14.371 does not store two or more effects created in one call as the first write to a new unlinked token. The Apply effect dialog creates effects that way. See docs/foundry-v14-notes.md, Unlinked tokens.

---

author: @claude
created: 2026-12-26T23:07:33Z

---

Correction to the Foundry finding above: the batch is lost only while the server stores no delta for the token, that is, when the token is named like its actor and its actor was never written to. Tokens with a name of their own are not affected.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A pure module (utils/condition-sources.js) decides which effects supply which conditions, the sheet summary, row markers and the toggle plan. OQBaseActor#toggleStatusEffect names the remaining sources after a marker is removed. The Effects list opens with condition chips and shows markers under each row.
<!-- SECTION:FINAL_SUMMARY:END -->
