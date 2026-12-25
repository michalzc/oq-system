---
id: TASK-98
title: 'content 21: Ab2: demoralising and spirit abilities'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:02Z'
updated_date: '2026-12-25T01:35:33Z'
field_updated_at:
  content: '2026-12-25T01:35:33.199Z'
labels:
  - chunk:Ab2
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-82
  - TASK-85
  - TASK-94
  - TASK-33
  - TASK-49
documentation:
  - doc-19
ordinal: 98000
workflow_history:
  - at: '2026-12-25T01:35:04Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A ghoul howls. The Referee clicks **Use ability** on Ghoul Howl and applies it to two targets, one
after another or together once multiple recipients exist. Each target's combat skills are halved and its reminders are
visible, with no roll and no MP. Applying Disease Spirit Possession asks for the spirit's POW: entering 12 gives Resilience
−12 with no clock, because possession lasts until the spirit is ousted. This is chunk **Ab2**; see the
spec (doc-19), section "Creature ability batches" (Ab2 table), and user stories 76, 78, 79, 87–91.

Ghoul Howl, Mocking Laughter and Fear Spirit Possession reuse Demoralise's numbers and reminders. The Healing spirit's
bonus is an unchecked choice on Resilience tests against mundane illness. Pain Spirit Possession states its ambiguity, so
the Referee can disable the applied effect between spasms under the other reading.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The six items in the spec's Ab2 table exist with their templates and rules text, in the Ghoul, Pentaghast and Spirits folders.
- [ ] #2 Disease, Pain and Healing spirit abilities ask for the spirit's POW at application.
- [ ] #3 Possession effects carry no clock and say they last until the spirit is ousted.
- [ ] #4 Healing Spirit Aid is offered unchecked on Resilience tests, and its rules text says to end it after use.
- [ ] #5 Worked examples: the spec's Ghoul Howl and Disease Spirit rows, and Healing Spirit with its choice selected.
- [ ] #6 These six rows flip to Assisted and link their items.
- [ ] #7 Manual: on fresh copies, both of the spec's Ab2 rows pass, on a character and an NPC, with a reload.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
