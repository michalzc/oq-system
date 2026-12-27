---
id: OQ-107
title: Use shared pack diagnostics for OpenQuest builds and cleanup
status: Done
assignee:
  - '@claude'
created_date: '2026-12-27T00:13:35Z'
updated_date: '2026-12-27T22:58:33Z'
field_updated_at:
  status: '2026-12-27T22:53:03.030Z'
  assignee: '2026-12-27T22:49:27.165Z'
  labels: '2026-12-27T16:34:41.644Z'
  content: '2026-12-27T22:58:33.265Z'
labels: []
milestone: m-8
dependencies:
  - OQ-106
modified_files:
  - tools/pack-locks.mjs
  - tools/build-packs.mjs
  - tools/clean.mjs
  - test/test-clean.js
  - test/test-build-packs.js
  - README.md
  - CLAUDE.md
  - test/helpers/pack-tooling.js
ordinal: 107000
workflow_history:
  - at: '2026-12-27T00:13:37Z'
    status: To Do
  - at: '2026-12-27T22:49:27Z'
    from: To Do
    status: In Progress
  - at: '2026-12-27T22:53:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Adopt shared inspection while retaining local deletion safeguards and standalone Yarn support.

Workspace .::doc-1 (December 2026 tooling review)

## Blocked by

- foundry-dev::FD-4 (adopt a revision containing this change).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Build and clean both refuse active packs before mutation and identify them. Unavailable inspection and a missing CLI follow tested safe fallback paths.
- [x] #2 An idle pack can be rebuilt and isolated pack verification leaves live output untouched.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added inspectPacks in tools/pack-locks.mjs, which calls foundry-packs-in-use --json and falls back to the local /proc scan when the shared CLI is missing or incompatible, while reporting unavailable safely. build-packs and clean now refuse active or uninspectable packs before mutation and name open packs. clean retains symlink-safe removal and ClassicLevel.destroy rechecks; build also rechecks generated pack locks before replacing them. Added CLI tests for shared in-use/unavailable results, missing-CLI local fallback, unavailable local inspection, idle rebuild, and isolated --check leaving live output untouched. Updated README and CLAUDE.md.

Review fixes: local fallback now matches the shared diagnostic for nested packs, deleted LOCK files, symlinked entries, missing /proc without LOCK files and separate PID namespaces; shared JSON responses are validated against exit codes and status/payload consistency before acceptance; build and clean share diagnostic classification and lock-error detection; shared test harness extracted; refusal tests assert pack sentinels survive.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
yarn build:packs and yarn clean use foundry-packs-in-use --json from the Nix dev shell and fall back to the local Linux /proc scan for standalone Yarn builds. Both refuse, naming open packs, before mutating output; unavailable inspection refuses instead of treating packs as idle. The fallback also detects nested packs, deleted LOCK files, symlinked entries and separate PID namespaces, and shared JSON responses are validated against the documented contract. Clean keeps symlink-safe deletion and deletion-time ClassicLevel lock rechecks, and build rechecks generated pack locks before replacing output. Isolated yarn check:packs leaves live output untouched. Added mocha coverage for shared in-use and unavailable results, contradictory/malformed shared output, missing-CLI fallback, local unavailable inspection, idle rebuild, nested and deleted-lock packs, symlinked packs and isolated verification. Verified yarn test:quiet (610 passing), yarn lint and yarn build:quiet.
<!-- SECTION:FINAL_SUMMARY:END -->
