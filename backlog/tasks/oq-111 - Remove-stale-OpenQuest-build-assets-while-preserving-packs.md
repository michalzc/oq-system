---
id: OQ-111
title: Remove stale OpenQuest build assets while preserving packs
status: To Do
assignee: []
created_date: '2026-12-27T00:13:42Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.442Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 111000
workflow_history:
  - at: '2026-12-27T00:13:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Disabling output cleanup preserves compendia but leaves obsolete files. Adapt selective cleanup from Mythras.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A removed generated asset disappears after rebuild while compiled packs survive full code and watch builds.
- [ ] #2 A custom output directory leaves the default output untouched. A failed build never deletes packs.
<!-- AC:END -->
