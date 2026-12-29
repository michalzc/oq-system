---
id: OQ-88
title: >-
  content 11: Sp5a: negative weapon damage, dice multiplier, Dull Weapon, Damage
  Boosting and True (Weapon)
status: To Do
assignee: []
created_date: '2026-12-25T01:34:44Z'
updated_date: '2026-12-29T01:40:32Z'
field_updated_at:
  content: '2026-12-29T01:40:32.772Z'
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
ordinal: 88000
workflow_history:
  - at: '2026-12-25T01:34:46Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster applies True (Weapon) to a 1D8 sword with Damage Modifier +1D4, and its damage becomes 2D8
+1D4 while the wielder's other sword is unchanged. Dull Weapon 2 makes the same sword 1D8 −4 +1D4, leaving the Damage
Modifier alone, with each component separate on the damage card. Damage Boosting adds 1 per magnitude to the chosen
weapon. First slice of chunk **Sp5**; see the spec (doc-19), sections "Template capability extensions" (weapon dice
multiplier, negative weapon damage term) and "Spell batches", and user stories 13–19, 22, 56–58, 63.

A bound-weapon change can "multiply normal weapon dice" (×2): only the weapon's own dice terms multiply, and the Damage
Modifier and added terms don't. A bound-weapon damage addition may be negative, with the weapon's own dice and the Damage
Modifier kept separate. Before writing code, confirm how the damage roll treats a total below zero; follow that handling
and document it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Bound-weapon changes offer a normal-dice multiplier and negative damage additions, in the editor and data model.
- [ ] #2 Weapon damage and the damage basis apply the multiplier to the weapon's own dice only, and keep negative terms separate from the dice and the Damage Modifier.
- [ ] #3 The pack's Dull Weapon, Damage Boosting and True (Weapon) carry the templates in the spec's Sp5 table, keeping their item ids. Damage Boosting's 5 ENC limit is in its rules text.
- [ ] #4 Effect-contributions module and roll tests: dice multiplier with added terms and DM; negative terms; a total below zero.
- [ ] #5 Worked examples: the spec's True (Weapon) and Dull Weapon rows, plus Damage Boosting.
- [ ] #6 These spells flip to Automated on the coverage page.
- [ ] #7 The Magic documentation page explains both changes, and how a total below zero is handled.
- [ ] #8 Manual: on fresh pack copies, the spec's True (Weapon) and Dull Weapon rows pass, including the damage card components and an unaffected second weapon, with a reload.
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
