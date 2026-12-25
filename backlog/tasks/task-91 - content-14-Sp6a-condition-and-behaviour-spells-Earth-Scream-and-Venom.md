---
id: TASK-91
title: 'content 14: Sp6a: condition and behaviour spells, Earth Scream and Venom'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:49Z'
updated_date: '2026-12-25T01:35:32Z'
field_updated_at:
  content: '2026-12-25T01:35:32.012Z'
labels:
  - chunk:Sp6a
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-80
  - TASK-83
  - TASK-61
  - TASK-62
documentation:
  - doc-19
ordinal: 91000
workflow_history:
  - at: '2026-12-25T01:34:51Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster applies Block Sense, chooses Deafened, and the target's token shows Deafened and not Blinded.
Glue, Invisibility, Palsy, Slip and Venom carry their palette markers with their own escape and ending rules. Scare,
Vomit, Puppet, Dominate and Earth Scream leave a named reminder on the affected creature. Earth Scream and Venom, two real
SRD spells that were missing, are now in the spells pack. This is chunk **Sp6a**; see the spec (doc-19), section
"Spell batches" (Sp6a table) and "Template authoring rules", and user stories 13–22, 64–66, 72, 73.

All these templates are reminder-only, so their treatment stays Manual. The new items follow the pack's existing Divine
and Sorcery conventions and use generated stable ids.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The spells pack has Earth Scream (Divine) and Venom (Sorcery) with their SRD traits and rules and stable ids.
- [ ] #2 Their coverage rows link the new items, and the row count is unchanged.
- [ ] #3 Block Sense has three alternatives: Blinded, Deafened and an "other sense" reminder.
- [ ] #4 Glue, Invisibility, Palsy, Slip and Venom carry the palette markers in the spec's Sp6a table, with their rules text.
- [ ] #5 Scare, Vomit, Puppet, Dominate (Species) and Earth Scream carry reminders with their behaviour and ending.
- [ ] #6 Venom's reminder gives potency, onset and per-round damage.
- [ ] #7 Existing items keep their ids; every template carries no numeric change.
- [ ] #8 These rows stay Manual on the coverage page and describe the reminder.
- [ ] #9 Manual: on fresh pack copies, the spec's Sp6a rows pass, and a Glue target shows Stuck on the token and tracker with its rules, with a reload.
- [ ] #10 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
