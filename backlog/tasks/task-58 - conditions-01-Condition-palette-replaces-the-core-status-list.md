---
id: TASK-58
title: 'conditions 01: Condition palette replaces the core status list'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:51Z'
updated_date: '2026-12-26T22:21:02Z'
field_updated_at:
  status: '2026-12-26T00:34:01.063Z'
  assignee: '2026-12-26T00:24:56.550Z'
  labels: '2026-12-26T00:34:01.063Z'
  content: '2026-12-26T22:21:02.339Z'
labels:
  - chunk:Cnd1
milestone: m-5
dependencies: []
documentation:
  - doc-17
ordinal: 58000
workflow_history:
  - at: '2026-12-25T01:33:52Z'
    status: To Do
  - at: '2026-12-26T00:24:56Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T00:34:01Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee opens any token's HUD and finds the seventeen OpenQuest conditions (Dead, Unconscious,
Asleep, Prone, Surprised, Fatigued, Heavily fatigued, Blinded, Deafened, Paralysed, Held, Entangled, Stuck, Burning,
Poisoned, Diseased, Invisible) with themed icons, each with its rules summary as a tooltip. Stunned, Shocked and the
other core entries are gone. Clicking Prone adds a **standalone marker**: a marker-only effect named after the
condition, with its icon, its single status and the rules summary as rules text, changing no numbers. Clicking again
removes exactly that effect and no other. Marking a token Blinded or Invisible leaves its vision, detection and
visibility alone; marking Dead from the tracker still makes the combatant defeated and skipped. First slice of chunk
**Cnd1**; see the spec (doc-17), sections "Condition palette", "Markers and standalone markers" (standalone
markers only), "Special statuses" and "Display surfaces" (token HUD), and user stories 1–7 (6 and 7 partly), 14–18,
28–30, 44.

The palette is configuration data exported from a module free of Foundry calls at import time. It replaces the core
status list during `init`, before world documents are prepared. Each entry has an id, a localized label, a localized
**rules summary** (scope per the spec's table, with SRD section references), a themed icon and a **fixed standalone
effect id**, so core's toggle creates and removes only that effect. Ids reuse the core ids where the condition is the
same (`dead`, `unconscious`, `sleep`, `prone`, `blind`, `deaf`, `paralysis`, `burning`, `poison`, `disease`,
`invisible`); new ids are `surprised`, `fatigued`, `heavilyFatigued`, `held`, `entangled`, `stuck`. Core `restrain` is
not mapped. The Blind and Invisible special-status mappings point at no palette condition; Dead stays the defeated
status; burrow, hover and fly keep core's mapping and are not shown on the HUD. Before writing code, check in the v14
sources (read `docs/foundry-v14-notes.md` first) that a fixed effect id is honoured by the status toggle, the HUD and
`fromStatusEffect` on world and synthetic actors; that removing the Blind and Invisible mappings is tolerated by token
vision and detection code; and how the tracker's defeated toggle calls the status toggle.

This ticket has no blockers: standalone markers are core effects with core fields, so it needs nothing from the
actor-effects track. It does touch the `init` effect configuration that
actor-effects 01 (TASK-26) also touches; whichever lands
second rebases.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The token HUD lists exactly the seventeen palette conditions in the spec's table order, each with a distinct Game-Icons.net glyph in the themed two-colour style, kept in a conditions subfolder of the themed icon set (no legacy black copies), and its label and rules summary as the tooltip.
- [x] #2 Adding a palette condition from the HUD creates its standalone marker with the fixed id; removing it deletes only that effect, even when another effect carries the same status. An actor has at most one standalone marker per condition.
- [x] #3 Blinded and Invisible, on new and on stored pre-v0.9 effects, change no token vision, detection or visibility. Explicitly saved token settings are untouched.
- [x] #4 Dead set from the HUD or the tracker marks the combatant defeated, the tracker shows the skull, and skip-defeated keeps working. Nothing sets or clears Dead from HP or any other value.
- [x] #5 No palette condition changes a characteristic, movement, test, damage or HP, blocks an action, changes token settings or removes itself.
- [x] #6 Stored v0.8 effects with core statuses are kept as they are; none are converted or deleted.
- [x] #7 A player who owns a character can add and remove standalone markers on their own token.
- [x] #8 Palette data test (new test file): every entry has a unique id and a unique fixed standalone id, points to an existing themed icon, and has its label and rules summary keys in the English localization source.
- [x] #9 A new Conditions documentation page lists every palette condition with its rules summary and SRD references, and states the vision and Dead boundaries (edit the HTML source and regenerate the journal sources).
- [x] #10 New strings live under `OQ.*`.
- [x] #11 Manual: the spec's Cnd1 rows "Any token: open the token HUD", "Token with explicit vision settings", "Combat with skip-defeated on", "Any actor: add Fatigued, Heavily fatigued, Burning, Poisoned, Diseased", "Two unlinked tokens of one actor" and "Owned character, player user" pass, plus the Prone row without the sheet chip (token icon, skill test at 60, still there after reload). The v0.8-world row's "Blind no longer changes vision" part passes.
- [x] #12 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Pure palette module consts/conditions-config.js with a data test (tdd)
2. Themed Game-Icons.net glyphs in themed/conditions
3. init registration: replace CONFIG.statusEffects, drop the BLIND and INVISIBLE mappings; localized rules text on markers
4. Token HUD subclass: palette tooltip; themed icon styling
5. Conditions documentation page, notes, glossary
6. In-world QA of the manual rows, then lint/test/build
<!-- SECTION:PLAN:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-26T00:34:01Z

---

Manual QA 2026-12-26, Foundry 14.371, world oq-dev, GM client plus a temporary player client. All fixtures removed.
- HUD: 17 conditions in table order, themed icons, label and rules summary as tooltip; no core entries.
- Prone from the HUD: effect oqConditionProne, no changes, icon on token and tracker, skill test against 60, kept after reload. With an extra Prone effect (random id) present, removing the marker left that effect alone.
- Every condition toggled on and off on a character: stored system data, attributes, characteristics and roll values unchanged.
- Vision (scene with token vision on): Blinded on the viewer and Invisible on the target changed no vision source, visibility, filter or sight setting, also for effects with random ids. Control: with core's INVISIBLE mapping put back, the target disappeared.
- Dead from tracker and HUD: defeated; with Skip Defeated on, the dead combatant's turn was skipped. An actor at 0 HP was not marked Dead. A Dead effect with a random id keeps the combatant defeated until deleted (the notification naming it is TASK-59).
- Two unlinked tokens: marker only on one, base actor unchanged, kept after reload. A marker inherited from the base actor can be removed and re-added on one token.
- Player owner: added and removed Prone on own token, no other actor changed.
The v0.8 rows used effects created with core status ids and random ids, not a world saved by v0.8.

---

author: @claude
created: 2026-12-26T00:36:10Z

---

Review 2026-12-26 (standards and spec): no blocking findings. Fixed: citations for Unconscious and Entangled, Vigour in the fatigue summaries, Entangled worded so the way out depends on the source (the slime's differs from the web's), long comment lines. A test now keeps the Conditions page and the rules summaries equal.

---

author: @claude
created: 2026-12-26T22:21:02Z

---

Follow-up 2026-12-26, after #206 was merged: the first standards review had not been given CODING_STANDARDS.md. Rerun with it. Fixed: rules texts of Unconscious, Fatigued, Heavily fatigued, Blinded, Deafened, Paralysed, Entangled, Stuck and Diseased (SRD wording kept apart from the Referee's rulings); the Dead section of the Conditions page; coverage rows for Block Sense, Glue, Invisibility, Sun Disc, Restore Energy and Sap Energy; the coverage test no longer skips marker names it cannot parse. Checked in oq-dev: unmarking Dead from the HUD leaves a combatant marked in the tracker defeated, the tracker button clears both.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The condition palette (consts/conditions-config.js) replaces the core status list during init, with themed icons, rules summaries and fixed standalone marker ids. The Blind and Invisible special-status mappings are removed. HUD tooltips show the rules summary. New Conditions documentation page; coverage rows now name palette markers, checked by test-pack-content.js. Tests, lint and build pass.
<!-- SECTION:FINAL_SUMMARY:END -->
