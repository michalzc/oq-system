---
id: OQ-110
title: Verify one OpenQuest effect through start-dev test
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-27T00:13:40Z'
updated_date: '2026-12-27T23:31:52Z'
field_updated_at:
  status: '2026-12-27T23:31:52.534Z'
  assignee: '2026-12-27T23:18:46.325Z'
  content: '2026-12-27T23:31:52.535Z'
  labels: '2026-12-27T23:31:52.534Z'
labels: []
milestone: m-8
dependencies:
  - OQ-109
modified_files:
  - flake.nix
  - tools/foundry/apply-effect.mjs
  - test/test-qa-effect-suite.js
  - README.md
  - CLAUDE.md
  - .claude/skills/dev-world-qa/SKILL.md
ordinal: 110000
workflow_history:
  - at: '2026-12-27T00:13:42Z'
    status: To Do
  - at: '2026-12-27T23:18:46Z'
    from: To Do
    status: In Progress
  - at: '2026-12-27T23:31:52Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## What to build

Exercise the existing QA workflow as a repeatable suite in oq-dev.

Workspace .::doc-1 (December 2026 tooling review)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The suite creates disposable fixtures, applies an effect, checks the expected change and reports results through the shared runner.
- [x] #2 A forced failure still runs cleanup and confirms prior state or leaves recoverable IDs with a clear error.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added `tools/foundry/apply-effect.mjs` and configured `development.test` in `flake.nix` with the effect suite restricted to `oq-dev`. The suite creates a disposable armoured actor, loads Protection from the `oq-system-spells` compendium, applies magnitude 2 through the live Apply effect chat button and dialog, checks the AP change and the stored effect and receipt source, and removes the actor. The actor id is recorded in the shared QA fixture record before creation with `keepId`; cleanup rechecks the session and collection, verifies Foundry's deletion result and owns only its own record entry, and keeps the record for recovery with `tools/qa-fixtures-remove.js` or reports the manual actor id when no record exists. Added mock tests for the happy path, unsafe sessions, existing records, forced failure, refused/leaked deletion, session changes before and after creation, storage failure, collection replacement/unavailability, record ownership and retry after reload through the removal script; updated README, CLAUDE.md and the dev-world-qa skill.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-27T23:31:52Z

---

Review fixes: persisted the actor id before creation with `keepId`, checked Foundry's delete result and session/collection guards, preserved and verified record ownership before clearing its own entry, matched `ApplyEffectDialog` by class and message id, checked stored `toObject()` sources, loaded Protection from the shipped compendium, and added tests for creation-time session/storage failure, refused deletion with replaced collections, record ownership, and reload recovery through `tools/qa-fixtures-remove.js`. Rechecked against both Standards and Spec review findings.

---

created: 2026-12-27T23:31:52Z

---

2026-12-27, Foundry 14.371, oq-dev, Gamemaster in headless Chromium via `nix run .#start-dev -- --headless --watch`. `nix run .#start-dev -- test --json`: effect suite passed 5/5 checks; AP 2 -> 4, stored effect magnitude/card and receipt matched, cleanup empty, notes recorded the fixture ids. Forced failure injected after opening the dialog: suite failed with section "apply effect" and the open ApplyEffectDialog context, cleanup was empty (dialog closed and actor removed), exit 1; restored run passed again with a new actor id. Not exercised live: cleanup refusal, replaced collections/records and `tools/qa-fixtures-remove.js` retry after reload (covered by the mocked suite tests).

---
<!-- COMMENTS:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
`start-dev test` now runs an oq-dev-only effect suite that creates a disposable armoured actor, loads Protection from the shipped spell compendium and applies it through the live Apply effect card and dialog, verifies AP and stored effect/receipt source, and removes the fixture. The actor id is recorded in the shared QA fixture record before creation; cleanup validates session, deletion result and record ownership, leaves other records alone, and leaves manual recovery instructions or the record for `tools/qa-fixtures-remove.js` when cleanup fails. Added 11 mock tests and updated README, CLAUDE.md and the dev-world-qa skill. Verified live on Foundry 14.371 (normal and forced failure), yarn test:quiet (622 passing), yarn lint and yarn build:quiet.
<!-- SECTION:FINAL_SUMMARY:END -->
