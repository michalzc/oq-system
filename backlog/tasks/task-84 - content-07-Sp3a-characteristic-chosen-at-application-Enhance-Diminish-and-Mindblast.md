---
id: TASK-84
title: >-
  content 07: Sp3a: characteristic chosen at application, Enhance, Diminish and
  Mindblast
status: To Do
assignee: []
created_date: '2026-12-25T01:34:37Z'
updated_date: '2026-12-25T01:35:30Z'
field_updated_at:
  content: '2026-12-25T01:35:30.814Z'
labels:
  - chunk:Sp3
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-30
  - TASK-51
documentation:
  - doc-19
ordinal: 84000
workflow_history:
  - at: '2026-12-25T01:34:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster applies Enhance (characteristic) magnitude 3 and the review asks which characteristic. They
pick STR: STR goes from 12 to 15, the Damage Modifier recalculates, and it stays that way after a reload. Enhance CON
moves HP maximum and current together, Enhance POW leaves MP alone, Diminish never goes below 1 and Mindblast never below
0. One pack spell covers all seven variants. First slice of chunk **Sp3**; see the spec (doc-19), sections "Template
capability extensions" (characteristic chosen at application) and "Spell batches", and user stories 13–19, 22, 39–43.

A characteristic change may target "the characteristic chosen at application". The review asks for one of the seven and
the applied effect records it as a fixed characteristic. This extends the binding requirement from application 09;
characteristics never go missing, so there is no missing-target state or rebind.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A template characteristic change can target the characteristic chosen at application, in the editor and data model.
- [ ] #2 The review lists the seven characteristics and keeps Confirm disabled until one is chosen.
- [ ] #3 The applied effect records a fixed characteristic and survives a reload.
- [ ] #4 The pack's Enhance (characteristic), Diminish (characteristic) and Mindblast carry the templates in the spec's Sp3 table, keeping their item ids. Diminish has minimum 1 and Mindblast minimum 0; Mindblast's CHA-days duration is a reminder.
- [ ] #5 Applied-effects module tests: the requirement in a snapshot, a missing choice, the resolved fixed characteristic.
- [ ] #6 Worked examples: the spec's Sp3 rows for Enhance STR, Enhance CON, Enhance POW and Mindblast.
- [ ] #7 These spells flip to Automated on the coverage page.
- [ ] #8 The Magic documentation page explains the choice.
- [ ] #9 Manual: on fresh pack copies, the Sp3 rows above pass on a character and an NPC with a reload.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
