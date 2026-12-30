---
id: OQ-122
title: Adopt the shared Backlog.md rules
status: To Do
assignee: []
created_date: '2026-12-30T20:47:23Z'
labels: []
milestone: m-9
dependencies: []
type: docs
ordinal: 122000
workflow_history:
  - at: '2026-12-30T20:47:25Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
This project describes Backlog.md in full in its own docs. New wayfinder maps become tasks; the existing map stays a doc. Most open tasks have no type. The `chunk:` labels, the ticket naming and `yarn ticket` stay as local rules.

Shared rules: Workspace .::doc-3 (`../foundry-projects-workspace/backlog/docs/`).

## Blocked by

- foundry-dev::FD-17 (adopt a revision containing this change).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 `flake.lock` pins a `foundry-dev` revision that contains `docs/backlog.md`, and `foundry-dev-docs/backlog.md` exists in the development shell
- [ ] #2 `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md` point to `foundry-dev-docs/backlog.md`, with a GitHub link for checkouts without the shell, and keep only local differences
- [ ] #3 `AGENTS.md` holds the project guidance and the only Backlog.md block; `CLAUDE.md` contains `@AGENTS.md` and anything specific to Claude
- [ ] #4 Every open task has a type
- [ ] #5 No Done task has a triage label
- [ ] #6 The milestone "Development Tooling Consolidation — 2026-12" is archived first, then its Done tasks
<!-- AC:END -->
