---
id: OQ-61
title: >-
  conditions 04: Icon visibility for marked effects and reminders; tracker
  tooltips
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:56Z'
updated_date: '2026-12-29T18:26:19Z'
field_updated_at:
  status: '2026-12-29T18:26:18.889Z'
  assignee: '2026-12-29T18:00:41.991Z'
  labels: '2026-12-29T18:26:18.889Z'
  content: '2026-12-29T18:26:19.018Z'
labels:
  - chunk:Cnd1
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
  - at: '2026-12-29T18:26:18Z'
    author: '@claude'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8]}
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
- [x] #1 Effects with any status, and reminders, show on the token and tracker under the default setting even without a duration. Numeric effects without a duration or marker stay off.
- [x] #2 The effect editor exposes the show-icon setting with the labels: always; when temporary, marked or a reminder (the default); never.
- [x] #3 Disabled and suppressed effects show no icon regardless of the setting.
- [x] #4 OpenQuest's combat tracker gives each effect icon its own tooltip with name, source name, markers and rules text, using the module's summary data. Dead still shows as defeated, not as an icon. Existing refresh hooks keep the tracker current.
- [x] #5 Condition-sources module tests: icon visibility for each show-icon setting against temporary, marked, reminder and plain numeric effects, and for inactive effects.
- [x] #6 The Actors documentation page explains icon visibility; the Combat page explains the tracker tooltips and Dead as defeated.
- [x] #7 Manual: the spec's Cnd1 rows "Any actor: add a no-change reminder without duration; reload; view tracker" and "Actor with Protection +3 AP, no duration" pass, on linked and unlinked tokens.
- [x] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-29T18:26:18Z

---

Manual QA 2026-12-29, Foundry 14.371, world oq-dev, GM client and a temporary player. Character and NPC, linked and unlinked, reloaded before acting. All fixtures removed.
- After a reload a no-change reminder without duration shows on the token and in the tracker; Protection +3 AP does not. Always shows it, Never hides the reminder.
- After an unrelated edit the server still stores show icon 1 (the default), while the prepared value is 2.
- No icon for a disabled effect or the passive of a stored armour, even at Always; it returns when undone.
- Tracker: a tooltip per icon with name, source, markers and rules text; HTML in names is escaped. Dead shows as defeated without an icon. Adding, editing and deleting effects updates it in both phases. A player without permission on the combatant sees the public rules text, not the secret block.
- After the fix below: 12 of 12 icons reachable for GM and player in both phases.
- start-dev test on the final code: effect 14/14, item-passives 69/69, roll-dialog 109/109.
Not covered: the icon of an expired effect.

---

author: @claude
created: 2026-12-29T18:26:19Z

---

Review 2026-12-29 (standards and spec, with OQ-60): no blocking findings. Fixed: tracker icons past the first row were clipped, so their tooltips could not be reached (6 of 10 for the GM); a renamed standalone marker now names its condition in the tooltip; the show icon hint and the agent docs.
Left: an effect with only core or macro changes counts as a reminder, by the spec's "no curated changes", so it shows its icon by default. A tooltip with about 2600 characters of rules text and six conditions runs off a small screen.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
utils/condition-sources.js decides which effects show an icon; OQActiveEffect sets the prepared showIcon from the stored one, which token and tracker read. The editor offers the setting, and each tracker icon has its own tooltip.
<!-- SECTION:FINAL_SUMMARY:END -->
