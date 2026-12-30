---
id: OQ-121
title: Move reference material few tasks need out of CLAUDE.md
status: To Do
assignee: []
created_date: '2026-12-30T20:31:12Z'
labels:
  - needs-triage
dependencies:
  - OQ-120
references:
  - CLAUDE.md
  - docs/agents/effects.md
  - docs/packs/README.md
type: chore
ordinal: 121000
workflow_history:
  - at: '2026-12-30T20:31:15Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Every agent session loads `CLAUDE.md`, but some of it matters to few tasks: the Scala generators, the `newActor` flag of default items, the manifest keys the release workflow rewrites, the combat query routing and the details of writing a migration. An agent that needs them can follow a pointer; the others pay for them on every turn. The data preparation order, type dispatch through config and "never edit a released migration" protect against mistakes in ordinary changes, so they stay. Follows OQ-120, which edits the same file. Found in the OQ-64 retro.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A new `docs/agents/packs.md` holds the compendium content conventions, the Scala generators and default items for new actors; `docs/agents/tooling.md` holds the release manifest rewriting
- [ ] #2 `CLAUDE.md` keeps the data preparation order, type dispatch, the ban on editing released migrations, the ban on renaming sheet classes and the themed icon path
- [ ] #3 Each moved topic has one pointer line in `CLAUDE.md` that names the changes for which to read it
- [ ] #4 Every remaining sentence was checked against the code and changes what an agent would do by default; the rest is deleted
- [ ] #5 `CODING_STANDARDS.md` and `docs/agents/effects.md`, which cite `CLAUDE.md` sections, name the new homes of moved text
- [ ] #6 The ticket records the size of `CLAUDE.md` before and after; `yarn check:docs:links` passes
<!-- AC:END -->
