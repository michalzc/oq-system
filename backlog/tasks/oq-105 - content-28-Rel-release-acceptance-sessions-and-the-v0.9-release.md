---
id: OQ-105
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
  - OQ-19
  - OQ-20
  - OQ-21
  - OQ-22
  - OQ-23
  - OQ-24
  - OQ-25
  - OQ-26
  - OQ-27
  - OQ-28
  - OQ-29
  - OQ-30
  - OQ-31
  - OQ-32
  - OQ-33
  - OQ-34
  - OQ-35
  - OQ-36
  - OQ-37
  - OQ-38
  - OQ-39
  - OQ-40
  - OQ-41
  - OQ-42
  - OQ-43
  - OQ-44
  - OQ-45
  - OQ-46
  - OQ-47
  - OQ-48
  - OQ-49
  - OQ-50
  - OQ-51
  - OQ-52
  - OQ-53
  - OQ-54
  - OQ-55
  - OQ-56
  - OQ-57
  - OQ-58
  - OQ-59
  - OQ-60
  - OQ-61
  - OQ-62
  - OQ-63
  - OQ-64
  - OQ-78
  - OQ-79
  - OQ-80
  - OQ-81
  - OQ-82
  - OQ-83
  - OQ-84
  - OQ-85
  - OQ-86
  - OQ-87
  - OQ-88
  - OQ-89
  - OQ-90
  - OQ-91
  - OQ-92
  - OQ-93
  - OQ-94
  - OQ-95
  - OQ-96
  - OQ-97
  - OQ-98
  - OQ-99
  - OQ-100
  - OQ-101
  - OQ-102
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
