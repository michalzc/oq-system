---
id: OQ-111
title: Remove stale OpenQuest build assets while preserving packs
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:42Z'
updated_date: '2026-12-28T00:59:22Z'
field_updated_at:
  status: '2026-12-28T00:59:22.879Z'
  assignee: '2026-12-28T00:54:45.552Z'
  content: '2026-12-28T00:59:22.879Z'
  labels: '2026-12-28T00:59:22.879Z'
labels: []
milestone: m-8
dependencies: []
ordinal: 111000
workflow_history:
  - at: '2026-12-27T00:13:44Z'
    status: To Do
  - at: '2026-12-28T00:54:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T00:59:22Z'
    author: '@opencode'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Disabling output cleanup preserves compendia but leaves obsolete files. Adapt selective cleanup from Mythras.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A removed generated asset disappears after rebuild while compiled packs survive full code and watch builds.
- [x] #2 A custom output directory leaves the default output untouched. A failed build never deletes packs.
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added tools/vite-plugin-clean-output.mjs and wired cleanOutput() into vite.config.js: code builds and watch rebuilds remove stale non-pack output before public assets are copied while preserving build/packs/ and .git, handle custom --outDir and programmatic rolldown output.dir, and force emptyOutDir off. Added test/test-build-output.js covering full/standalone, watch, custom/programmatic output, failed builds and --emptyOutDir; updated README and CLAUDE. Verified yarn test:quiet (627 passing), yarn lint and yarn build:quiet.
<!-- SECTION:FINAL_SUMMARY:END -->
