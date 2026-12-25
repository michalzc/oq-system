---
id: TASK-99
title: 'content 22: Ab3: conditional creature modifiers'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:04Z'
updated_date: '2026-12-25T01:35:33Z'
field_updated_at:
  content: '2026-12-25T01:35:33.364Z'
labels:
  - chunk:Ab3
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-82
  - TASK-94
  - TASK-33
  - TASK-49
  - TASK-62
documentation:
  - doc-19
ordinal: 99000
workflow_history:
  - at: '2026-12-25T01:35:05Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A gargoyle with Statue-Like Stillness tests Deception and sees +50 offered unchecked; ticking it applies
the bonus once. Bloodweed's plant cover and the Elemental's hidden-character detection work the same way on the creature's
own tests. A slime's victim gets Envelop's −40 Athletics offered only as a choice on escape or substitute-Dodge tests,
with the Held marker, so ordinary Athletics isn't penalised. This is chunk **Ab3**; see the spec (doc-19), section
"Creature ability batches" (Ab3 table), and user stories 76, 79, 92, 93.

The first three are owner passives on the creature's own ability, switched on. Envelop is a template applied to the
victim, and it's the only one that uses Use ability.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The four items in the spec's Ab3 table exist with their definitions and rules text. Statue-Like Stillness applies the Overview page's reading of the gargoyle's "50% modifier" as +50.
- [ ] #2 Passives use the standard-skill selector, so they work on any creature with an ordinary skill name and survive being dragged to another actor.
- [ ] #3 Envelop's enmeshed acid is a reminder, and it carries the Held marker.
- [ ] #4 Worked examples: the spec's Ab3 row, and Envelop's conditional selected and unselected.
- [ ] #5 These rows flip to Assisted and link their items.
- [ ] #6 Manual: on fresh copies, the spec's Ab3 row passes, plus Envelop applied to a victim, on a linked and an unlinked NPC, with a reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
