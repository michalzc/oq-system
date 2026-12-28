---
id: OQ-112
title: Verify isolated OpenQuest builds and release metadata
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:44Z'
updated_date: '2026-12-28T02:05:16Z'
field_updated_at:
  status: '2026-12-28T02:05:16.149Z'
  assignee: '2026-12-28T01:53:04.949Z'
  content: '2026-12-28T02:05:16.149Z'
  labels: '2026-12-28T02:05:16.149Z'
labels: []
milestone: m-8
dependencies: []
ordinal: 112000
workflow_history:
  - at: '2026-12-27T00:13:46Z'
    status: To Do
  - at: '2026-12-28T01:53:04Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T02:05:16Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Extend temporary pack verification to built code and validate release metadata after CI injects it.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A local Yarn check confirms module, style, language, template and pack references and system namespaces without changing live output.
- [x] #2 Release checks reject a manifest version inconsistent with the tag or missing release URLs. Temporary files are cleaned on failure.
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added yarn verify:build (tools/verify-build.mjs, tools/system-references.mjs): isolated Vite build and pack compile in a temp directory, validation of built system.json paths, template/partial/preload and namespace references, and release tag/version/URL metadata, with temp cleanup on success and failure and no changes to build/ or live packs. Wired into release.yml after metadata injection and check.yml; documented in README/CLAUDE; added Mocha tests. Checks: yarn test:quiet (692 passing), yarn lint, yarn build:quiet, yarn verify:build.
<!-- SECTION:FINAL_SUMMARY:END -->
