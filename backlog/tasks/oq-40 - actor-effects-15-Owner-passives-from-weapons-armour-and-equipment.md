---
id: OQ-40
title: 'actor-effects 15: Owner passives from weapons, armour and equipment'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:18Z'
updated_date: '2026-12-29T02:34:18Z'
field_updated_at:
  status: '2026-12-29T02:34:18.185Z'
  assignee: '2026-12-29T02:21:14.630Z'
  content: '2026-12-29T02:34:18.185Z'
  labels: '2026-12-29T02:34:18.185Z'
labels:
  - chunk:Itm2
milestone: m-3
dependencies:
  - OQ-38
  - OQ-116
  - OQ-118
documentation:
  - doc-15
ordinal: 40000
workflow_history:
  - at: '2026-12-25T01:33:20Z'
    status: To Do
  - at: '2026-12-29T02:21:14Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T02:34:18Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee gives a ring an "owner while active" effect with +2 AP. While the ring is readied its
owner gains 2 AP; carried or stored it gives nothing; readied again it gives 2 (never 4). Each passive has its own
on/off switch and a set of eligible states the Referee can change (tick "carried" and it works while carried). The
actor's Effects list shows passives from items in their own group, with the source item, its state and why an inactive
one is inactive; toggling there updates the definition on the item. Worn-armour AP stays separate from an armour
passive. First slice of chunk **Itm2**; see the spec (doc-15), sections "Item effects (Itm1, Itm2)", "Actor
preparation order" and "Sheets and editor", and user stories 77–80, 82–86.

Owner passives use transfer on and are collected from the actor's items before base data preparation, using their
stored state. Ineligibility is reported through the effect's suppression (core `isSuppressed`), so core expiry and
disabling checks still apply. No actor-owned mirror copy is ever created. Confirm in the v14 sources that transferred
item effects are visible to the actor before base data preparation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The role field gains "owner while active" (transfer on), offering the actor change vocabulary in the editor.
- [x] #2 Each passive stores eligible states (defaults: readied for weapons and equipment, worn for armour, natural for natural weapons and armour; carried or stored can be ticked) and a switch defaulting to on.
- [x] #3 Armour and equipment sheets gain the Effects section; weapons offer both roles.
- [x] #4 Passive eligibility is computed in the pure module (item type, state, eligible states, switch) and reported through suppression.
- [x] #5 The actor Effects list shows a passives group with source item, state and inactive reason (disabled, item not in an eligible state); toggling there writes to the item's definition.
- [x] #6 Deleting an item removes its passives; copying an item to another actor brings them with no duplicate left behind.
- [x] #7 Passives on an unlinked token's items affect only that token's actor.
- [x] #8 Effect-contributions module tests: passive eligibility by item type, state, eligible states and switch.
- [x] #9 The Items and Actors documentation pages explain owner passives and eligible states, with a ring of protection recipe.
- [x] #10 Manual: the spec's Itm2 rows "Ring readied", "Ring passive with carried ticked", "Ring copied to actor B" and "Two unlinked tokens share base actor and item IDs" pass, with reloads.
- [x] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T02:34:18Z

---

2026-12-29, implementation, review and manual QA (Foundry 14, world oq-dev, GM client).

Core sources: Actor collections, item effects included, are initialised before prepareData, so passives are visible in prepareBaseData. Core resets the actor when an effect of one of its items changes.

Manual rows, all passed: "Ring readied" +2 AP; carried 0; stored 0; readied 2. "Ring passive with carried ticked": set carried, 2 AP. "Ring copied to actor B": B 2 AP by its own state, original deleted: A 0 AP, no effect left on either actor. "Two unlinked tokens share base actor and item IDs": ring readied on one token: 2, the other and the base actor 0. After reload: B 2, first token 2, second token 0. Also checked: two copies of one ring give 4 AP and stay apart; armour AP 5 plus passive 1 gives 6; switch, edit and delete from the actor sheet act on the item; character and NPC sheets. Browser suites effect (14) and roll-dialog (109) passed before the review fixes and were not rerun after them; the fixes themselves were checked in the world. Not checked: a player client.

Decisions: natural is ticked by default together with readied (weapons) or worn (armour), so a weapon or armour that becomes natural keeps working. The editor hides Source on passives, whose source is always the item. A passive copied onto an actor (macro, dragged link) loses its role and becomes an ordinary effect. Current HP and MP do not follow maximums changed by passives: OQ-42.

Known limit: an open item sheet shows a change bound to a skill deleted from the actor as Missing target only at its next render.

---
<!-- COMMENTS:END -->
