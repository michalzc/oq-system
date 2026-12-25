---
id: TASK-48
title: 'application 06: Non-rolled Divine casts offer Apply effect; Shield template'
status: Done
assignee: []
created_date: '2026-12-25T01:33:32Z'
updated_date: '2026-12-25T01:35:25Z'
field_updated_at:
  status: '2026-12-25T01:35:25.118Z'
  content: '2026-12-25T01:35:25.118Z'
labels:
  - chunk:App4
milestone: m-4
dependencies:
  - TASK-45
documentation:
  - doc-16
ordinal: 48000
workflow_history:
  - at: '2026-12-25T01:33:34Z'
    status: To Do
  - at: '2026-12-25T01:35:25Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A priest with Shield 2 Divine (remaining magnitude 2) casts it. The magnitude dialog and the
remaining-magnitude cost work as today, and the card now offers **Apply effect**. Applying Shield to self charges
nothing further: remaining magnitude is 0, once. Divine spells without templates keep their plain card. First slice of
chunk **App4** (it has fewer blockers than ticket 07 and can land first); see the spec (doc-16), sections "Use
ability and non-rolled casts (App4)" and "Representative content", and user stories 46, 47.

The non-rolled Divine cast writes the same cast snapshot as a rolled success, with its chosen magnitude, so Apply effect
and the review dialog work unchanged.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Non-rolled Divine casting keeps its confirmation, magnitude dialog and remaining-magnitude cost and writes a cast snapshot when the spell has templates.
- [x] #2 The Divine card shows Apply effect under the same visibility and permission rules as rolled spell cards.
- [x] #3 Divine spells without templates post today's card.
- [x] #4 The SRD Shield spell ships with its template in the pack source; the coverage inventory row is updated once the inventory exists.
- [x] #5 Spell-casting or applied-effects tests: a Divine snapshot records the chosen magnitude and resolves Shield's values.
- [x] #6 The Magic documentation page explains Divine application.
- [x] #7 Manual: the spec's App4 row "Shield 2 Divine, remaining 2; cast, Apply to self" passes, with reload.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:25Z

---

**2026-12-15, manual QA** (Foundry 14.370, world `oq-dev`, GM client, headless `start-dev`):

- App4 row "Shield 2 Divine, remaining 2; cast, Apply to self": new character *QA Priest 06* with the SRD Shield from
  the system compendium, magnitude 2, remaining 2. Cast through the magnitude dialog at 2: no roll, one card, remaining
  0. The card's snapshot records magnitude 2, spell type divine, Shield's key
  `Compendium.oq.oq-system-spells.Item.lj0twPzomiKt38zt.ActiveEffect.WzpopcygyhAMFu0Q`, armour points +2, 15 minutes.
  Apply effect → Self → Apply: AP 0 → 2, one Shield effect, one receipt; remaining magnitude and MP unchanged.
- After a reload: AP 2, one effect, remaining 0. Clicking Apply effect again shows the earlier application (active)
  with New application unticked; confirming unticked changed nothing.
- A Divine spell without templates (*QA Bless*) posts its card with no flags and no Apply effect; its remaining
  magnitude goes to 0.
- No console errors or warnings.
- Not checked: player-owner and whispered/blind Divine cards (same render hook and permission code as rolled spell
  cards, covered by App1's QA). The coverage inventory doesn't exist yet (content track, Cov), so there is no row to
  update; Shield's row belongs to it when it lands.

**2026-12-15, review fixes:** I acted on the code review:
- The tests now load Shield's template from `src/packs/spells/`.
- Both cast paths share `OQSpell#castSnapshotFlags`.
- Shield's rules text and the Magic page say that it protects only the caster.

After `restart-world` I recast Shield 2 from the rebuilt pack, which gave remaining 0, armour points +2 recorded, and
Apply effect shown. A Divine spell without templates still shows no Apply effect.

---
<!-- COMMENTS:END -->
