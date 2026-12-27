---
id: OQ-107
title: Use shared pack diagnostics for OpenQuest builds and cleanup
status: To Do
assignee: []
created_date: '2026-12-27T00:13:35Z'
updated_date: '2026-12-27T16:34:41Z'
field_updated_at:
  content: '2026-12-27T00:20:34.360Z'
  labels: '2026-12-27T16:34:41.644Z'
labels: []
milestone: m-8
dependencies:
  - OQ-106
ordinal: 107000
workflow_history:
  - at: '2026-12-27T00:13:37Z'
    status: To Do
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
- [ ] #1 Build and clean both refuse active packs before mutation and identify them. Unavailable inspection and a missing CLI follow tested safe fallback paths.
- [ ] #2 An idle pack can be rebuilt and isolated pack verification leaves live output untouched.
<!-- AC:END -->
