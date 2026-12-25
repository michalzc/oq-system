---
id: TASK-15
title: 'rules-customization 05: Rules settings menu and preset combo'
status: Done
assignee: []
created_date: '2026-12-25T01:32:33Z'
updated_date: '2026-12-25T01:35:19Z'
field_updated_at:
  status: '2026-12-25T01:35:19.425Z'
  content: '2026-12-25T01:35:19.425Z'
labels: []
milestone: m-1
dependencies:
  - TASK-11
documentation:
  - doc-13
ordinal: 15000
workflow_history:
  - at: '2026-12-25T01:32:35Z'
    status: To Do
  - at: '2026-12-25T01:35:19Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A GM-only menu in the system settings that edits the Rule Options, with a Rules Preset combo box.

### Where

- `src/module/init/register-settings.js` — `game.settings.registerMenu` (`restricted: true`).
- `src/module/application/` — new ApplicationV2 form (`HandlebarsApplicationMixin`), e.g. `rules-config.js`.
- `src/public/templates/` — form template, added to `init/preload-templates.js`.
- `src/styles/` — form styles if needed (light parchment theme like other dialogs).
- `src/lang/en.yaml` — menu name, hint, labels, preset names "OpenQuest SRD" and "Custom".

### Work

- Fields: Rules Preset combo (OpenQuest SRD, Custom), Skill cap (checkbox), Critical rule (select: doubles / 1/10 of
  skill), Fumble rule (select: doubles or 100 / 100 only), Mastery (checkbox), four difficulty numbers with the ranges
  from the spec.
- The combo is derived with `isSrdRules` from 01: shows "OpenQuest SRD" when all values match, "Custom" otherwise.
  Choosing "OpenQuest SRD" fills the form with SRD values; editing any field switches the combo to "Custom" (live,
  before saving). Choosing "Custom" changes nothing.
- Submitting saves the single rules setting; Foundry's `requiresReload` prompt follows.
- Invalid numbers are rejected by the setting's field validation; surface the error as a notification without closing
  the form.

### Tests

- Unit-test any pure form-to-rules conversion (e.g. parsing form data into the rules object) in
  `test/test-rules-config.js`.

### Done

- In a running world: a player does not see the menu; the GM sees it, choosing SRD resets the fields, changing a field
  shows "Custom", saving prompts a reload and the new values take effect afterwards; reopening shows "OpenQuest SRD"
  again if the saved values equal SRD.
- `yarn test`, `yarn lint`, `yarn build` pass.
<!-- SECTION:DESCRIPTION:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:19Z

---

- 2026-10-20: Implemented in 0a93a45, merged into `feature/rules-customization`; code-review fixes in a61bc6c. Unit tests, lint and `build:code` pass. Not yet verified in a running Foundry world.

- 2026-10-20 in-world QA (Foundry 14.368, `oq-dev` world, GM client): passed, with one deviation. Menu is on the OQ System tab of Game Settings; preset switches live, OpenQuest SRD resets the fields, Custom changes nothing; saving prompts a reload, declining and saving again prompts again; reopening shows OpenQuest SRD for SRD values. Deviation, accepted: the difficulty fields are Foundry range sliders that clamp and round typed values as they are entered (150 → 100, 2.5 → 3), so no rejection notification reaches the GM; the handler still rejects forced invalid values and keeps the form open (spec updated). Visibility follows Foundry's restricted menus: hidden from players, shown to users with Modify Settings (GM and, by default, Assistant GMs) — checked in Foundry's source, no player client in the test world. Fixed in 8cde797: "-100" was cut off in the number box; the notification had an "Error:" prefix.

---
<!-- COMMENTS:END -->
