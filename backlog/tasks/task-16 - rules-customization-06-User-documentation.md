---
id: TASK-16
title: 'rules-customization 06: User documentation'
status: Done
assignee: []
created_date: '2026-12-25T01:32:35Z'
updated_date: '2026-12-25T01:35:19Z'
field_updated_at:
  status: '2026-12-25T01:35:19.600Z'
  content: '2026-12-25T01:35:19.600Z'
labels: []
milestone: m-1
dependencies:
  - TASK-12
  - TASK-13
  - TASK-14
  - TASK-15
documentation:
  - doc-13
ordinal: 16000
workflow_history:
  - at: '2026-12-25T01:32:37Z'
    status: To Do
  - at: '2026-12-25T01:35:19Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Describe the Rule Options in the in-game documentation.

### Where

- `docs/packs/documentation/system-documentation/Rolls.html` — source of the Rolls journal page (see
  `docs/packs/README.md`).
- Generated `src/packs/documentation/` YAML via `yarn build:docs` (commit the output).

### Work

- Add a short "Rule Options" section: where the GM finds the menu, the Rules Preset combo, each option with its SRD
  value and alternative, and that changes require a reload.
- Make the existing critical/fumble/difficulty text say it describes the OpenQuest SRD preset.

### Done

- `yarn build:docs` output committed; the page renders in a running world after `yarn build:packs`.
- `yarn test`, `yarn lint`, `yarn build` pass.
<!-- SECTION:DESCRIPTION:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:19Z

---

- 2026-10-20: Implemented in 70a2a1a, merged into `feature/rules-customization`; code-review fixes in a61bc6c. Unit tests, lint and `build:code` pass. Not yet verified in a running Foundry world.

- 2026-10-20 in-world QA (Foundry 14.368, `oq-dev` world, GM client): passed after a wording fix. The Rule Options section is in the built documentation compendium and matches the behaviour. The menu path said "Game Settings → Configure Settings → system's tab"; fixed in 8cde797 to "Game Settings → OQ System tab" (needs `yarn build:packs` with Foundry stopped to show in the world).

---
<!-- COMMENTS:END -->
