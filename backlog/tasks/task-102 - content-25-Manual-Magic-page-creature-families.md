---
id: TASK-102
title: 'content 25: Manual Magic page: creature families'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:09Z'
updated_date: '2026-12-25T01:35:33Z'
field_updated_at:
  content: '2026-12-25T01:35:33.883Z'
labels:
  - chunk:Man
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-94
  - TASK-95
  - TASK-96
  - TASK-97
  - TASK-98
  - TASK-99
  - TASK-100
  - TASK-101
documentation:
  - doc-19
ordinal: 102000
workflow_history:
  - at: '2026-12-25T01:35:11Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee running a ghost looks up spirit combat on the coverage page and follows the link to a workflow
for spirit combat and possession. Regeneration, drain and feeding, transformations, immunities and damage components
have the same guidance, so the bestiary side matches the spell side. Second and last slice of chunk **Man**; see the
spec (doc-19), section "Manual-coverage documentation (Man)", and user stories 105, 106.

**Dependency notes:** 17, 18, 19, 20, 21, 22, 23 (every ability batch, so the rows it links are final), 24 (Manual Magic page:
spells, enchanted items, Tap and reservoirs)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The page has sections for spirit combat and possession, regeneration, drain and feeding, transformations, and immunities and damage components.
- [ ] #2 Each workflow names the existing tool, and the immunities section uses the separate components on damage cards.
- [ ] #3 Every Manual creature row links its section where one exists, and profile-data rows still say to author the creature's statistics.
- [ ] #4 The row contract test still passes.
- [ ] #5 Manual: follow a link from one row of each creature family to its section, and run the werewolf immunity workflow on a damage card.
- [ ] #6 `yarn build:docs` output is included, and `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
