---
id: OQ-114
title: Rebuild OpenQuest assets reliably in Vite watch mode
status: To Do
assignee: []
created_date: '2026-12-27T00:13:58Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.504Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 114000
workflow_history:
  - at: '2026-12-27T00:13:59Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Verify YAML catalogs and nested public assets using temporary project inputs. New catalogs must reach the running build without editing another file.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Watch tests cover creation, rename, deletion and atomic entry replacement. Output reflects changes without stale assets.
- [ ] #2 A deliberately failed build recovers on the next valid edit without restarting the watcher or affecting live output.
<!-- AC:END -->
