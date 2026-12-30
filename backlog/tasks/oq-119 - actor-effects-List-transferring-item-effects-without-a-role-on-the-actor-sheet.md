---
id: OQ-119
title: >-
  actor-effects: List transferring item effects without a role on the actor
  sheet
status: To Do
assignee: []
created_date: '2026-12-30T20:28:38Z'
labels:
  - needs-triage
dependencies: []
references:
  - src/module/document/actor/base-actor.js
documentation:
  - doc-17
type: enhancement
ordinal: 119000
workflow_history:
  - at: '2026-12-30T20:28:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An item effect with `transfer` on and no OpenQuest role (made before v0.9 or by a macro) supplies conditions to the item's owner: `conditionRecords` reads core's `allApplicableEffects()`, so the token, the HUD and the condition sources view show it, and the view offers its switch. The actor sheet's 'Effects from items' reads `itemPassives`, which takes only the role `ownerWhileActive`, so it leaves the effect out. Once switched off in the view, it has no chip and no row on the actor and can be switched on again only on the item's sheet. Found in the review of OQ-64. `itemPassives` also feeds the calculations (`changingEffects`), so widening it would change more than the list.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 'Effects from items' lists every item effect that transfers to the actor, with or without a role, active or not
- [ ] #2 Its row switches, opens and deletes the effect on its item, on characters and NPCs, linked and unlinked
- [ ] #3 Effects without a role still contribute no OpenQuest changes
- [ ] #4 The Actors and Items documentation pages describe these rows
<!-- AC:END -->
