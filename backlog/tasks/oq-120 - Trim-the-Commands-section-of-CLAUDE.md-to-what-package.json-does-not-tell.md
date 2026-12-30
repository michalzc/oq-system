---
id: OQ-120
title: Trim the Commands section of CLAUDE.md to what package.json does not tell
status: To Do
assignee: []
created_date: '2026-12-30T20:31:06Z'
labels:
  - needs-triage
dependencies: []
references:
  - CLAUDE.md
  - docs/agents/tooling.md
  - .agents/skills/dev-world-qa/SKILL.md
type: chore
ordinal: 120000
workflow_history:
  - at: '2026-12-30T20:31:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Every agent session loads `CLAUDE.md` (12.7 KB), and its Commands section is the largest part (4.6 KB). Much of it repeats lookups that cost one command, the scripts in `package.json` and the hooks in `lint-staged.config.mjs`, or the start-dev details that the dev-world-qa skill owns. Every session pays for them, and the copies can go stale. What only this section tells must stay: which checks to run before submitting, when Foundry or the watcher blocks a build and what stands in for it, never committing on `master`, and the worktree setup. Found in the OQ-64 retro.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Commands keeps the checks to run before submitting, the quiet and unit test variants for agent runs, running a single test, and what to use while the dev world or the watcher runs
- [ ] #2 Script descriptions that `package.json` or the tool itself already gives are gone; behaviour neither gives is kept in `docs/agents/tooling.md`, or in the dev-world-qa skill for start-dev
- [ ] #3 Each moved passage has one home, reached by a pointer that says when to read it
- [ ] #4 The section is at most half its present 4.6 KB; the ticket records its size before and after
- [ ] #5 `yarn check:docs:links` passes, and no document still refers to text that moved
<!-- AC:END -->
