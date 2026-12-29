---
id: OQ-117
title: 'NPC sheet: show weapons whose skill is missing'
status: To Do
assignee: []
created_date: '2026-12-29T00:15:17Z'
labels:
  - needs-triage
dependencies: []
type: bug
ordinal: 117000
workflow_history:
  - at: '2026-12-29T00:15:19Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A weapon with no corresponding skill, or one naming a skill the actor does not have, is not listed on the NPC sheet at all, so its damage cannot be rolled nor the weapon edited or deleted from there. On a character it is missing from the Combat tab but listed under Equipment. `getWeaponBySkills` in `src/module/sheet/actor/actor-base-sheet.js` drops every group without a skill. Found during OQ-35 QA in oq-dev: an NPC with such a sword had a correct prepared damage formula and no row on its sheet.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The NPC sheet and the character Combat tab list weapons without a matching skill, with their damage, edit and delete controls.
- [ ] #2 Weapons with a skill stay grouped under it as now.
- [ ] #3 Manual: on a character and an NPC, a weapon with a blank and one with an unknown skill reference are listed and their damage can be rolled.
- [ ] #4 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
