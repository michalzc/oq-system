---
id: OQ-114
title: Rebuild OpenQuest assets reliably in Vite watch mode
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:58Z'
updated_date: '2026-12-28T02:04:50Z'
field_updated_at:
  status: '2026-12-28T02:04:50.293Z'
  assignee: '2026-12-28T01:52:58.584Z'
  content: '2026-12-28T02:04:50.293Z'
  labels: '2026-12-28T02:04:50.293Z'
labels: []
milestone: m-8
dependencies: []
modified_files:
  - tools/vite-plugin-system-meta.mjs
  - test/test-build-output.js
  - package.json
  - yarn.lock
  - README.md
  - CLAUDE.md
ordinal: 114000
workflow_history:
  - at: '2026-12-27T00:13:59Z'
    status: To Do
  - at: '2026-12-28T01:52:58Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T02:04:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Verify YAML catalogs and nested public assets using temporary project inputs. New catalogs must reach the running build without editing another file.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Watch tests cover creation, rename, deletion and atomic entry replacement. Output reflects changes without stale assets.
- [x] #2 A deliberately failed build recovers on the next valid edit without restarting the watcher or affecting live output.
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Updated tools/vite-plugin-system-meta.mjs to register directory and file watches in buildStart from configResolved paths, read/parse all YAML into cached assets before generateBundle, and emit only cached assets so failed YAML builds leave live output intact and recover. Upgraded Vite to 8.4.2 (rolldown 1.4.0) for directory watching. Added Mocha watch tests for catalog, nested public asset/template and code-entry creation, edit, rename, deletion, atomic replacement, stale-output removal, and failed-build preservation/recovery; updated README and CLAUDE. Verified yarn test:quiet (652 passing), yarn lint and yarn build:quiet.
<!-- SECTION:FINAL_SUMMARY:END -->
