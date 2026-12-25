---
id: TASK-96
title: 'content 19: Abilities that leave a state: reminder templates'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:59Z'
updated_date: '2026-12-25T01:35:32Z'
field_updated_at:
  content: '2026-12-25T01:35:32.856Z'
labels:
  - chunk:Ab5
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-94
  - TASK-49
  - TASK-61
  - TASK-62
documentation:
  - doc-19
ordinal: 96000
workflow_history:
  - at: '2026-12-25T01:35:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A giant spider hits a character with its web. The Referee clicks **Use ability** on Webbed and applies
it, and the victim's token shows Entangled with the escape target and web HP in its rules. Petrified, Burning Body, Holy
Symbol Repulsion, Corrosive Blood and Nauseating Scream work the same way, so the target's state stays visible until
someone ends it. Last slice of chunks **Ab5a and Ab5b**; see the spec (doc-19), section "Ab5a, Ab5b Manual creature
abilities", and user stories 75, 76, 78–81, 98.

These six items are created here whole, with their rules text and templates. All of them stay Manual because the templates
are reminders. Use the palette marker where one exists.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Webbed (Giant Spider) carries Entangled, with the escape target and web HP, and quotes the Animal List rule in full because the journal has no page for it.
- [ ] #2 Burning Body (Mummy) carries Burning.
- [ ] #3 Petrified (Gorgon), Holy Symbol Repulsion (Vampire), Corrosive Blood (Basilisk, on the struck weapon's wielder) and Nauseating Scream (Pentaghast) carry reminders.
- [ ] #4 Each item has a Source link or SRD citation, and rolled durations are stated in the rules text with no clock.
- [ ] #5 Use ability posts no roll and charges no MP.
- [ ] #6 Every template carries no numeric change, and the coverage rows link their items and stay Manual.
- [ ] #7 Worked example: one reminder ability changes no value.
- [ ] #8 Manual: use and apply each of the six abilities on fresh copies; the marker or reminder shows on the token and tracker with its rules, with a reload.
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
