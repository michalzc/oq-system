---
id: TASK-39
title: 'actor-effects 14: Item-local weapon hit modifier'
status: Done
assignee: []
created_date: '2026-12-25T01:33:16Z'
updated_date: '2026-12-25T01:35:23Z'
field_updated_at:
  status: '2026-12-25T01:35:23.546Z'
  content: '2026-12-25T01:35:23.546Z'
labels:
  - chunk:Itm1
milestone: m-3
dependencies:
  - TASK-38
  - TASK-31
documentation:
  - doc-15
ordinal: 39000
workflow_history:
  - at: '2026-12-25T01:33:18Z'
    status: To Do
  - at: '2026-12-25T01:35:23Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee gives sword A a "this item" effect with +2 to hit. Attacks with A show the +2 as a magic
modifier in the test dialog and on the card, competing with the skill's own effect modifiers under the
strongest-modifier rule. Sword B and the skill are unaffected. Second and last slice of chunk **Itm1**; see the
spec (doc-15), sections "Item effects (Itm1, Itm2)" and "Test resolution", and user stories 72, 74, 75.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 For "this item" definitions the editor also offers the weapon hit modifier target (add).
- [x] #2 Weapon tests include the weapon's item-local hit modifiers in the same strongest-magic-modifier selection as the referenced skill's contributions.
- [x] #3 Dialog and card show the item-local modifier and its source.
- [x] #4 Effect-contributions module tests: weapon contributions scoped to one weapon, competing with skill modifiers.
- [x] #5 The Items documentation page's weapon recipe covers the hit modifier.
- [x] #6 Manual: the spec's Itm1 row "Swords A (+2 hit local) and B, same skill" passes (roll A, B and the skill; rename, store and ready A; copy A to another actor).
- [x] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:23Z

---

### 2026-12-15: implemented

- Vocabulary: new target `weaponHit` (add only, a number) in `EFFECT_TARGETS`; the "this item" role offers
  `weaponHit` and `weaponDamage`. Actor effects are not offered it.
- `weaponTestContributions(test, changes, itemEffects)` in the effect-contributions module: the skill's
  `skillTestContributions`, with the magic modifier chosen by one strongest-modifier selection (`strongestModifier`,
  shared with `skillTestModifier`) over the skill's matching modifiers and the weapon's own enabled "this item" hit
  modifiers. The skill multiplier stays the skill's. `OQWeapon#calculateRollValues` uses it with the actor's changes
  from `getDataForItems()` and its own effects, so the dialog and card (the existing magic-modifier part) show the
  local modifier, a tie, and its effect and source with no template change.
- Docs: Items page lists both "this item" targets, explains that hit modifiers compete with the skill's, and the
  enchanted-sword recipe adds +2 hit; Rolls page names the weapon's own hit modifiers.

---

created: 2026-12-25T01:35:23Z

---

### 2026-12-15: manual QA

Foundry 14.370, world `oq-dev`, GM client, headless. Character "QA Itm1-14 PC" (copied from "QA Itm1 PC": Close
Combat 47, Sword A and B both Close Combat, weapon mod -16), Sword A's damage effect removed.

- Sword A sheet, Add effect: role This item, `transfer: false`. Add change offered "Weapon hit modifier" (default,
  number input) and "Weapon damage", operation Add only. Switching the target both ways, and firing `change` on every
  control, raised no exception. Saved "Enchanted edge" (Dwarf smith), weaponHit +2.
- Dialog rolls: Sword A dialog "Magic modifier +2 Enchanted edge (Dwarf smith)"; card the same, rolled against 33
  (47 + 2 − 16). Sword B: no magic modifier, 31. Close Combat: none, 47.
- With an actor effect on Close Combat (quick rolls): +10 → A and B both "+10 Skill 10"; +1 → A "+2 Enchanted edge",
  B "+1 Skill 1"; −2 → A "Tie, neither applied: +2 Enchanted edge −2 Skill -2", B "−2".
- Rename, stored, readied: A keeps +2 each time; B 0.
- Copy of A to NPC "QA Itm1-14 NPC" (with Close Combat): effect kept (thisItem, transfer false, weaponHit 2), copy's
  magic modifier +2; the original kept its effect.
- After a reload: A +2, B 0, Close Combat 0, NPC copy +2, NPC Close Combat 0. No console errors or warnings.
- Fixtures (both actors) and their 9 chat messages were deleted afterwards.

Checks: `yarn test` 517 passing, `yarn lint` clean, `yarn build` and `yarn check:docs` pass.

Not checked: a player client, unlinked tokens, spell casting (unchanged).

---

created: 2026-12-25T01:35:23Z

---

### 2026-12-15: review

- Standards and spec reviews found no violations or missing requirements.
- Applied: `itemLocalChanges` is shared by `weaponDamage` and `weaponTestContributions`; `weaponTestContributions`
  no longer computes the skill's magic modifier only to replace it; test helper renamed `weaponHitChange`.
- Not applied: the weapon reads the actor's changes through `getDataForItems()` (repeated work per weapon, but
  CLAUDE.md lets items read only that) and builds the skill's test key `{ id, group }` as `skill.js` does.
- After the fixes, in the world: Sword A +2 magic modifier and `1d8 +1d4 +1D4`; Sword B and Close Combat unchanged.

---
<!-- COMMENTS:END -->
