---
id: TASK-104
title: 'content 27: Ref: applying the refresh, revalidation and documentation'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:13Z'
updated_date: '2026-12-25T01:35:34Z'
field_updated_at:
  content: '2026-12-25T01:35:34.226Z'
labels:
  - chunk:Ref
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-103
documentation:
  - doc-19
ordinal: 104000
workflow_history:
  - at: '2026-12-25T01:35:15Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A GM confirms the preview. Selected copies gain the pack's description, traits, image and effect
templates while keeping learned magnitude, Divine remaining magnitude, casting skill and name, so a spent Divine spell
stays spent. Hand-made effects are replaced only if the GM picks Replace; Keep text only leaves them. A row that changed
since the preview is skipped, a failing actor doesn't stop the others, a whispered summary reports the result, and running
it again finds everything up to date. Last slice of chunk **Ref**; see the spec (doc-19), section "SRD spell refresh
(Ref)", decision 10 (TASK-10), and user stories 110–112, 114, 117, 119, 120.

The pure module gains its other two operations. **Payload** builds, for a selected row and its choice (refresh, Replace,
Keep text only), the item update and the effect deletions and creations, reading retained fields from the current item
and keeping the pack template ids. **Revalidation** compares a previewed row with a fresh candidate and reports "changed
since preview".
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Rows with hand-made effects need an explicit Replace or Keep text only.
- [ ] #2 Refresh replaces description, traits, image and effect templates, and keeps learned magnitude, Divine remaining magnitude, casting skill, name, embedded ids, sorting, folders, ownership and source links.
- [ ] #3 Spell type, variability and MP cost are never changed.
- [ ] #4 Rows that changed since the preview are skipped, a failing actor doesn't stop the others, and a whispered summary reports refreshed, skipped and failed rows.
- [ ] #5 The refresh never casts, charges MP, applies effects or touches compendia, charms, cards or temporary pools.
- [ ] #6 Refresh-plan module tests: retained fields; rules shape unchanged; Replace and Keep text only payloads; the no-template case; idempotence (a payload then a new plan gives up to date with no duplicated template); revalidation of a row whose item, link or effect set changed.
- [ ] #7 The Magic documentation page has a section with the macro body, what is kept and replaced, and the manual re-add steps for unlinked copies.
- [ ] #8 Manual: decision 10's acceptance workflow, steps 1–6, passes on linked and unlinked tokens with a reload.
- [ ] #9 `yarn build:docs` output is included, and `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
