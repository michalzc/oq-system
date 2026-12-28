---
id: OQ-115
title: Use the shared Foundry archive preset in flake.nix
status: To Do
assignee: []
created_date: '2026-12-28T20:14:00Z'
labels:
  - ready-for-agent
dependencies: []
priority: low
type: chore
ordinal: 115000
workflow_history:
  - at: '2026-12-28T20:14:01Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`flake.nix` repeats the Foundry 14.371 version and archive hash. The shared flake offers the same pair as `foundry-dev.lib.foundryArchives."14.371"` (foundry-dev::FD-7, `../foundry-dev/lib/foundry-archives.nix`). Use the preset, so a Foundry update changes one key instead of a version and a hash.

If the `foundry-dev` revision in `flake.lock` predates the preset (commit 7a87309), first run `nix flake update foundry-dev`.

Decided when foundry-dev::FD-6 was closed: the outputs block in `flake.nix` stays as it is.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 `flake.nix` passes `foundry-dev.lib.foundryArchives."14.371"` as `foundry` and no longer declares the version and hash inline.
- [ ] #2 The Foundry package has the same store path as before the change, or, if foundry-dev was updated, still builds as version 14.371.
<!-- AC:END -->
