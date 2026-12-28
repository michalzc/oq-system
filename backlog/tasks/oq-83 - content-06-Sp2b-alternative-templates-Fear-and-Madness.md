---
id: OQ-83
title: 'content 06: Sp2b: alternative templates, Fear and Madness'
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-25T01:34:35Z'
updated_date: '2026-12-28T21:39:34Z'
field_updated_at:
  status: '2026-12-28T21:39:34.174Z'
  assignee: '2026-12-28T20:24:38.187Z'
  content: '2026-12-28T21:39:34.174Z'
  labels: '2026-12-28T21:39:34.174Z'
labels:
  - chunk:Sp2
milestone: m-7
dependencies:
  - OQ-80
  - OQ-32
documentation:
  - doc-19
ordinal: 83000
workflow_history:
  - at: '2026-12-25T01:34:37Z'
    status: To Do
  - at: '2026-12-28T20:24:38Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T21:39:34Z'
    author: '@opencode'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster succeeds at Fear, and the Apply dialog lists each lasting branch from the Fear Effects table
with checkboxes, none ticked and Confirm disabled. The Referee ticks Shaken for a target that succeeded its Persistence
test, and that target gets −20 to all skill tests. Fear's fumble HP loss and Madness's permanent INT loss stay as manual
instructions, so nothing irreversible happens from a click. Second and last slice of chunk **Sp2**; see
the spec (doc-19), sections "Template capability extensions" (alternative templates) and "Spell batches", and user
stories 13–19, 22, 35–38.

When a snapshot holds more than one template, the review dialog lists them; Confirm needs at least one. Each chosen
template creates its own applied effect, and the deterministic effect id includes the template id. One-template snapshots
are unchanged. Before writing code, check how the application track handles several templates on one snapshot. The
non-Shaken branches are reminders.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A snapshot with several templates shows them as checkboxes, none preselected; Confirm needs at least one.
- [x] #2 Each chosen template creates its own applied effect with its own deterministic id, so repeat clicks and double submits stay safe per branch.
- [x] #3 One-template snapshots behave exactly as before.
- [x] #4 The pack's Fear and Madness carry one template per lasting branch, keeping their item ids. Shaken has all skills −20. Other branches are reminders. Rules text states the one-off consequences as manual steps.
- [x] #5 Applied-effects module tests: several templates in a snapshot, none selected refused, per-template ids.
- [x] #6 Worked example: Fear's Shaken branch gives −20 on a skill test.
- [x] #7 Fear and Madness flip to Assisted on the coverage page.
- [x] #8 The Magic documentation page explains alternatives.
- [x] #9 Manual: the spec's Sp2 "Fear card" row passes on fresh pack copies, plus Madness and a one-template spell, with a reload.
- [x] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @opencode
created: 2026-12-28T21:39:34Z

---

## Implementation (integration branch `feature/OQ-82-83-sp2`)

Implemented in `7891643`, with review fixes in `3348e73` and double-submit fix in `40a2585`.

- Added alternative-template selection in `applied-effects.js` (`templateChoices`, `selectedTemplates`): multi-template snapshots expose choices, no preselection, empty/unknown selection refused; deterministic applied effect ID now uses the template key (including template ID) instead of array index; one-template snapshots unchanged.
- Apply review dialog lists one checkbox per template when alternatives exist, none preselected, Confirm disabled until at least one is ticked, and writes/plans/revalidates/receipts only chosen entries; existing duplicate/conflict review and End marks scope to chosen templates. Dialog decisions are keyed by recipient key; stale repeat/replace/end decisions are cleared on `needsReview`. Confirmation writes run through a recovery transaction (`apply-transaction.js`, pending actor flag) with guards before every write, rollback/restore and recovery after failure/reload/session change; `#onConfirm` is single-flight from handler entry.
- Fear and Madness pack items keep their IDs and carry four lasting-branch templates each: numeric `Shaken` (all skills −20) plus reminder branches (`Fleeing`/`Random actions`, `Coma`/`Catatonia`, `Critical immunity`) with SRD rules and manual one-off instructions (Fear fumble HP loss; Madness permanent INT loss) never applied automatically.
- Coverage rows flipped to Assisted; Magic docs explain alternatives and manual consequences; glossary updated; generated documentation pack regenerated. Tests cover selection/refusal/ids/planning, multi-template and one-template paths, apply-transaction failure/recovery/session-change cases, dialog double-submit, and pack-content Fear/Madness branches, worked examples and template IDs.
- Final validation on integration HEAD: 763 passing tests, lint, build, verify:build, check:docs, check:docs:links and check:packs all pass.

## Manual QA — 2026-12-28, Foundry 14.371, world `oq-dev`, GM client (headless Chromium), HEAD `40a2585`

- Fear card: four checkboxes (`Fear: Shaken`, `Fear: Fleeing`, `Fear: Coma`, `Fear: Critical immunity`) none checked; Confirm disabled initially and while only recipient selected; ticking Shaken created only `Fear: Shaken` with verified deterministic ID; all skills −20 (Close Combat 65 → 45, Unarmed 30 → 10, Persistence 40 → 20, Dodge 40 → 20, Influence 40 → 20); persisted after reload. Coma branch reminder only, HP 12 → 12 and INT 13 → 13 unchanged, rules state manual half-original-HP instruction.
- Madness: four branches none checked; Shaken only gave −20 all skills; Random actions reminder only no values changed; Catatonia reminder only INT 13/HP 12 unchanged and rules state manual permanent 1D4 INT loss; persisted after reload.
- One-template Protection regression: no checkboxes/alternatives hint; AP 0 → 2 at magnitude 2; duplicate review listed existing Protection with keep/replace/alongside; Replace gave AP 2 → 3, removed old effect, set old receipt `endedTime: 0`, verified deterministic ID and persistence after reload.
- Reopen same Fear card showed earlier application, `newApplication` unchecked; apply kept earlier application unchanged (no effect written). Applying a different Fear branch did not flag the existing unticked branch as duplicate (showed End checkbox).
- Fresh unlinked token applying Fear Shaken + Fleeing in one confirmation created both deterministic effects, raw ActorDelta stored both, both persisted across reload with skills −20.
- Dialog state: toggling branches preserved recipient and per-recipient End decisions; switching recipients preserved independent decisions keyed by recipient. Revalidation after external edit warned `NeedsReview`, kept recipient/branch selection, cleared stale duplicate/end decision, disabled Submit and left world unchanged.
- Synchronous double-submit: initial QA found `submit.click(); submit.click();` raced before the writing guard and produced duplicate-ID errors with no effect. Fixed in `40a2585`; retested synchronous clicks → submit disabled immediately, exactly one `Fear: Fleeing` effect and one receipt, `pendingApplication: null`, no console SocketError, persisted after reload. Normal ~20 ms double-click also applied exactly once.
- Browser console/log: no new errors or warnings. All QA actors, messages and fixtures removed; world restored (46 actors, 64 messages, active scene `NUEDEFAULTSCENE0` and combat `ROAIc9cY2e1jn78o`, no pending flags); working tree clean.

---
<!-- COMMENTS:END -->
