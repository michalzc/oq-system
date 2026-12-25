---
id: TASK-93
title: 'content 16: Sp6c: sense and permission reminders'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:53Z'
updated_date: '2026-12-25T01:35:32Z'
field_updated_at:
  content: '2026-12-25T01:35:32.352Z'
labels:
  - chunk:Sp6c
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-61
documentation:
  - doc-19
ordinal: 93000
workflow_history:
  - at: '2026-12-25T01:34:55Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player casts Water Breath and a reminder sits on their sheet and token for its duration, so they
remember what they can do and for how long. Fly's reminder states the flying speed (6m plus 2m per allocated magnitude)
and leaves walking movement alone. Care's reminder tells the Referee to apply the caster's current Protection or
Countermagic to the recipient through their normal cards. This is chunk **Sp6c**; see the spec (doc-19), section
"Spell batches" (Sp6c) and user stories 13–22, 69–71.

All these templates are reminder-only and need no new capability. Fly and Care are the reclassifications from Assisted to
Manual already recorded on the Overview page.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cushion Fall, Skin of Life, Walk on (Element), Water Breath, Breathe Water, Tongues, Mindspeech, Back Eyes, Babel, Fly, Care, Cover Blind Side and Farsight carry reminder templates, keeping their item ids.
- [ ] #2 Durations come from each Duration trait; rolled, concentration and until-used durations carry no clock and say so.
- [ ] #3 Fly and Care carry the wording above and change no value.
- [ ] #4 Every template carries no numeric change.
- [ ] #5 These rows stay Manual on the coverage page and describe the reminder.
- [ ] #6 Manual: on fresh pack copies, Water Breath, Fly (movement unchanged) and Care show their reminders on the token and tracker, plus a Divine spell (Breathe Water) from a non-rolled card, with a reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
