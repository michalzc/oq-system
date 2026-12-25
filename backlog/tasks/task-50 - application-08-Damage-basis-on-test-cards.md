---
id: TASK-50
title: 'application 08: Damage basis on test cards'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:36Z'
updated_date: '2026-12-25T01:35:25Z'
field_updated_at:
  content: '2026-12-25T01:35:25.451Z'
labels:
  - chunk:App5
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-33
  - TASK-35
  - TASK-38
documentation:
  - doc-16
ordinal: 50000
workflow_history:
  - at: '2026-12-25T01:33:37Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player attacks with a 1D8 sword, Damage Modifier +1D4, and ticks a conditional +2 in the test
dialog. The attack succeeds. They delete the sword, the effect behind the +2 ends, and they click the card's damage
button: the damage dialog is prefilled with 1D8 +1D4 +2 and still editable, and an edited formula is shown as a manual
adjustment. A fresh attack uses current values and its own choices. On a pre-v0.9 attack card the damage dialog and
resulting card say that current weapon values were used. This is chunk **App5**; see the spec (doc-16), section
"Damage basis (App5)", and user stories 49–54.

Every test card that offers follow-up damage (weapon and rolled-ability tests) records a **damage basis** in its system
flags: normal weapon dice, whether the Damage Modifier applies and its resolved value, item-local and actor-wide
unconditional damage terms with sources, selected conditional damage contributions with sources, test outcome, and
actor and item identity. The damage action rolls the basis and needs no live item. Components stay distinguishable on
the damage card for later True Weapon and manual immunity handling; no new damage rules.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Successful weapon and rolled-ability test cards record a damage basis with separate components and sources.
- [ ] #2 The card's damage action rolls from the basis after the weapon is edited or deleted, an effect ends or the Damage Modifier changes. Permission: a GM or the owner of the recorded actor.
- [ ] #3 The damage dialog is prefilled with the recorded formula and stays editable; an edit is marked as manual on the damage card.
- [ ] #4 The damage card keeps weapon dice, Damage Modifier, item-local, actor-wide and conditional terms distinguishable.
- [ ] #5 Pre-v0.9 cards keep the live-item damage action; dialog and card state that current weapon values were used.
- [ ] #6 Roll test file: basis capture from weapon damage, Damage Modifier and selected conditional contributions; the follow-up formula is built from the basis independently of current values.
- [ ] #7 The Rolls documentation page explains the damage basis and old-card damage.
- [ ] #8 Manual: every App5 row of the spec's acceptance table passes, plus a fresh attack after the change using current values.
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
