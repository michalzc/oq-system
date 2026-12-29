---
id: OQ-118
title: 'actor-effects 19: Split the effect-contributions tests by module'
status: Done
assignee:
  - '@claude'
created_date: '2026-12-29T01:40:01Z'
updated_date: '2026-12-29T02:02:14Z'
field_updated_at:
  status: '2026-12-29T02:02:14.031Z'
  assignee: '2026-12-29T01:49:39.938Z'
  labels: '2026-12-29T02:02:14.031Z'
  content: '2026-12-29T02:02:14.031Z'
labels: []
milestone: m-3
dependencies:
  - OQ-116
documentation:
  - doc-15
type: chore
ordinal: 118000
workflow_history:
  - at: '2026-12-29T01:40:03Z'
    status: To Do
  - at: '2026-12-29T01:49:39Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T02:02:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**Why:** `test/test-effect-contributions.js` is over 1,700 lines and named after a module OQ-116 removed. It covers the vocabulary, editing and calculation modules together, so an agent cannot read it in one tool call or find the tests of a module by name. OQ-116 left it because its criteria allowed only import changes in existing tests (retro of OQ-116 and OQ-36).

**What to build:** one test file per module (`effect-vocabulary.js`, `effect-editing.js`, `effect-calculations.js`; `formatContribution` tests join `test-effect-value-kinds.js`), with fixtures several files need in `test/helpers/`. Tests move unchanged. Calculations may need more than one file.

**Sequencing:** OQ-40, OQ-88 and OQ-89 add tests to this file, so they depend on this ticket.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each effect module in src/module/utils/ has its tests in a file named after it, and test/test-effect-contributions.js is gone.
- [x] #2 No test is lost or changed: the same test titles run and pass, apart from the outer describe names.
- [x] #3 Fixtures shared by several of the files are defined once, in test/helpers/.
- [x] #4 docs/agents/effects.md names the new test files, and nothing outside backlog/ names the removed one.
- [x] #5 `yarn test` and `yarn lint` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-29T02:02:14Z

---

Implemented in 4d26354. The spec review compared old and new independently: 139 tests before and after, with the same titles and bodies. Calculations have two files (`test-effect-calculations.js`, `test-effect-calculations-skill-tests.js`); shared fixtures are in `test/helpers/effects.js`.

Left as is, because criterion 2 lets only outer describe names change: some inner describe names in `test-effect-vocabulary.js` fit their old place better, for example `#normalMaximums()`, which tests `effectTargets`.

---
<!-- COMMENTS:END -->
