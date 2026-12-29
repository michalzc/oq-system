---
id: OQ-36
title: 'actor-effects 11: Choices and reminders in casting and rolled-ability dialogs'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:11Z'
updated_date: '2026-12-29T00:36:12Z'
field_updated_at:
  content: '2026-12-25T01:35:23.035Z'
  status: '2026-12-29T00:36:12.511Z'
  assignee: '2026-12-29T00:36:12.511Z'
labels:
  - chunk:Fx6b
  - ready-for-agent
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
- [ ] #1 The spell cast dialog lists conditional choices matching its casting skill, unchecked, and a reminders section.
- [ ] #2 Rolled special-ability dialogs list conditional choices matching the all-skills selector or characteristic selectors against the ability's own formula, and a reminders section.
- [ ] #3 Selected choices join the strongest-magic-modifier selection; the result card shows selected entries and reminders.
- [ ] #4 Non-rolled Divine casting is unchanged.
- [ ] #5 The Rolls documentation page covers casting and ability dialogs.
- [ ] #6 Manual: an MP spell with a matching conditional on its casting skill and a rolled ability with an all-skills conditional each list and apply the choice; a Divine spell is unchanged.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
