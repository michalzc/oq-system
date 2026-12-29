---
id: OQ-118
title: 'actor-effects 19: Split the effect-contributions tests by module'
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-29T01:40:01Z'
updated_date: '2026-12-29T01:49:39Z'
field_updated_at:
  status: '2026-12-29T01:49:39.938Z'
  assignee: '2026-12-29T01:49:39.938Z'
labels:
  - needs-triage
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**Why:** `test/test-effect-contributions.js` is over 1,700 lines and named after a module OQ-116 removed. It covers the vocabulary, editing and calculation modules together, so an agent cannot read it in one tool call or find the tests of a module by name. OQ-116 left it because its criteria allowed only import changes in existing tests (retro of OQ-116 and OQ-36).

**What to build:** one test file per module (`effect-vocabulary.js`, `effect-editing.js`, `effect-calculations.js`; `formatContribution` tests join `test-effect-value-kinds.js`), with fixtures several files need in `test/helpers/`. Tests move unchanged. Calculations may need more than one file.

**Sequencing:** OQ-40, OQ-88 and OQ-89 add tests to this file, so they depend on this ticket.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each effect module in src/module/utils/ has its tests in a file named after it, and test/test-effect-contributions.js is gone.
- [ ] #2 No test is lost or changed: the same test titles run and pass, apart from the outer describe names.
- [ ] #3 Fixtures shared by several of the files are defined once, in test/helpers/.
- [ ] #4 docs/agents/effects.md names the new test files, and nothing outside backlog/ names the removed one.
- [ ] #5 `yarn test` and `yarn lint` pass.
<!-- AC:END -->
