---
id: OQ-116
title: 'actor-effects 18: Split effect-contributions and gather change value kinds'
status: To Do
assignee: []
created_date: '2026-12-29T00:15:15Z'
updated_date: '2026-12-29T00:16:15Z'
field_updated_at:
  content: '2026-12-29T00:16:15.869Z'
labels:
  - needs-triage
milestone: m-3
dependencies: []
documentation:
  - doc-15
type: chore
ordinal: 116000
workflow_history:
  - at: '2026-12-29T00:15:17Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**Why:** `src/module/utils/effect-contributions.js` is over 900 lines and mixes the change vocabulary (targets, selectors, roles), what the effect editor saves and lists, and the calculations. An agent cannot read it in one tool call. Whether a value is a number or a damage term is decided separately in `changeValue`, `savedOperation`, `unreadableDamageTerms`, `valueAtMagnitude`, `isReadableValue` and `formatContribution` (review and retro of OQ-35).

**What to build:** separate pure modules for vocabulary, editing and calculation, and one map of value kinds (number, damage term) that says how each is saved, checked, scaled per magnitude, applied and shown. No change in behaviour. Best done before OQ-89, which adds a typed damage term.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Vocabulary, editor list/save logic and calculations live in separate modules, free of Foundry calls at import time.
- [ ] #2 How a kind of change value is saved, checked, scaled, applied and shown is defined in one place per kind.
- [ ] #3 The existing tests pass with only their imports changed, and both in-world suites pass.
- [ ] #4 docs/agents/effects.md, "Adding a change target" included, describes the new layout.
<!-- AC:END -->
