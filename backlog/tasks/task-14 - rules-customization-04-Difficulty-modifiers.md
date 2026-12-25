---
id: TASK-14
title: 'rules-customization 04: Difficulty modifiers'
status: Done
assignee: []
created_date: '2026-12-25T01:32:32Z'
updated_date: '2026-12-25T01:35:19Z'
field_updated_at:
  status: '2026-12-25T01:35:19.258Z'
  content: '2026-12-25T01:35:19.258Z'
labels: []
milestone: m-1
dependencies:
  - TASK-11
documentation:
  - doc-13
ordinal: 14000
workflow_history:
  - at: '2026-12-25T01:32:33Z'
    status: To Do
  - at: '2026-12-25T01:35:19Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Difficulty levels take their modifiers from `CONFIG.OQ.Rules.difficulty`; Normal stays 0.

### Where

- `src/module/consts/rolls-config.js:3-9` — fixed `difficultyLevels`.
- `src/module/application/test-roll-dialog.js:28,39` — `difficultyContext` and `toDifficulty`.
- Any other reader of `RollConfig.difficultyLevels` (grep before changing).

### Work

- Replace the fixed values with a lookup built from `CONFIG.OQ.Rules.difficulty` plus `normal: 0`, keeping the level
  order Easy, Simple, Normal, Difficult, Hard in the dialog.
- The dialog labels already show the value, e.g. "Simple (25%)"; check positive values render with their sign as
  today.

### Tests

- `test/test-roll.js` (or a new test of the lookup): with difficulty +50/+25/−25/−50, `toDifficulty('simple')` gives
  25 and `normal` gives 0.

### Done

- With the requester's values, the test roll, weapon and spell cast dialogs offer ±25/±50 and apply them.
- `yarn test`, `yarn lint`, `yarn build` pass.
<!-- SECTION:DESCRIPTION:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:19Z

---

- 2026-10-20: Implemented in 4f69e98, merged into `feature/rules-customization`; code-review fixes in a61bc6c. Unit tests, lint and `build:code` pass. Not yet verified in a running Foundry world.

- 2026-10-20 in-world QA (Foundry 14.368, `oq-dev` world, GM client): passed. Test-roll and spell-cast dialogs offer the configured modifiers (±25/±50 with the requester set) and apply them. The chat card showed the value unsigned ("Easy (50%)"); fixed in 8cde797, chat cards now use the dialog label ("Easy (+50%)").

---
<!-- COMMENTS:END -->
