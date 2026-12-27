---
id: OQ-106
title: Prevent cleanup of active OpenQuest compendia
status: Done
assignee:
  - '@claude'
created_date: '2026-12-27T00:13:33Z'
updated_date: '2026-12-27T18:05:32Z'
field_updated_at:
  status: '2026-12-27T18:01:51.484Z'
  assignee: '2026-12-27T17:58:33.254Z'
  labels: '2026-12-27T18:01:51.484Z'
  content: '2026-12-27T18:05:32.167Z'
labels: []
milestone: m-8
dependencies: []
modified_files:
  - tools/clean.mjs
  - tools/pack-locks.mjs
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
2. Implement a local open-pack preflight in tools/pack-locks.mjs that checks every destination before the first deletion, understands /proc/locks and open descriptors, and fails safely when inspection is unavailable.
3. Recheck LevelDB locks at deletion with ClassicLevel.destroy so a pack opened after the preflight is not removed, and restore original build-packs behavior out of scope.
4. Add classic-level matching the current Foundry CLI 1.x, qualify the README, and run targeted tests, full tests, lint and build.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented clean preflight in tools/pack-locks.mjs; clean scans build/packs and legacy dist/packs before deleting anything, using /proc/locks and open descriptors without opening idle databases and failing safely when inspection is unavailable. Added mocha CLI tests for live locks through a symlink, legacy dist locks, untouched output, CLI-compiled closed packs with stale LOCK files, damaged packs, packs without sources, missing directories, deletion-time relocking and unavailable /proc. Added classic-level ^1.4.1 matching foundryvtt-cli 1.x and documented the refusal in README.

Review fixes: clean rechecks each pack with ClassicLevel.destroy at deletion so packs opened after preflight are not removed, README qualifies unavailable inspection, test fixtures and assertions were deduplicated, and build-packs was left unchanged to keep scope on cleanup.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
yarn clean now checks build/packs and legacy dist/packs before any removal, including packs without sources. It reads /proc/locks and open descriptors without opening idle databases, refuses with recovery guidance naming open packs, and fails safely when inspection is unavailable. Deletion reacquires each generated pack's LevelDB lock with ClassicLevel.destroy so packs opened after preflight are not removed. Added mocha tests for a real lock on a later pack through a symlink, legacy dist lock, untouched output, current-CLI-compiled closed packs with stale LOCK files, damaged packs, repeated cleanup with absent directories, deletion-time relock and unavailable /proc. Added classic-level ^1.4.1 matching foundryvtt-cli 1.0.4 and documented the refusal in README. Verified yarn test (561 passing), yarn lint and yarn build.
<!-- SECTION:FINAL_SUMMARY:END -->
