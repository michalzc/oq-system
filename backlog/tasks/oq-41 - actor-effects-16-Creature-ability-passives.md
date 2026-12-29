---
id: OQ-41
title: 'actor-effects 16: Creature ability passives'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:20Z'
updated_date: '2026-12-29T14:39:12Z'
field_updated_at:
  status: '2026-12-29T14:39:12.605Z'
  assignee: '2026-12-29T14:07:30.584Z'
  content: '2026-12-29T14:39:12.605Z'
  labels: '2026-12-29T14:39:12.605Z'
labels:
  - chunk:Itm2
milestone: m-3
dependencies:
  - OQ-40
documentation:
  - doc-15
ordinal: 41000
workflow_history:
  - at: '2026-12-25T01:33:21Z'
    status: To Do
  - at: '2026-12-29T14:07:30Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T14:39:12Z'
    author: '@claude'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee gives a creature's special ability (thick hide, or a regeneration reminder) an "owner
while active" effect. It applies whenever its switch is on; switching it off removes the benefit and leaves the ability
item unchanged. A passive bound to a named skill shows a missing target after being copied to another actor, until
someone rebinds it in the editor. Second and last slice of chunk **Itm2**; see the spec (doc-15), section "Item
effects (Itm1, Itm2)", and user stories 81, 83.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Special-ability sheets gain the Effects section with the "owner while active" role. Special abilities have no eligible states; only the switch gates them.
- [x] #2 Ability passives appear in the actor's passives group with their source.
- [x] #3 A named-skill selector on a passive binds by skill identity within the owning actor. After a copy to another actor it shows a missing target with no contribution until rebound. Group, all and characteristic selectors work anywhere.
- [x] #4 Effect-contributions module tests: ability passive eligibility by switch only; missing named target after copy.
- [x] #5 The Items documentation page covers creature ability passives.
- [x] #6 Manual: the spec's Itm2 row "Creature ability passive +2 AP: switch off; on" passes, plus a named-skill passive copied to another actor and rebound.
- [x] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-29T14:39:12Z

---

Manual QA, 2026-12-29: Foundry 14.371, world oq-dev, GM client (headless Chromium).
- Ability passive +2 AP on a linked NPC, built in the editor: AP 2; switch off 0; on 2; same after each reload. The ability item was otherwise unchanged and no effect appeared on the actor.
- The same switch on an unlinked NPC and character, with a reload before each step and an HP write after each switch: AP 2 / 0 (after the fix in db56752).
- Named-skill passive +20 dragged to another actor: "Missing target", no contribution, also after a reload; rebound in the editor: +20 and Enabled. The original kept its +20.
- Browser suites on the final code: effect 14, item-passives 69, roll-dialog 109, all passed.

Review (Standards and Spec, since b9506a6): no serious findings; documentation points fixed in db56752. A copied named-skill passive stays bound when the other actor has the very same skill item (same ID); the Items page says so.
Seen, not changed: a very long ability name (about 85 characters) widens the NPC sheet's ability list and gives the Details tab a horizontal scrollbar. OQ-41 changed no templates or styles.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Special abilities offer owner passives gated only by their switch; the Items page covers them.
<!-- SECTION:FINAL_SUMMARY:END -->
