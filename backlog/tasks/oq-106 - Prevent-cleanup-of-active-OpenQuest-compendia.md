---
id: OQ-106
title: Prevent cleanup of active OpenQuest compendia
status: Done
assignee:
  - '@claude'
created_date: '2026-12-27T00:13:33Z'
updated_date: '2026-12-27T18:01:51Z'
field_updated_at:
  status: '2026-12-27T18:01:51.484Z'
  assignee: '2026-12-27T17:58:33.254Z'
  content: '2026-12-27T18:01:51.484Z'
  labels: '2026-12-27T18:01:51.484Z'
labels: []
milestone: m-8
dependencies: []
modified_files:
  - tools/clean.mjs
  - tools/pack-locks.mjs
  - tools/build-packs.mjs
  - test/test-clean.js
  - package.json
  - README.md
ordinal: 106000
workflow_history:
  - at: '2026-12-27T00:13:35Z'
    status: To Do
  - at: '2026-12-27T17:58:33Z'
    from: To Do
    status: In Progress
  - at: '2026-12-27T18:01:51Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Clean currently removes generated directories even with a pack open. Check all destinations before the first deletion, including packs without sources.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A real lock on a second pack through a symlink prevents any removal and produces recovery guidance.
- [x] #2 Closed packs with stale LOCK files and absent directories allow repeatable cleanup. Verify compatibility with the current CLI.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add mocha CLI tests for tools/clean.mjs: a real ClassicLevel lock on a later pack via symlink refuses all removal with recovery guidance; CLI-compiled closed packs with stale LOCK files, damaged packs and absent output directories clean repeatedly.
2. Extract the local /proc open-pack preflight into tools/pack-locks.mjs, make clean scan every destination before the first deletion, and reuse it from build-packs.
3. Add classic-level matching the current Foundry CLI 1.x, and document the clean refusal in README.
4. Run targeted tests, full tests, lint, build and CLI compatibility checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented clean preflight in tools/pack-locks.mjs; clean scans build/packs and legacy dist/packs before deleting anything, and build-packs reuses the helper. Added mocha CLI tests for live locks through a symlink, legacy dist locks, untouched output, CLI-compiled closed packs with stale LOCK files, damaged packs, packs without sources and missing directories. Added classic-level ^1.4.1 matching foundryvtt-cli 1.x and documented the refusal in README.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
yarn clean now runs a /proc open-pack preflight across build/packs and legacy dist/packs before the first deletion, including packs without sources. On a live lock it removes nothing and names the open packs with recovery guidance (return to Setup or stop start-dev, retry yarn clean, do not restart-world because it reopens packs). build-packs reuses the shared local helper. Added mocha tests covering a real ClassicLevel lock on a later pack through a symlink, a legacy dist lock, untouched sibling output, current-CLI-compiled closed packs with stale LOCK files, damaged packs and absent directories with repeated cleanup. Added classic-level ^1.4.1 matching foundryvtt-cli 1.0.4 and documented the refusal. Verified yarn test (559 passing), yarn lint and yarn build.
<!-- SECTION:FINAL_SUMMARY:END -->
