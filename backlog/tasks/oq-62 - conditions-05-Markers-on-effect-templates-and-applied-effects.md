---
id: OQ-62
title: 'conditions 05: Markers on effect templates and applied effects'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:58Z'
updated_date: '2026-12-29T19:02:09Z'
field_updated_at:
  status: '2026-12-29T19:02:09.016Z'
  assignee: '2026-12-29T18:52:50.402Z'
  content: '2026-12-29T19:02:09.016Z'
  labels: '2026-12-29T19:02:09.016Z'
labels:
  - chunk:Cnd1
milestone: m-5
dependencies:
  - OQ-60
  - OQ-44
documentation:
  - doc-17
ordinal: 62000
workflow_history:
  - at: '2026-12-25T01:33:59Z'
    status: To Do
  - at: '2026-12-29T18:52:50Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T19:02:09Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee gives a Demoralise spell template the Demoralised reminder, its combat-skill change and a
marker from the Conditions field. A caster succeeds, someone clicks **Apply effect**, and the recipient's applied
effect carries the marker: the icon appears on the token and tracker and the condition shows in the sheet summary.
Editing or deleting the spell afterwards changes nothing about what the card applies, markers included. Ability
templates carry markers the same way. This is the step the spec assigns to "whichever of Cnd1 and App1 lands second";
it belongs to neither chunk alone. See the spec (doc-17), section "Markers and standalone markers" (markers on
templates), user story 13, and the application spec (doc-16), section "Historical cast
snapshot".

The cast snapshot records each template's markers alongside its resolved changes, and the applied effect is created
with them. Apply effect still reads only the snapshot. Cards created before this ticket have no markers in their
snapshot and apply effects without markers.

**Dependency notes:** 03 (Conditions field in the effect editor),
application 02 (Apply effect from a successful spell card) (OQ-44),
which creates the cast snapshot and applied effects
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The Conditions field is available on every "apply to recipient" template, so spell templates have it now and ability templates (application 07 (OQ-49)) get it without further work, whichever lands first.
- [x] #2 The cast snapshot records each template's markers; the applied effect carries them.
- [x] #3 Editing or deleting the template after the cast does not change the markers applied from that card.
- [x] #4 A snapshot without markers (older cards) applies without error and without markers.
- [x] #5 Applied-effects module tests: snapshot resolution keeps a template's markers; a snapshot without markers resolves to none.
- [x] #6 The Magic documentation page mentions markers on templates.
- [x] #7 Manual: apply a template carrying Paralysed from a card; the recipient shows the Paralysed icon, chip and row marker; delete the spell and apply the card again to a second recipient with the same result.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T19:02:09Z

---

Manual QA 2026-12-29, Foundry 14.371, world oq-dev, GM client. All fixtures removed.
- Divine spell with a template built in the editor (Prone, Heavily fatigued, Paralysed), cast from the linked character. Applied from its card to an unlinked character; spell deleted; applied again from the same card to an unlinked NPC. Both, after a reload: chips, row markers, token and tracker icon; the other token of each actor unmarked. The dialog lists the conditions.
- Token and tracker draw the icon of the applied effect (OQ-61); the icon of Paralysed itself is in the chip and the row marker.
- Older card without markers: applies, with no conditions (effect-editor suite).
- start-dev test on the final code: effect 14/14, effect-editor 62/62, item-passives 69/69, roll-dialog 109/109.
Not covered: a player client.

---

created: 2026-12-29T19:02:09Z

---

Review 2026-12-29 (standards and spec): no blocking findings. Fixed: a change of conditions on an effect marked to end or replace now asks for a new review; the Conditions hint and the Magic and Conditions pages on templates and Dead; a shared style for condition labels; a shared applyTo helper of the browser suites.
Added beyond the criteria: the Apply dialog lists the conditions of each template.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Templates have the Conditions field; the cast snapshot records their statuses (absent on older cards, version unchanged) and the applied effect carries them.
<!-- SECTION:FINAL_SUMMARY:END -->
