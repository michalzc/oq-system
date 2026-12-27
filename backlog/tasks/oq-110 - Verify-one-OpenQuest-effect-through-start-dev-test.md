---
id: OQ-110
title: Verify one OpenQuest effect through start-dev test
status: In Progress
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:40Z'
updated_date: '2026-12-27T23:18:46Z'
field_updated_at:
  content: '2026-12-27T00:20:34.423Z'
  status: '2026-12-27T23:18:46.325Z'
  assignee: '2026-12-27T23:18:46.325Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies:
  - OQ-109
ordinal: 110000
workflow_history:
  - at: '2026-12-27T00:13:42Z'
    status: To Do
  - at: '2026-12-27T23:18:46Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Exercise the existing QA workflow as a repeatable suite in oq-dev.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The suite creates disposable fixtures, applies an effect, checks the expected change and reports results through the shared runner.
- [ ] #2 A forced failure still runs cleanup and confirms prior state or leaves recoverable IDs with a clear error.
<!-- AC:END -->
