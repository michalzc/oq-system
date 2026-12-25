---
id: TASK-100
title: 'content 23: Ab4: werewolf'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:06Z'
updated_date: '2026-12-25T01:35:33Z'
field_updated_at:
  content: '2026-12-25T01:35:33.539Z'
labels:
  - chunk:Ab4
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-94
  - TASK-28
  - TASK-29
  - TASK-41
documentation:
  - doc-19
ordinal: 100000
workflow_history:
  - at: '2026-12-25T01:35:07Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee drops Wolf Form on a human-form werewolf with STR 14, INT 13 and movement 15, and switches it
on: STR 28, INT 6, movement 30, with the Damage Modifier recalculated. Switching it off restores everything. It ships
switched off, and its description warns against using it on a wolf-form profile. The werewolf's other rules each have a
manual item. This is chunk **Ab4**; see the spec (doc-19), section "Creature ability batches" (Ab4), and user stories
76, 79, 94–96.

Wolf Form is an owner passive with no template, so it doesn't use Use ability. AP, attacks, the damage-modifier
discrepancy and anatomy are in its rules text.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Wolf Form has its passive with STR ×2, INT ×0.5 (rounded down) and movement override 30m, switched off in the pack.
- [ ] #2 Its description warns to use it on a human-form profile only.
- [ ] #3 Shapeshifting, Night Vision, Wolf-Form Immunity (listing the damage-component rules) and Mortal Vulnerabilities exist as manual items.
- [ ] #4 Worked example: the spec's Ab4 row, on and off.
- [ ] #5 Wolf Form flips to Assisted and the manual rows stay Manual; all rows link their items.
- [ ] #6 Manual: on a fresh copy, the spec's Ab4 row passes on a character and an NPC, with a reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
