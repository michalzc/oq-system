---
id: OQ-41
title: 'actor-effects 16: Creature ability passives'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:20Z'
updated_date: '2026-12-29T14:07:30Z'
field_updated_at:
  content: '2026-12-25T01:35:23.900Z'
  status: '2026-12-29T14:07:30.584Z'
  assignee: '2026-12-29T14:07:30.584Z'
labels:
  - chunk:Itm2
  - ready-for-agent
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
- [ ] #1 Special-ability sheets gain the Effects section with the "owner while active" role. Special abilities have no eligible states; only the switch gates them.
- [ ] #2 Ability passives appear in the actor's passives group with their source.
- [ ] #3 A named-skill selector on a passive binds by skill identity within the owning actor. After a copy to another actor it shows a missing target with no contribution until rebound. Group, all and characteristic selectors work anywhere.
- [ ] #4 Effect-contributions module tests: ability passive eligibility by switch only; missing named target after copy.
- [ ] #5 The Items documentation page covers creature ability passives.
- [ ] #6 Manual: the spec's Itm2 row "Creature ability passive +2 AP: switch off; on" passes, plus a named-skill passive copied to another actor and rebound.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
