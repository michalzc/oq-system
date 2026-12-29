---
id: OQ-61
title: >-
  conditions 04: Icon visibility for marked effects and reminders; tracker
  tooltips
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:56Z'
updated_date: '2026-12-29T18:00:41Z'
field_updated_at:
  content: '2026-12-25T01:35:27.139Z'
  status: '2026-12-29T18:00:41.991Z'
  assignee: '2026-12-29T18:00:41.991Z'
labels:
  - chunk:Cnd1
  - ready-for-agent
milestone: m-5
dependencies:
  - OQ-59
  - OQ-27
documentation:
  - doc-17
ordinal: 61000
workflow_history:
  - at: '2026-12-25T01:33:58Z'
    status: To Do
  - at: '2026-12-29T18:00:41Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee adds a no-change reminder "May not cast offensive spells" with no duration. After a reload
it shows on the token and in the combat tracker, and hovering over its tracker icon shows its name, source and rules
text. A Protection +3 AP effect without a duration or marker stays off the token; setting its icon visibility to
"always" makes it appear. Every tracker effect icon has its own tooltip instead of the shared names-only one. Fourth
and last slice of chunk **Cnd1**; see the spec (doc-17), sections "Icon visibility" and "Display surfaces" (token
and combat tracker), and user stories 19–23.

Core draws an icon when an effect's show-icon setting is "always", or "conditional" and the effect is temporary. The
system widens "conditional": an effect also shows when it carries any status or is a **reminder** (no curated changes).
The decision is a pure predicate in the condition-sources module; the effect document applies it during its own
preparation, so core's token and tracker drawing honour it without overriding temporariness or expiry. Before writing
code, check in the v14 sources that a prepared show-icon value is read by token and tracker drawing (read the v14 notes
doc first). This ticket can be worked in parallel with 03.

**Dependency notes:** 02 (Condition sources, removal notification and sheet condition summary),
actor-effects 02 (Protection: AP changes and contribution tooltips) (OQ-27),
which defines curated changes (the reminder test)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Effects with any status, and reminders, show on the token and tracker under the default setting even without a duration. Numeric effects without a duration or marker stay off.
- [ ] #2 The effect editor exposes the show-icon setting with the labels: always; when temporary, marked or a reminder (the default); never.
- [ ] #3 Disabled and suppressed effects show no icon regardless of the setting.
- [ ] #4 OpenQuest's combat tracker gives each effect icon its own tooltip with name, source name, markers and rules text, using the module's summary data. Dead still shows as defeated, not as an icon. Existing refresh hooks keep the tracker current.
- [ ] #5 Condition-sources module tests: icon visibility for each show-icon setting against temporary, marked, reminder and plain numeric effects, and for inactive effects.
- [ ] #6 The Actors documentation page explains icon visibility; the Combat page explains the tracker tooltips and Dead as defeated.
- [ ] #7 Manual: the spec's Cnd1 rows "Any actor: add a no-change reminder without duration; reload; view tracker" and "Actor with Protection +3 AP, no duration" pass, on linked and unlinked tokens.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
