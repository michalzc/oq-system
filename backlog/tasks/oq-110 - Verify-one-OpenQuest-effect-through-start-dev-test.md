---
id: OQ-110
title: Verify one OpenQuest effect through start-dev test
status: To Do
assignee: []
created_date: '2026-12-27T00:13:40Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.423Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies:
  - OQ-109
ordinal: 110000
workflow_history:
  - at: '2026-12-27T00:13:42Z'
    status: To Do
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
