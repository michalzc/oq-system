---
id: TASK-30
title: 'actor-effects 05: HP/MP maximum effects move current points'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:00Z'
updated_date: '2026-12-26T23:12:33Z'
field_updated_at:
  content: '2026-12-26T23:12:33.203Z'
  status: '2026-12-26T23:12:33.203Z'
  assignee: '2026-12-26T23:12:33.203Z'
labels:
  - chunk:Fx4
  - ready-for-agent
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
- [ ] #1 The editor offers HP normal maximum and MP normal maximum targets (signed add).
- [ ] #2 HP maximum adds its direct contributions to the CON/SIZ formula (existing round-up kept); MP maximum adds its direct contributions to unmodified POW.
- [ ] #3 Actor-effect create, change edit, enable, disable and delete trigger at most one transition per resource, using the actual change in effective normal maximum (a CON change that moves the maximum by 2 moves current by 2).
- [ ] #4 Two changes leaving the effective maximum unchanged move no points. Native modifier, characteristic and advancement edits keep today's behaviour (no transition).
- [ ] #5 Resource-points module tests: every Fx4 transition example as state-in/state-out, zero floors, both directions, pools untouched.
- [ ] #6 The Actors documentation page explains how maximum effects move current points; the Fx3 interim note is removed.
- [ ] #7 Manual: every Fx4 row of the spec's acceptance table passes (6/10 + temp 4 with +4 and removal; −4; −8; 2/14 under +4; Enhance CON +4; disable/enable/reload/edit to +6; attributes-dialog HP modifier edit), on a character and an NPC, linked and unlinked, with reloads. Enhance POW leaves MP current unchanged.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. resource-points: adjustForMaximumChange, tests first (every Fx4 row)
2. effect-contributions: hpMax and mpMax targets (add), normalMaximums adds direct changes and reports the breakdown
3. OQBaseActor records maximums before an effect operation; OQActiveEffect operation callbacks of the initiating client await one follow-up actor update
4. Sheet: wand and tooltip on changed HP/MP maximums
5. Actors page, in-world QA (character/NPC, linked/unlinked), review
<!-- SECTION:PLAN:END -->
