---
id: OQ-108
title: Reject invalid OpenQuest compendium sources before compilation
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:37Z'
updated_date: '2026-12-28T00:59:19Z'
field_updated_at:
  status: '2026-12-28T00:59:19.521Z'
  assignee: '2026-12-28T00:54:43.891Z'
  content: '2026-12-28T00:59:19.521Z'
  labels: '2026-12-28T00:59:19.521Z'
labels: []
milestone: m-8
dependencies: []
ordinal: 108000
workflow_history:
  - at: '2026-12-27T00:13:39Z'
    status: To Do
  - at: '2026-12-28T00:54:43Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T00:59:19Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

A successful compile can silently omit malformed documents. Validate nested YAML against manifest declarations and the installed CLI conventions.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Flag missing or undeclared directories, missing keys and mismatched document IDs or collections with source locations.
- [x] #2 A silently omitted fixture fails before output changes. Valid folders and existing packs pass.
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added tools/pack-sources.mjs to validate src/system.yaml pack paths and recursive YAML sources (missing/undeclared directories, invalid YAML, missing/malformed _key, missing _id, id/collection mismatches, duplicate keys; folders accepted), and wired tools/build-packs.mjs to fail before any output mutation in normal and --check modes. Added mocha coverage for each error category, nested and folder documents, output preservation, and the checked-in packs; updated README/CLAUDE command docs. Verified yarn test:quiet (635 passing), yarn lint, and yarn build:quiet.
<!-- SECTION:FINAL_SUMMARY:END -->
