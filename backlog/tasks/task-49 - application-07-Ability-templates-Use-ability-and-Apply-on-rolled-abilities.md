---
id: TASK-49
title: 'application 07: Ability templates, Use ability and Apply on rolled abilities'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:34Z'
updated_date: '2026-12-25T01:35:25Z'
field_updated_at:
  content: '2026-12-25T01:35:25.287Z'
labels:
  - chunk:App4
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-45
  - TASK-41
documentation:
  - doc-16
ordinal: 49000
workflow_history:
  - at: '2026-12-25T01:33:36Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee gives a Ghoul's Howl ability an "apply to recipient" template (Demoralise numbers plus
reminders) next to any owner passives. On the actor sheet the ability, which has no test formula, now has **Use
ability**: it posts a card with the ability's rules text and Apply effect, with no roll, no MP and no toggling of the
ability's own passives (an ability with a +2 AP passive leaves the owner's AP unchanged). Applying to two targets halves
their combat skills and shows the reminders. A rolled creature ability's success or critical card offers Apply effect
like a spell card. Abilities without templates keep posting their description, and range, resistance and who is
affected stay the Referee's call. Second and last slice of chunk **App4**; see the spec (doc-16), sections
"Effect templates" and "Use ability and non-rolled casts (App4)", and user stories 42–45, 47, 48.

Special abilities gain the "apply to recipient" role in their Effects section next to "owner while active". Ability
templates have fixed values only (no per-magnitude). Use ability and rolled-ability successes write the same cast
snapshot as spells.

**Dependency notes:** 03 (Application receipts, repeat clicks and the double-submit guard), actor-effects 16 (Creature
ability passives) (TASK-41) (closes Itm2, gives abilities their
Effects section)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Special-ability Effects sections offer the "apply to recipient" role; its templates take fixed values only.
- [ ] #2 Abilities with templates and no test formula show Use ability on character and NPC sheets; it posts a card with rules text and snapshot, and never rolls, charges MP or toggles the ability's passives.
- [ ] #3 Successful and critical rolled-ability cards with templates show Apply effect; failures don't.
- [ ] #4 Abilities without templates keep posting their description.
- [ ] #5 Applied-effects module tests: ability snapshot resolution with fixed values.
- [ ] #6 The Magic documentation page explains Use ability and has a Ghoul Howl recipe built by hand.
- [ ] #7 Manual: the spec's App4 rows "Ghoul with hand-built Howl; Use ability; Apply to two targets" and "Ability with passive +2 AP and a template; Use ability" pass, plus a rolled ability success and failure.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
