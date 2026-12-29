---
id: OQ-36
title: 'actor-effects 11: Choices and reminders in casting and rolled-ability dialogs'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:11Z'
updated_date: '2026-12-29T00:57:53Z'
field_updated_at:
  status: '2026-12-29T00:57:53.983Z'
  assignee: '2026-12-29T00:36:12.511Z'
  content: '2026-12-29T00:57:53.983Z'
  labels: '2026-12-29T00:57:53.983Z'
labels:
  - chunk:Fx6b
milestone: m-3
dependencies:
  - OQ-33
  - OQ-34
documentation:
  - doc-15
ordinal: 36000
workflow_history:
  - at: '2026-12-25T01:33:12Z'
    status: To Do
  - at: '2026-12-29T00:36:12Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T00:57:53Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player casting an MP spell or rolling a special ability sees the same matching conditional choices
(Ironmind against mental magic, Hinder on the next relevant test) and reminders section as in skill tests, and the
result card records the selection and the reminders. Non-rolled Divine casting stays unchanged: no skill test or
checkbox is invented. First slice of chunk **Fx6b**; see the spec (doc-15), section "Test resolution", and user
stories 70, 71.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The spell cast dialog lists conditional choices matching its casting skill, unchecked, and a reminders section.
- [x] #2 Rolled special-ability dialogs list conditional choices matching the all-skills selector or characteristic selectors against the ability's own formula, and a reminders section.
- [x] #3 Selected choices join the strongest-magic-modifier selection; the result card shows selected entries and reminders.
- [x] #4 Non-rolled Divine casting is unchanged.
- [x] #5 The Rolls documentation page covers casting and ability dialogs.
- [x] #6 Manual: an MP spell with a matching conditional on its casting skill and a rolled ability with an all-skills conditional each list and apply the choice; a Divine spell is unchanged.
- [x] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T00:57:53Z

---

Implemented in ba6629f; review and QA fixes in aebaa80. A spell is matched by its casting skill, a rolled ability by its own formula only. Reminders are on every test card, skill, weapon and quick rolls included (doc-15 asks for it), which covers that part of OQ-37 criterion 3.

Manual QA 2026-12-29, Foundry 14.371, oq-dev, GM client (headless), before the fixes: MP spell with casting skill 50, +20 on that skill ticked: 1d100 <= 70, card lists the choice and three reminders, MP spent; on an NPC with -30 on all skills ticked too: <= 20. Rolled ability 60, -30 on all skills ticked: <= 30 with choice and reminders. Divine spell: only magnitude and visibility, card without test, choices or reminders, MP unchanged. After the fixes the suites pass again (effect 13/13, roll-dialog 105/105). Not checked: a player client, unlinked tokens.

Fixed after review and QA: tall roll dialogs pushed Roll and Cancel out of view, and now their content scrolls (buttons at 730-762 px in a 768 px viewport); an ability whose formula gives no value, such as one with dice, offers no choices; testedSkill renamed to effectTest. Left as is: the ability dialog shows Other Mods blank instead of 0 (older behaviour, the roll is correct); an effect changed while a dialog is open still counts as it was when the dialog opened, as in skill tests.

---
<!-- COMMENTS:END -->
