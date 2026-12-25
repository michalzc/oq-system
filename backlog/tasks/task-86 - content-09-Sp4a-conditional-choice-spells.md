---
id: TASK-86
title: 'content 09: Sp4a: conditional choice spells'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:40Z'
updated_date: '2026-12-25T01:35:31Z'
field_updated_at:
  content: '2026-12-25T01:35:31.146Z'
labels:
  - chunk:Sp4
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-82
  - TASK-33
documentation:
  - doc-19
ordinal: 86000
workflow_history:
  - at: '2026-12-25T01:34:42Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A character with Coordination 2 tests Athletics and sees +20 offered unchecked, labelled "DEX-based
use", while Dodge gets +20 automatically and combat order rises. Ironmind, Truth Seeker, Second Sight, Resist (Element)
and Create Godform appear unchecked, with their condition text, on the tests they can match. Shield 2 now offers +20
"against malign magic" on Persistence alongside its AP. First slice of chunk **Sp4**; see the spec (doc-19), section
"Spell batches" (Sp4 table), the note on the resistance group in "Further Notes", and user stories 13–19, 22, 47, 49, 52,
54.

This is template authoring only, with no new capability. Everything that applies together goes in one template:
Coordination's order, Dodge and Athletics choice are three changes of one template. Resistance-group choices also appear
on Dodge tests by design, because they're unchecked and the person rolling judges relevance.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The pack's Coordination, Ironmind, Truth Seeker, Second Sight, Resist (Element) and Create Godform (Deity) carry the templates in the spec's Sp4 table, keeping their item ids.
- [ ] #2 Shield gains its resistance-group conditional, if its template shipped with AP only.
- [ ] #3 Rules text carries each remainder: Truth Seeker excluding other spell bonuses, Resist's damage reduction as a reminder, Create Godform's temporary spells and knowledge.
- [ ] #4 Truth Seeker carries no clock and says how it ends.
- [ ] #5 Worked examples: Coordination 2 and the spec's Shield 2 row, with choices selected and unselected.
- [ ] #6 These spells' coverage rows flip to their target treatments; Coordination's Automated parts are described in its Assisted row.
- [ ] #7 Manual: on fresh pack copies, the spec's Sp4 Shield row passes, and the Coordination part of its Athletics row, on a character and an NPC with a reload.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
