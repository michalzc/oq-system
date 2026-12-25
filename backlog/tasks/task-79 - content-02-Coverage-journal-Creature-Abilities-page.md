---
id: TASK-79
title: 'content 02: Coverage journal: Creature Abilities page'
status: Done
assignee: []
created_date: '2026-12-25T01:34:28Z'
updated_date: '2026-12-25T01:35:29Z'
field_updated_at:
  status: '2026-12-25T01:35:29.963Z'
  content: '2026-12-25T01:35:29.963Z'
labels:
  - chunk:Cov
milestone: m-7
dependencies:
  - TASK-78
documentation:
  - doc-19
ordinal: 79000
workflow_history:
  - at: '2026-12-25T01:34:29Z'
    status: To Do
  - at: '2026-12-25T01:35:29Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee opens the Creature Abilities page of the coverage journal and finds every creature rule
family from the SRD bestiary and Animal List, each with its treatment, what the system calculates and the steps to run it
by hand. Rules that are only profile data (giant height, elemental scores, mummification, skeleton mindlessness, magic
spirit traditions) say "author the creature's statistics", so nobody looks for an ability item that would double-count
them. Second and last slice of chunk **Cov**; see the spec (doc-19), section "Coverage treatments and the coverage
page", and user stories 2–4, 9, 11, 12.

Until ability items exist, a row links its Bestiary journal page, or cites the SRD section for an Animal List family
(Giant Spider, Viper), and every row says Manual. Ability batches relink their rows to the items and flip them. The
reclassifications to Manual (Dragon breath exhaustion, Duck swimming, Elemental same-element concealment) are recorded on
the Overview page.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The journal has a Creature Abilities page with 88 rule-family rows following the row contract.
- [x] #2 Rows link Bestiary journal pages by UUID; Animal List families cite the SRD section.
- [x] #3 Profile-data rows say to author the creature's statistics.
- [x] #4 Every row states what the system calculates and a concrete manual workflow, rewritten from the bestiary draft for players and GMs.
- [x] #5 The Overview page records the three creature reclassifications and the creature source ambiguities (werewolf rounding and damage, gargoyle's unsigned modifier, ingested-versus-sting venoms, pain spirit wording, healing spirit HP, vampire hit locations, elemental attack values).
- [x] #6 The pack-content test parses creature rows: 88 rows, valid treatments, and each journal link resolves to an existing Bestiary page. Removing a row fails the test.
- [x] #7 The bestiary inventory draft gets a note at its top pointing to the page and is no longer maintained.
- [x] #8 Manual: the spec's first Cov row passes in full (164 spell rows and 88 creature rows), and a creature row's link opens its Bestiary page.
- [x] #9 `yarn build:docs` output is included, and `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:29Z

---

**2026-12-15, implementation.** New page `Creature Abilities` (`ARJEHlhoqBuF2qoC`) in the Spell and Ability Coverage
journal, authored in `docs/packs/documentation/spell-and-ability-coverage/Creature_Abilities.html`: 88 rows, all
Manual, first cell `<Bestiary page link>: <rule family>` (Nymphs and Spirits rows link the shared page with the
subtype as link text), Giant Spider and Viper rows cite "SRD Animal List". Workflows were checked against
`docs/OpenQuest3-SRD/OQ3-SRD-Creatures.adoc`, not only the draft; they link Demoralise, Heal, Mischief and Repair and
Replace where a creature rule says "as the spell". Status markers named are core's (Poisoned, Paralyzed, Burning,
Restrained, Diseased, Unconscious, Dead); Petrified has no core marker, so it is a reminder effect.

The Overview gained: creature rows in "Reading a row"; "Creature rules handled differently" (profile-data rows and the
three reclassifications, worded as shipped behaviour: they stay Manual even once items exist); rulings Gargoyle +50 and
Pain spirit throughout possession; and the seven creature source ambiguities. Healing spirit: Spirit Combat takes
Magic Points (SRD Combat chapter), so the page says reading "Hit Points" as Magic Points is the GM's ruling.

Test: `test/test-pack-content.js`, "Creature coverage": every Bestiary link resolves, Animal List rows cite it, valid
treatments, per-creature rule-family counts (from inventory B001–B088) and 88 in total. Removing Troll's Regeneration
row fails with "Troll has 2 creature coverage rows, expected 3"; a broken Basilisk page id fails naming the row.

**Manual QA, 2026-12-15.** Foundry 14, world `oq-dev`, GM client, headless `start-dev`.
- The journal has five pages; table rows: Personal Magic 71, Divine Magic 54, Sorcery 39 (164), Creature Abilities 88.
  Enriched links: 71/53/38 spell links and 91 on the creature page (85 Bestiary, 6 spell), none broken.
- Clicking the first creature link (Basilisk) opened the Bestiary journal on its Basilisk page.
- The creature table wraps within the window like the spell pages. No console errors or warnings.
- Not checked: a player client's view (pack ownership unchanged).

**Review, 2026-12-15.** Standards and Spec reviews of cfbc9f0. Fixed: the Overview's creature section no longer
promises later ability items (shipped behaviour only) and gives the real limit ("an effect cannot set a test value",
not "effects can only add"); the Troll row follows the SRD ("does not work on fire damage") without an invented HP
cap; the Vampire sunlight row leaves armour to the GM; the Mummy and Spirits rows say their 0 or absent
characteristics are statistics; the test asserts the Bestiary journal exists, checks a link's journal id too, and
shares the row-cell check between both suites. Kept: Giant Spider's DEX effect "Minimum 0" (the SRD's paralysis at 0
DEX), and the failure naming the creature rather than the family (the checkbox asks only that removal fails).
Rechecked in `oq-dev` after restart-world: 164 + 88 rows, no broken links, no console errors.

---
<!-- COMMENTS:END -->
