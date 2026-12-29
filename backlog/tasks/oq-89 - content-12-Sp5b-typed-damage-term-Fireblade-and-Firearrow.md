---
id: OQ-89
title: 'content 12: Sp5b: typed damage term, Fireblade and Firearrow'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:46Z'
updated_date: '2026-12-29T01:40:32Z'
field_updated_at:
  content: '2026-12-29T01:40:32.886Z'
labels:
  - chunk:Sp5
  - ready-for-agent
milestone: m-7
dependencies:
  - OQ-80
  - OQ-50
  - OQ-51
  - OQ-116
  - OQ-118
documentation:
  - doc-19
ordinal: 89000
workflow_history:
  - at: '2026-12-25T01:34:48Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A player applies Fireblade to a 1D8 sword, attacks and rolls damage. The card shows 1D8 normal and
1D10 fire as separate labelled components, so the GM can tell fire from normal damage. Firearrow adds its 1D10 fire to
the chosen missile weapon, and its rules text tells the GM to edit the damage dialog when ruling that fire replaces
normal damage. Part of chunk **Sp5**; see the spec (doc-19), sections "Template capability extensions" (typed damage
term) and "Spell batches", and user stories 13–19, 22, 59, 60, 63.

An added damage term may carry a damage type label. The damage basis and card show it as a separate labelled component.
There are no damage-type immunity or resistance rules: the label is information for the table.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Damage additions can carry a damage type label, in the editor and data model.
- [ ] #2 The damage basis keeps the typed term separate, and the damage card shows it with its label.
- [ ] #3 Damage terms without a label look exactly as before.
- [ ] #4 The pack's Fireblade and Firearrow carry the templates in the spec's Sp5 table, keeping their item ids. Rules text covers burning, the exclusions (Weapon Enhance, others listed in the spec) and Firearrow's replacement reading.
- [ ] #5 Firearrow's rules text says it's for a missile weapon; the dialog needs no new weapon filter.
- [ ] #6 Effect-contributions module and roll tests: a typed term survives basis capture and formula building.
- [ ] #7 Worked example: the spec's Fireblade row.
- [ ] #8 Fireblade and Firearrow flip to Assisted on the coverage page.
- [ ] #9 The Magic documentation page explains typed damage terms.
- [ ] #10 Manual: on fresh pack copies, the spec's Fireblade row passes, plus Firearrow on a bow and an edited damage dialog for the replacement reading, with a reload.
- [ ] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T00:57:54Z

---

From the OQ-116 review: contributions name no value kind, so formatContribution picks one by value (holds in effect-value-kinds.js). Today number claims every non-string and damageTerm every string, so a typed damage term needs those rules changed or its kind passed with the contribution.

---
<!-- COMMENTS:END -->
