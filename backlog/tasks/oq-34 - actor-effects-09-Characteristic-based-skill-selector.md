---
id: OQ-34
title: 'actor-effects 09: Characteristic-based skill selector'
status: Done
assignee:
  - '@michal'
created_date: '2026-12-25T01:33:07Z'
updated_date: '2026-12-28T23:35:51Z'
field_updated_at:
  status: '2026-12-28T23:35:51.284Z'
  assignee: '2026-12-28T23:31:59.878Z'
  content: '2026-12-28T23:35:51.284Z'
  labels: '2026-12-28T23:35:51.284Z'
labels:
  - chunk:Fx6a
milestone: m-3
dependencies:
  - OQ-31
documentation:
  - doc-15
ordinal: 34000
workflow_history:
  - at: '2026-12-25T01:33:09Z'
    status: To Do
  - at: '2026-12-28T23:31:59Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T23:35:51Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee adds Befuddle (−20 to INT-based skills) without listing skills: only skills whose own
formula directly references INT are affected. Lore (`@int`) gets −20, while a fixed `70` skill and Dodge (`@dex+10`)
don't. Athletics (`@dex+@str`) matches both STR and DEX selectors, so Strength's and Coordination's conditional entries
both appear when it is tested. Part of chunk **Fx6a**; see the spec (doc-15), sections "Pure effect-contributions
module" (characteristic reference matching) and "Test resolution" (matching), and user stories 59–61.

Matching reads only the skill's own base formula and returns the set of directly referenced characteristics. Braced
references count. `70` and `@skills.x.value` give none. There is no recursion, name inference or algebra.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The skill test modifier target gains a characteristic-based selector (one characteristic) in the editor and data model.
- [x] #2 Skill, weapon and casting tests match through the referenced skill's own formula; rolled special-ability tests match against the ability's own formula.
- [x] #3 Effect-contributions module tests: `@int+@pow` → INT, POW; braced references; `70` and `@skills.x.value` → none; a formula whose characteristic term cancels still counts as a direct reference; selector matching per skill.
- [x] #4 The Actors documentation page gains a Befuddle recipe.
- [x] #5 Manual: the spec's Fx6a rows "Befuddle −20 INT-based" and "Athletics `@dex+@str`, Strength and Coordination conditionals, Ironmind on Persistence" pass (the latter once ticket 08 is in).
- [x] #6 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-28T23:35:51Z

---

Manual QA 2026-12-29, Foundry 14, oq-dev, GM client (headless), one character and one NPC (world actors), same results. Befuddle -20 on "Skills based on" Intelligence, built in the editor: Lore (@int) 42 is tested against 22 and so is a weapon using it; a spell cast with Lore has the -20 in its roll values; a fixed 70 skill, Dodge (@dex+10), Athletics and a skill referencing Lore are unaffected. A rolled ability with @int*2 gets -20, one with @pow*2 does not. Athletics (@dex+@str) lists the Strength and Coordination conditionals, not Ironmind, which Persistence lists. With no characteristic chosen the effect shows No skills chosen. No console errors. Not checked: unlinked tokens, a player client, an actual cast. Conditional choices in casting and rolled-ability dialogs stay with OQ-36. The state label "No skill or group chosen" became "No skills chosen".

---
<!-- COMMENTS:END -->
