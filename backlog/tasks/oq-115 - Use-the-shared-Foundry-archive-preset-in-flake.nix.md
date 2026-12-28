---
id: OQ-115
title: Use the shared Foundry archive preset in flake.nix
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T20:14:00Z'
updated_date: '2026-12-28T22:14:14Z'
field_updated_at:
  status: '2026-12-28T22:14:14.399Z'
  assignee: '2026-12-28T22:13:27.933Z'
  labels: '2026-12-28T22:14:14.399Z'
  content: '2026-12-28T22:14:14.399Z'
labels: []
dependencies: []
priority: low
type: chore
ordinal: 115000
workflow_history:
  - at: '2026-12-28T20:14:01Z'
    status: To Do
  - at: '2026-12-28T22:13:27Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T22:14:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`flake.nix` repeats the Foundry 14.371 version and archive hash. The shared flake offers the same pair as `foundry-dev.lib.foundryArchives."14.371"` (foundry-dev::FD-7, `../foundry-dev/lib/foundry-archives.nix`). Use the preset, so a Foundry update changes one key instead of a version and a hash.

If the `foundry-dev` revision in `flake.lock` predates the preset (commit 7a87309), first run `nix flake update foundry-dev`.

Decided when foundry-dev::FD-6 was closed: the outputs block in `flake.nix` stays as it is.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `flake.nix` passes `foundry-dev.lib.foundryArchives."14.371"` as `foundry` and no longer declares the version and hash inline.
- [x] #2 The Foundry package has the same store path as before the change, or, if foundry-dev was updated, still builds as version 14.371.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-28T22:14:14Z

---

The pinned foundry-dev includes the preset. nix flake check passed. Before and after the edit, nix eval --raw .#foundryvtt.outPath returned /nix/store/7n4vsxaf8kqw9y6llvls4hipxywgnq5x-foundryvtt-14.371.

---
<!-- COMMENTS:END -->
