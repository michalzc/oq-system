---
id: TASK-85
title: 'content 08: Sp3b: value entered at application, Shapechange and Mischief'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:39Z'
updated_date: '2026-12-25T01:35:30Z'
field_updated_at:
  content: '2026-12-25T01:35:30.979Z'
labels:
  - chunk:Sp3
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-82
  - TASK-83
  - TASK-30
documentation:
  - doc-19
ordinal: 85000
workflow_history:
  - at: '2026-12-25T01:34:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster applies Shapechange to a human with STR 12 and SIZ 13, and the review asks for the new form's
STR, DEX, CON and SIZ. Entering 30, 12, 20 and 30 overrides those values and recalculates the Damage Modifier and HP
maximum, while INT, POW and CHA stay put; anatomy and abilities remain the Referee's job. A blank or fractional value
keeps Confirm disabled. Mischief offers each lasting result from its table as an alternative after the D20 is rolled.
Second and last slice of chunk **Sp3**; see the spec (doc-19), sections "Template capability extensions" (value
entered at application) and "Spell batches", and user stories 13–19, 22, 44–46.

A change value may be "entered at application", with a label ("New STR", "Spirit's POW") and a sign. The review asks for a
whole number and shows the resolved change; Confirm needs every value. Spirit abilities reuse this in ticket 21.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A template change value can be entered at application, with a label and sign, in the editor and data model.
- [ ] #2 The review asks for each entered value, accepts only whole numbers, shows the resolved change and keeps Confirm disabled until every value is valid.
- [ ] #3 Entered values work on spell and ability templates.
- [ ] #4 The pack's Shapechange carries STR, DEX, CON and SIZ overrides entered at application, with anatomy, abilities and the magnitude example in its rules text, keeping its item id.
- [ ] #5 The pack's Mischief offers each lasting result as an alternative: test penalties and half SIZ numeric, others reminders. One-off results stay in the rules text.
- [ ] #6 Applied-effects module tests: entered values in a snapshot, invalid and missing values refused, signs.
- [ ] #7 Worked examples: the spec's Shapechange row and one numeric Mischief result.
- [ ] #8 Shapechange and Mischief flip to Assisted on the coverage page.
- [ ] #9 The Magic documentation page explains entered values.
- [ ] #10 Manual: on fresh pack copies, the Sp3 Shapechange row passes on a character and an NPC with a reload, plus a refused fractional value and a Mischief numeric and reminder result.
- [ ] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
