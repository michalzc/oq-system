---
id: OQ-60
title: 'conditions 03: Conditions field in the effect editor'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T01:33:54Z'
updated_date: '2026-12-29T18:26:18Z'
field_updated_at:
  status: '2026-12-29T18:26:18.628Z'
  assignee: '2026-12-29T18:00:39.287Z'
  labels: '2026-12-29T18:26:18.628Z'
  content: '2026-12-29T18:26:18.759Z'
labels:
  - chunk:Cnd1
milestone: m-5
dependencies:
  - OQ-59
  - OQ-27
documentation:
  - doc-17
ordinal: 60000
workflow_history:
  - at: '2026-12-25T01:33:56Z'
    status: To Do
  - at: '2026-12-29T18:00:39Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T18:26:18Z'
    author: '@claude'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A Referee edits a hand-made "Ghoul venom" effect, picks Paralysed in its new **Conditions** field,
and the effect now shows the Paralysed marker on its row, in the condition summary and on the token. Demoralise can
carry its own marker alongside its numbers. Markers never add numbers: an effect carrying Prone with a +3 AP change,
plus a standalone Prone marker on top, still gives +3 AP, not +6. A pre-v0.9 effect with a Stunned status shows it as
"other stored statuses", preserved on save and removable one by one. Third slice of chunk **Cnd1**; see
the spec (doc-17), sections "Markers and standalone markers" and "Representative content", and user stories
8–12, 45.

Markers are the core `statuses` set on an effect. The editor's Conditions field is a multi-select of palette
conditions; statuses not in the palette are handled like unmanaged changes. The effect-contributions module from the
actor-effects track reads only curated changes, and marker presence is never an input to any calculation. A custom
reminder stays an ordinary actor effect with no changes; this slice adds no new reminder type. Markers on spell and
ability templates come in ticket 05.

**Dependency notes:** 02 (Condition sources, removal notification and sheet condition summary),
actor-effects 02 (Protection: AP changes and contribution tooltips) (OQ-27),
which adds curated changes and the editor's change rows
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The system effect editor shows a Conditions multi-select of the palette conditions in table order, with icons and labels, and saves the selection as the effect's statuses.
- [x] #2 Statuses outside the palette are listed as "other stored statuses", preserved on save and removable one by one.
- [x] #3 Marker presence contributes nothing to any value; two effects supplying the same condition stack nothing by virtue of the marker.
- [x] #4 Effect-contributions module tests: an effect's statuses do not change its contributions; the same changes with and without markers give the same result.
- [x] #5 The Conditions documentation page explains markers versus sources and gives recipes for the Hinder, Truth Seeker, Demoralise and ghoul paralysis workflows and for standalone condition effects such as Fatigued with its penalties. The Actors page mentions the Conditions field.
- [x] #6 Manual: the spec's Cnd1 row "Actor with a hand-made Ghoul venom effect carrying Paralysed" passes with the venom effect built in the editor. The "Demoralise ... roll Close Combat 65" row (32, not 16) passes if actor-effects 07 (OQ-32) has merged; otherwise the +3 AP effect with Prone plus a standalone Prone gives 5 AP over 2 AP armour, not 8. A Stunned effect from a v0.8 world keeps its status after an editor save.
- [x] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-12-29T18:26:18Z

---

Manual QA 2026-12-29, Foundry 14.371, world oq-dev, GM client and a temporary player. Character and NPC, linked and unlinked, reloaded before acting. All fixtures removed.
- Ghoul venom built in the editor with Paralysed: row marker, chip, token and tracker icon. Adding and removing a standalone Paralysed from the HUD left the venom unchanged; the notification names it.
- Demoralise, Close Combat 65: 32 without a marker, with one, and with a standalone marker added. +3 AP with Prone plus a standalone Prone over 2 AP armour: 5 AP.
- Statuses stun and shock: kept after a save, removable one by one. Unsaved ticks and texts survive a removal; unsaved ticks survive adding, deleting and retargeting a change.
- The field is on actor effects, owner passives and item effects without a role. "This item" effects and spell templates do not have it and keep their stored statuses. Read-only for an observer.
- start-dev test on the final code: effect 14/14, item-passives 69/69, roll-dialog 109/109.
Not covered: a world saved by v0.8 (the Stunned effect was created in oq-dev) and locked compendium sheets.

---

author: @claude
created: 2026-12-29T18:26:18Z

---

Review 2026-12-29 (standards and spec, with OQ-61): no blocking findings. Fixed: one predicate (staysOnItem) for effects that never reach a creature, a simpler statusesToSave, the "Unconscious" label overflowing its cell, two sentences of the Conditions page, the editor recipe of the dev-world-qa skill.
Left: statuses stored on a "this item" effect are neither listed nor removable in the editor, as they mark no one. OQ-62 has to offer the field on templates (conditionsField hides it through staysOnItem).

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The effect editor has a Conditions field: palette checkboxes, and the other stored statuses with a remove button each (conditionsField and statusesToSave in utils/effect-editing.js). The Conditions page explains markers and sources and gives five recipes.
<!-- SECTION:FINAL_SUMMARY:END -->
