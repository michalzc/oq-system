---
id: TASK-30
title: 'actor-effects 05: HP/MP maximum effects move current points'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:00Z'
updated_date: '2026-12-26T23:19:22Z'
field_updated_at:
  status: '2026-12-26T23:19:22.674Z'
  assignee: '2026-12-26T23:12:33.203Z'
  content: '2026-12-26T23:19:22.674Z'
  labels: '2026-12-26T23:19:22.674Z'
labels:
  - chunk:Fx4
milestone: m-3
dependencies:
  - TASK-29
  - TASK-25
documentation:
  - doc-15
ordinal: 30000
workflow_history:
  - at: '2026-12-25T01:33:02Z'
    status: To Do
  - at: '2026-12-26T23:12:33Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T23:19:22Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee adds a +4 HP maximum effect to a creature at HP 6/10 and it becomes 10/14; removing the
effect returns it to 6/10. Negative maximum effects lower current points the same way, floored at zero, with no hidden
debt. Disabling, re-enabling and editing an effect move current points only by the resulting change. Reloading never
repeats an adjustment. Temporary pools are never touched. Direct MP-maximum effects move current MP; POW effects leave
MP alone. This is chunk **Fx4**; see the spec (doc-15), section "Maximum/current transitions (Fx4)", and user
stories 32–42.

The resource-points module from the resources track gains an "adjust for maximum change" operation: ordinary current
becomes `clamp(current + delta, 0, new maximum)` and the pools are unchanged. It is reached through the Res actor-level
interface. The client that creates, edits, enables, disables or deletes an actor effect compares each resource's
effective normal maximum before and after the event. When it changed, that client makes one follow-up actor update.
Preparation, reload, re-render and other clients never adjust. Item-driven transitions are ticket 17.

**Dependency notes:** 04 (Characteristic changes), resources 07 (Spells can be paid with temporary
MP) (TASK-25) (closes Res2, and Res1 with it)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The editor offers HP normal maximum and MP normal maximum targets (signed add).
- [x] #2 HP maximum adds its direct contributions to the CON/SIZ formula (existing round-up kept); MP maximum adds its direct contributions to unmodified POW.
- [x] #3 Actor-effect create, change edit, enable, disable and delete trigger at most one transition per resource, using the actual change in effective normal maximum (a CON change that moves the maximum by 2 moves current by 2).
- [x] #4 Two changes leaving the effective maximum unchanged move no points. Native modifier, characteristic and advancement edits keep today's behaviour (no transition).
- [x] #5 Resource-points module tests: every Fx4 transition example as state-in/state-out, zero floors, both directions, pools untouched.
- [x] #6 The Actors documentation page explains how maximum effects move current points; the Fx3 interim note is removed.
- [x] #7 Manual: every Fx4 row of the spec's acceptance table passes (6/10 + temp 4 with +4 and removal; −4; −8; 2/14 under +4; Enhance CON +4; disable/enable/reload/edit to +6; attributes-dialog HP modifier edit), on a character and an NPC, linked and unlinked, with reloads. Enhance POW leaves MP current unchanged.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. resource-points: adjustForMaximumChange, tests first (every Fx4 row)
2. effect-contributions: hpMax and mpMax targets (add), normalMaximums adds direct changes and reports the breakdown
3. OQBaseActor records maximums before an effect operation; OQActiveEffect operation callbacks of the initiating client await one follow-up actor update
4. Sheet: wand and tooltip on changed HP/MP maximums
5. Actors page, in-world QA (character/NPC, linked/unlinked), review
<!-- SECTION:PLAN:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-26T23:19:22Z

---

Manual QA 2026-12-27, Foundry v14, world oq-dev, GM client; character and NPC, linked and unlinked. All fixtures removed.
- HP 6/10 + temp 4: +4 gives 10/14, removal 6/10; -4: 2/6, 6/10; -8: 0/2, 8/10; 2/14 under +4: 0/10. Temporary 4 throughout.
- CON +4 (CON 10, SIZ 10): 8/12, removal 6/10. POW +3: MP 8/10 unchanged. MP maximum +3: 11/13, removal 8/10.
- Sheet toggle off/on: 6/10, 10/14; reload: unchanged; edited to +6 in the editor: 12/16. Rename and offsetting changes: no actor update.
- HP modifier: no transition (through the attributes dialog on the linked character, by update on the others).
- One actor update per transition, by the client that made the change (checked with a second, player client on the linked character).
- After review: overlapping creates and deletes of one client add up (+4 and +2 in parallel: 12/16, back to 6/10).
Not covered: reloads only after the main sequence, not between every step.

---

author: @claude
created: 2026-12-26T23:19:22Z

---

Review 2026-12-27 (standards and spec). Fixed: overlapping operations of one client lost points; a maximum pushed below zero showed negative current points; the Magic page's list of template targets; code comments.
Left, by design or for a decision:
- An effect on a base actor changes the maximum of its unlinked tokens, but a token with its own stored HP or MP keeps its current points. Documented on the Actors page.
- Replace in the Apply effect dialog deletes, then creates: two transitions, each with its own floor. 2/14 under +4 replaced by another +4 ends at 4/14.
- A maximum change made by a macro or module effect on system.attributes.hp.max moves current points too.
- Expiry reaches the same code through core's effect update; not tested, it belongs to TASK-55.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Effects can add to the HP and MP maximums (hpMax, mpMax). OQBaseActor records its points before an operation on its effects, and OQActiveEffect's operation callbacks make the initiating client move them with the maximum in one awaited update (OQBaseActor#followMaximums; arithmetic in resource-points adjustForMaximumChange). The sheet marks changed maximums with a tooltip.
<!-- SECTION:FINAL_SUMMARY:END -->
