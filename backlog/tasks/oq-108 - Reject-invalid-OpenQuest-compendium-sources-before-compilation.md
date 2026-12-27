---
id: OQ-108
title: Reject invalid OpenQuest compendium sources before compilation
status: To Do
assignee: []
created_date: '2026-12-27T00:13:37Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.382Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 108000
workflow_history:
  - at: '2026-12-27T00:13:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

A successful compile can silently omit malformed documents. Validate nested YAML against manifest declarations and the installed CLI conventions.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Flag missing or undeclared directories, missing keys and mismatched document IDs or collections with source locations.
- [ ] #2 A silently omitted fixture fails before output changes. Valid folders and existing packs pass.
<!-- AC:END -->
