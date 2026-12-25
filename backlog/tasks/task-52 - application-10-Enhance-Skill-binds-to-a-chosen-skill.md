---
id: TASK-52
title: 'application 10: Enhance Skill binds to a chosen skill'
status: To Do
assignee: []
created_date: '2026-12-25T01:33:39Z'
updated_date: '2026-12-25T01:35:25Z'
field_updated_at:
  content: '2026-12-25T01:35:25.788Z'
labels:
  - chunk:App6
  - ready-for-agent
milestone: m-4
dependencies:
  - TASK-51
  - TASK-31
documentation:
  - doc-16
ordinal: 52000
workflow_history:
  - at: '2026-12-25T01:33:41Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** Applying Enhance Skill +20, the dialog asks which of the recipient's skills it enhances. Bound to
Stealth, rolling Stealth adds 20 and rolling Perception adds nothing. The binding survives renames and reload; a deleted
skill shows a missing target with an explicit rebind or end, exactly like weapon bindings. Second and last slice of
chunk **App6**; see the spec (doc-16), section "Recipient target binding (App6)", and user stories 56, 57, 59, 60,
62.

Skill bindings feed the actor-effects named-skill selector by skill identity within the recipient. Hinder uses the same
binding when its template ships (content track).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Template skill-test changes can require a skill binding; the dialog lists the recipient's own skills.
- [ ] #2 The chosen skill feeds the named-skill selector by identity; other skills are unaffected.
- [ ] #3 Missing skill, rebind and end behave as for weapons; revalidation catches a skill deleted while the dialog is open.
- [ ] #4 The SRD Enhance Skill spell ships with its template; the coverage inventory row is updated once it exists.
- [ ] #5 Applied-effects module tests: skill binding candidates, missing choices and revalidation.
- [ ] #6 The Magic documentation page covers skill bindings.
- [ ] #7 Manual: the spec's App6 row "Enhance Skill +20 bound to Stealth" passes, plus deleting Stealth and rebinding.
- [ ] #8 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
