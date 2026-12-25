---
id: TASK-103
title: 'content 26: Ref: SRD spell refresh preview'
status: To Do
assignee: []
created_date: '2026-12-25T01:35:11Z'
updated_date: '2026-12-25T01:35:34Z'
field_updated_at:
  content: '2026-12-25T01:35:34.055Z'
labels:
  - chunk:Ref
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-81
documentation:
  - doc-19
ordinal: 103000
workflow_history:
  - at: '2026-12-25T01:35:13Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A GM runs `game.oq.refreshSrdSpells()` and sees a preview grouped by actor, world items and unlinked
tokens, with nothing written. A renamed copy linked to the SRD pack is listed for refresh; a same-named custom spell is
only listed as information. Up-to-date copies are skipped, copies with hand-made effects are unchecked, and differences
in spell type, variability or MP cost are flagged. A player running it is refused. First slice of chunk **Ref**, which may
slip to 0.9.x as a unit; see the spec (doc-19), section "SRD spell refresh (Ref)",
decision 10 (TASK-10), and user stories 107–109, 113–116, 118.

A new pure refresh-plan module, free of Foundry calls at import time, turns the pack spell definitions and collected
candidates into grouped rows. Each row has a status (refreshable, up to date, has custom effects, rules shape differs,
duplicate, source no longer in SRD) and a default selection, and there is an informational unlinked-same-name list. The
callers are thin: the GM gate, collection and the preview dialog.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 `game.oq.refreshSrdSpells()` is manually invoked only, and runs for a GM only. A player is refused and nothing is collected.
- [ ] #2 Collection covers world actors, the world Items directory and unlinked token actors on all scenes, and never compendia.
- [ ] #3 Spells are matched only by their link to the SRD spells pack, never by name.
- [ ] #4 The preview is an ApplicationV2 dialog in the light parchment theme, grouped by actor, world items and unlinked tokens, with each row's status and default selection.
- [ ] #5 Copies with custom effects are unchecked, up-to-date copies are skipped, rules-shape differences are flagged, duplicates are listed independently, missing sources aren't selectable, and unlinked same-named spells are information only.
- [ ] #6 Confirming in this slice writes nothing.
- [ ] #7 Refresh-plan module tests (new test file): link-only matching, each status, default selections, duplicates, missing source, up-to-date detection.
- [ ] #8 Manual: decision 10's preview steps pass on a world with a linked, a renamed, a custom-effect and an unlinked copy.
- [ ] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
