---
id: OQ-106
title: Prevent cleanup of active OpenQuest compendia
status: To Do
assignee: []
created_date: '2026-12-27T00:13:33Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.336Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 106000
workflow_history:
  - at: '2026-12-27T00:13:35Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Clean currently removes generated directories even with a pack open. Check all destinations before the first deletion, including packs without sources.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A real lock on a second pack through a symlink prevents any removal and produces recovery guidance.
- [ ] #2 Closed packs with stale LOCK files and absent directories allow repeatable cleanup. Verify compatibility with the current CLI.
<!-- AC:END -->
