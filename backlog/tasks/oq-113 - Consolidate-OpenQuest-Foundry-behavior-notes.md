---
id: OQ-113
title: Consolidate OpenQuest Foundry behavior notes
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:46Z'
updated_date: '2026-12-28T17:14:53Z'
field_updated_at:
  status: '2026-12-28T17:11:47.348Z'
  assignee: '2026-12-28T17:09:40.419Z'
  labels: '2026-12-27T16:34:41.664Z'
  content: '2026-12-28T17:14:53.580Z'
labels: []
milestone: m-8
dependencies: []
modified_files:
  - docs/foundry-v14-notes.md
  - CLAUDE.md
  - CODING_STANDARDS.md
  - eslint.config.mjs
  - .claude/skills/dev-world-qa/SKILL.md
ordinal: 113000
workflow_history:
  - at: '2026-12-27T00:13:48Z'
    status: To Do
  - at: '2026-12-28T17:09:40Z'
    author: '@opencode'
    from: To Do
    status: In Progress
  - at: '2026-12-28T17:11:47Z'
    author: '@opencode'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Replace duplicated engine guidance with links to verified shared notes and keep local workarounds discoverable.

Workspace .::doc-1 (December 2026 tooling review)

## Blocked by

- foundry-dev::FD-9 (adopt a revision containing this change).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Shared status and unlinked token documentation is reachable from the pinned environment and local exceptions remain explained.
- [x] #2 Correct the statement about array and object defaults using 14.371 source evidence and verify links.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Consolidate docs/foundry-v14-notes.md: link verified shared Foundry 14 notes from the pinned foundry-dev docs, keep OpenQuest-specific exceptions and workarounds, and correct the array/object default rationale from 14.371 sources.
2. Update references to the notes and the defaults rationale (CLAUDE.md, CODING_STANDARDS.md, eslint config, QA fixtures/skill, tests).
3. Verify links, anchors and line references; run lint, tests, build and verify:build; update the ticket.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Consolidated the local Foundry 14 notes around the shared pinned notes, kept local exceptions/workarounds, corrected the array/object defaults rationale, and updated the related pointers and comments. All links/anchors and 14.371 line references checked; yarn test:quiet (712 passing), yarn lint, yarn build:quiet, yarn verify:build pass.

Review fixes: corrected the QA reload wording, removed the remaining duplicated token-hook and schema-parent guidance, specified ui.notifications.error options and closeOnSubmit behavior, qualified the NumberField and range-picker conditions, and clarified the Apply effect dialog reload outcome. Links rechecked (10/10 resolve).
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @opencode
created: 2026-12-28T17:11:47Z

---

Verified links and source evidence (2026-12-28):
- Pin: flake.lock foundry-dev rev 0d41c331a74c0931bbf4b9bb5efb4ec67b2744e9; foundry-dev-docs/foundry-14-notes.md matches the pinned checkout and contains "# Unlinked tokens" and "# Status effects".
- docs/foundry-v14-notes.md links to the pinned shared notes and section anchors; a script checked all 10 relative links and anchors resolve.
- Local exceptions are still explained: QA unlinked-token naming and per-call creation, Apply effect dialog batch writes (OQ-59), condition palette fixed IDs/core IDs, removed BLIND/INVISIBLE mappings, description localization and remaining-sources notification.
- 14.371 common/data/fields.mjs:269-272 calls function initial values and deep-clones object/array defaults at line 271; eslint.config.mjs rationale updated while keeping the factory convention.
- Remaining source references checked against 14.371: fields.mjs:938, actor-delta.mjs:51, placeables/token.mjs:1797.

---

author: @opencode
created: 2026-12-28T17:14:53Z

---

Standards and Spec review addressed: fixed reversed unlinked-token reload wording in the QA skill, removed duplicated shared guidance from docs/foundry-v14-notes.md, corrected console/form-closing and range-picker conditions, and narrowed the NumberField validation claim; all 10 doc links and anchors still resolve.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Consolidated docs/foundry-v14-notes.md around the shared Foundry 14 notes in the pinned foundry-dev-docs, keeping only OpenQuest observations, exceptions and workarounds. Corrected the array/object initial-default rationale from 14.371 DataField#getInitialValue (deepClone) while retaining factory defaults as the enforced convention, and updated pointers and comments in CLAUDE.md, CODING_STANDARDS.md, eslint.config.mjs and the dev-world-qa skill. Links, anchors and source references verified; yarn test:quiet (712 passing), yarn lint, yarn build:quiet and yarn verify:build pass.
<!-- SECTION:FINAL_SUMMARY:END -->
