---
id: TASK-97
title: 'content 20: Ab1: venoms and poisons'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:00Z'
updated_date: '2026-12-25T01:35:33Z'
field_updated_at:
  content: '2026-12-25T01:35:33.029Z'
labels:
  - chunk:Ab1
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-94
  - TASK-30
  - TASK-49
  - TASK-62
documentation:
  - doc-19
ordinal: 97000
workflow_history:
  - at: '2026-12-25T01:35:02Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A basilisk's victim has failed its resistance. The Referee clicks **Use ability** on Basilisk Venom,
with no roll and no MP, and applies it. The victim's CON drops by 6, HP maximum and current fall by the same amount, and
the token shows Poisoned. Ending the effect restores both. The immediate and recurring HP damage stays an instruction, so
it's applied once, by hand. Ghoul Venom shows Paralysed with its "ends when healing restores at least 1 HP" rule. This is
chunk **Ab1**; see the spec (doc-19), sections "Creature ability pack", "Template authoring rules" and "Creature
ability batches" (Ab1 table), and user stories 76–79, 81–86.

Rolled durations (6D10 minutes) are stated in the rules text and left off the template clock. Each item quotes its
potency, delay and the SRD's ingested-versus-sting wording. Giant Spider and Viper quote the full Animal List rule and
cite it, because the journal has no page for them.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The seven items in the spec's Ab1 table exist with their numbers, markers and rules text.
- [ ] #2 Giant Spider Venom lowers DEX by 6, with paralysis at DEX 0 as a reminder.
- [ ] #3 HP damage appears only as an instruction and never happens during preparation.
- [ ] #4 Worked examples: the spec's Basilisk row and a DEX venom.
- [ ] #5 Six items flip to Assisted, Ghoul Venom stays Manual, and all seven rows link their items.
- [ ] #6 Manual: on fresh copies, both of the spec's Ab1 rows pass (Basilisk Venom applied and ended; Ghoul Venom still Paralysed after healing 2 HP until ended by hand), on a character and an NPC, with a reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
