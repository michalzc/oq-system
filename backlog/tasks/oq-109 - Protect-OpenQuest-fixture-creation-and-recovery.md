---
id: OQ-109
title: Protect OpenQuest fixture creation and recovery
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:39Z'
updated_date: '2026-12-27T18:42:21Z'
field_updated_at:
  status: '2026-12-27T18:38:16.420Z'
  assignee: '2026-12-27T18:35:07.252Z'
  labels: '2026-12-27T18:38:16.420Z'
  content: '2026-12-27T18:42:21.175Z'
labels: []
milestone: m-8
dependencies: []
modified_files:
  - tools/qa-fixtures-create.js
  - tools/qa-fixtures-remove.js
  - test/test-qa-fixtures.js
  - .claude/skills/dev-world-qa/SKILL.md
ordinal: 109000
workflow_history:
  - at: '2026-12-27T00:13:40Z'
    status: To Do
  - at: '2026-12-27T18:35:07Z'
    from: To Do
    status: In Progress
  - at: '2026-12-27T18:38:16Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

The removal script trusts a fixed storage key. Bind recovery to oq-dev and the oq system and check readiness, generation and GM before writes.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Wrong world, system, generation or role leaves records and documents unchanged for creation and removal.
- [x] #2 After a partial failure and reload only recorded fixtures are removed. Failed cleanup preserves retry information.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Bound fixture records to world, system and record version under localStorage key oq-qa-fixtures:oq-dev:oq. Both scripts require a ready Foundry 14 GM in oq-dev using the oq system before any write; removal validates the stored record before touching documents or storage. Removal deletes only recorded fixtures, updates the record after each successful deletion, continues past individual failures, and keeps remaining IDs for retry while reporting failures.

Review fixes: recheck the session before every write; persist pending scene and combat restoration flags until restoration succeeds; restore the previous combat only when the fixture combat displaced it; treat an empty storage record as present and invalid; extract the document cleanup helper and trim unused test mocks; add tests for mid-session role changes, restoration retry and empty records.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-27T18:38:16Z

---

Verified with mocha tool tests (19 new cases), full yarn test:dot (586 passing), yarn lint and yarn build:quiet. Browser scripts were exercised in Node with a Foundry-shaped mock; no live oq-dev session was started.

---

created: 2026-12-27T18:42:21Z

---

Addressed both code review axes. Verification: 25 tool tests (all passing), full yarn test:dot (592 passing), yarn lint and yarn build:quiet.

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixture creation and removal now check readiness, Foundry 14 generation, oq-dev world, oq system and GM role before writes. Recovery records are scoped to oq-dev and oq with schema validation, partial creation recovers only recorded fixtures, and failed cleanup preserves remaining IDs for retry. Added tests covering unsafe sessions, record binding, corrupt records, partial creation recovery and failed cleanup recovery; updated dev-world QA guidance.
<!-- SECTION:FINAL_SUMMARY:END -->
