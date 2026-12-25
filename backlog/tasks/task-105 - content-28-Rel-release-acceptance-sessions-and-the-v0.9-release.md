---
id: TASK-105
title: 'content 28: Rel: release-acceptance sessions and the v0.9 release'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:15Z'
updated_date: '2026-12-25T01:35:34Z'
field_updated_at:
  content: '2026-12-25T01:35:34.409Z'
labels:
  - chunk:Rel
  - ready-for-human
milestone: m-7
dependencies:
  - TASK-19
  - TASK-20
  - TASK-21
  - TASK-22
  - TASK-23
  - TASK-24
  - TASK-25
  - TASK-26
  - TASK-27
  - TASK-28
  - TASK-29
  - TASK-30
  - TASK-31
  - TASK-32
  - TASK-33
  - TASK-34
  - TASK-35
  - TASK-36
  - TASK-37
  - TASK-38
  - TASK-39
  - TASK-40
  - TASK-41
  - TASK-42
  - TASK-43
  - TASK-44
  - TASK-45
  - TASK-46
  - TASK-47
  - TASK-48
  - TASK-49
  - TASK-50
  - TASK-51
  - TASK-52
  - TASK-53
  - TASK-54
  - TASK-55
  - TASK-56
  - TASK-57
  - TASK-58
  - TASK-59
  - TASK-60
  - TASK-61
  - TASK-62
  - TASK-63
  - TASK-64
  - TASK-78
  - TASK-79
  - TASK-80
  - TASK-81
  - TASK-82
  - TASK-83
  - TASK-84
  - TASK-85
  - TASK-86
  - TASK-87
  - TASK-88
  - TASK-89
  - TASK-90
  - TASK-91
  - TASK-92
  - TASK-93
  - TASK-94
  - TASK-95
  - TASK-96
  - TASK-97
  - TASK-98
  - TASK-99
  - TASK-100
  - TASK-101
  - TASK-102
documentation:
  - doc-19
ordinal: 105000
workflow_history:
  - at: '2026-12-25T01:35:16Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** The maintainer runs a short end-to-end session on a fresh world, covering each track's headline scenario
on a character and an NPC, and the same on a copy of a v0.8.2 world, then bumps the version and cuts v0.9 with release
notes collected from every track. This is chunk **Rel**, a code-free ticket; see the spec (doc-19), section "Release
checklist (Rel)", and user stories 121–123.

It needs a person: the sessions use a real v0.8.2 world copy and the last step publishes a release.

**Dependency notes:** 01–25 in this folder; every ticket in resources (milestone m-2),
actor-effects (milestone m-3), application (milestone m-4) and
conditions (milestone m-5). The enchanted (milestone m-6) tickets and tickets 26–27 may
slip to 0.9.x and don't gate this one; the session and notes cover them only if they shipped.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Fresh world: each track's headline scenario from the release chunks decision passes once, in order, on a character and an NPC, including one spell from each content batch and one ability from each ability batch.
- [ ] #2 Copy of a v0.8.2 world: excess HP/MP is recovered into one manual pool once; owned spells are unchanged after the upgrade and pack rebuild; pre-v0.9 effects are still listed and untouched; old cards are readable without Apply.
- [ ] #3 If Ref shipped, a deliberate refresh run on the upgraded copy behaves as decision 10 states.
- [ ] #4 Release notes cover the replaced status list, Blinded and Invisible no longer changing vision, out-of-palette statuses, five-second rounds, the new compendium and coverage page, and recoverable payment if Ench2 shipped.
- [ ] #5 The manifest version is bumped and the release is cut through the existing workflow.
- [ ] #6 `yarn test`, `yarn lint` and `yarn build` pass on the release commit.
<!-- AC:END -->
