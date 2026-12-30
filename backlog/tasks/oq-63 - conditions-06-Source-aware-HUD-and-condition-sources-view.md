---
id: OQ-63
title: 'conditions 06: Source-aware HUD and condition sources view'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:59Z'
updated_date: '2026-12-30T19:18:52Z'
field_updated_at:
  content: '2026-12-30T19:18:52.184Z'
  status: '2026-12-30T19:18:52.184Z'
  assignee: '2026-12-30T19:18:52.184Z'
labels:
  - chunk:Cnd2
  - ready-for-agent
milestone: m-5
dependencies:
  - OQ-60
  - OQ-61
documentation:
  - doc-17
ordinal: 63000
workflow_history:
  - at: '2026-12-25T01:34:01Z'
    status: To Do
  - at: '2026-12-30T19:18:52Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** An actor has two hand-made Paralysed effects. On the token HUD, Paralysed looks source-backed, with
a badge of 2. Clicking it deletes nothing and opens the **condition sources** view: both sources, each with icon, name,
source name, kind and expandable rules text. The Referee ends one and the badge drops to 1 while the icon stays; ending
the other clears it. Inactive records carrying the condition are listed below with their reason. The same view opens
from the sheet's condition chips and from unmarking defeated while other effects still supply Dead. A player without
ownership sees it read-only. First slice of chunk **Cnd2**; see the spec (doc-17), section "Source-aware controls
(Cnd2)" (except passive switch-off), and user stories 31–35, 37–42 (passive parts excluded), 43.

The system's token HUD subclass computes each palette entry's state from the condition-sources module (off, standalone
only, or source-backed with the active source count) instead of core's single-status check, so multi-status effects
count and inactive effects don't. The module's toggle plan gains "open the sources view". Clicks: off adds the
standalone marker; standalone only removes it; source-backed opens the view. Right-click keeps core's overlay toggle for
the standalone marker only, and on a source-backed entry also opens the view. The view is an ApplicationV2 dialog in the
light parchment theme for one actor and one condition, a thin caller of the module, re-rendering on effect and item
changes. Ending an actor or applied effect goes through the same path as the Effects list (after confirmation), so
receipts and transitions follow. Before writing code, check in the v14 sources when the token HUD re-renders on effect
and item changes (read the v14 notes doc first).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 HUD entries show three distinct states: off, standalone only (core's active look), source-backed (distinct style and a count badge). Disabled, suppressed and expired effects do not count.
- [ ] #2 Clicks follow the plan above; nothing is deleted by clicking a source-backed entry.
- [ ] #3 The sources view lists active sources (icon, name, source name, kind, expandable rules text) and inactive records with their reason. Per-row actions: open (the effect sheet), end (delete after confirmation through the Effects list path), remove (the standalone marker). It offers adding the standalone marker when absent.
- [ ] #4 The sheet's condition chips open the view. Unmarking defeated from the tracker removes the standalone Dead marker and, when other sources still supply Dead, opens the view instead of only notifying.
- [ ] #5 Actions follow the actor's permissions; others see the view read-only with the rules text.
- [ ] #6 Ending a source on an unlinked token changes only that token's synthetic actor.
- [ ] #7 Condition-sources module tests: HUD state (off, standalone only, source-backed with count, inactive sources not counted); toggle plans for off, standalone only, source-backed, and defeated removal with remaining sources.
- [ ] #8 The Combat documentation page explains the sources view and the defeated toggle; the Conditions page explains HUD states and badges.
- [ ] #9 Manual: the spec's Cnd2 rows "Two hand-made Paralysed sources", "Disabled effect carrying Prone", "Paralysed from a source only", "Dead from a hand-made effect plus standalone Dead", "Player observer on another's sheet" and "Two unlinked tokens; Paralysed source on one" pass, with reloads.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. condition-sources module, test first: HUD state, HUD click plan (create, remove, openSources), one condition for the sources view
2. OQTokenHUD subclass: states, count badge, tooltips, clicks
3. ConditionSourcesView dialog; entry points: HUD, sheet chips and row markers, toggleStatusEffect when other sources remain (replaces the notification)
4. Docs pages, agent docs, browser suite condition-sources
5. In-world QA of the Cnd2 rows, full checks, review
<!-- SECTION:PLAN:END -->
