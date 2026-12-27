---
id: OQ-112
title: Verify isolated OpenQuest builds and release metadata
status: To Do
assignee: []
created_date: '2026-12-27T00:13:44Z'
updated_date: '2026-12-27T00:20:34Z'
field_updated_at:
  content: '2026-12-27T00:20:34.465Z'
labels:
  - ready-for-agent
milestone: m-8
dependencies: []
ordinal: 112000
workflow_history:
  - at: '2026-12-27T00:13:46Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Extend temporary pack verification to built code and validate release metadata after CI injects it.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A local Yarn check confirms module, style, language, template and pack references and system namespaces without changing live output.
- [ ] #2 Release checks reject a manifest version inconsistent with the tag or missing release URLs. Temporary files are cleaned on failure.
<!-- AC:END -->
