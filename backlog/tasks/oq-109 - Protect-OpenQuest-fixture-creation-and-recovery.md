---
id: OQ-109
title: Protect OpenQuest fixture creation and recovery
status: To Do
assignee: []
created_date: '2026-12-27T00:13:39Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.403Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 109000
workflow_history:
  - at: '2026-12-27T00:13:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

The removal script trusts a fixed storage key. Bind recovery to oq-dev and the oq system and check readiness, generation and GM before writes.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Wrong world, system, generation or role leaves records and documents unchanged for creation and removal.
- [ ] #2 After a partial failure and reload only recorded fixtures are removed. Failed cleanup preserves retry information.
<!-- AC:END -->
