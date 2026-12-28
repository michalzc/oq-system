---
id: OQ-82
title: 'content 05: Sp2a: standard-skill selector and skill test spells'
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-25T01:34:33Z'
updated_date: '2026-12-28T21:39:34Z'
field_updated_at:
  status: '2026-12-28T21:39:34.032Z'
  assignee: '2026-12-28T20:24:36.337Z'
  content: '2026-12-28T21:39:34.032Z'
  labels: '2026-12-28T21:39:34.032Z'
labels:
  - chunk:Sp2
milestone: m-7
dependencies:
  - OQ-80
  - OQ-32
  - OQ-46
documentation:
  - doc-19
ordinal: 82000
workflow_history:
  - at: '2026-12-25T01:34:35Z'
    status: To Do
  - at: '2026-12-28T20:24:36Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T21:39:34Z'
    author: '@opencode'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster applies Thunder's Voice to a hand-built NPC whose skill is simply called "Influence", and its
Influence tests gain +20 without anyone choosing the skill. An NPC with no Influence shows a missing target and no
contribution. Fanaticism raises Close and Unarmed Combat by 20 and Persistence by 50. Applying Demoralise to a Fanatic
shows Fanaticism in the conflict review, and ending it leaves Close Combat 65 at 32. First slice of chunk **Sp2**; see
the spec (doc-19), sections "Template capability extensions" (standard-skill selector) and "Spell batches", and user
stories 13–19, 22, 28–34.

A skill-test selector can name a standard skill by the same name slug the system already uses to find a spell's casting
skill, and matches the recipient's skill with that slug. It works on templates and owner passives and survives copies to
other actors. It deliberately differs from the identity binding in application 10: that one rejects name matching for a
skill the applier picked. Before writing code, check that the slug lookup is available during effect preparation for
unlinked token actors.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The skill test modifier target gains a standard-skill selector in the data model, and the editor offers the SRD basic skills as a fixed list.
- [x] #2 The selector matches by slug on any recipient. No match shows a missing target with no contribution on the applied effect.
- [x] #3 The selector works on templates and owner passives, and after copying to another actor.
- [x] #4 The pack's Thunder's Voice, Radiant Appearance, Stink Bomb, Fanaticism, Berserk, Demoralise and Glow carry the templates in the spec's Sp2 table, keeping their item ids. Rules text names conflicting spells so the conflict review shows them.
- [x] #5 Effect-contributions module tests: slug match, no match, hand-built NPC skill, passive after a copy.
- [x] #6 The pack-content test checks that standard-skill selectors name a slug of a basic-skills pack skill.
- [x] #7 Worked examples: the spec's Sp2 rows for Fanaticism, Thunder's Voice (found and missing) and Demoralise.
- [x] #8 These spells' coverage rows flip to their target treatments.
- [x] #9 The glossary gains **standard skill**, and the Magic documentation page explains the selector.
- [x] #10 Manual: on fresh pack copies, the spec's Sp2 rows (except Fear) pass on a character and a hand-built NPC, linked and unlinked, with a reload.
- [x] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @opencode
created: 2026-12-28T21:39:34Z

---

## Implementation (integration branch `feature/OQ-82-83-sp2`)

Implemented in `ccb6121`, with review fixes in `3348e73` and double-submit fix in `40a2585`.

- Added `standard` skill-test selector (31 SRD basic skills fixed list in the editor, aligned with the basic-skills pack) and slug matching on skill/weapon/casting rolls. Missing skill shows `Missing target` with no contribution; named skill item-ID binding remains distinct.
- Added `skillTest` to template targets; templates only offer standard/group/all selectors. Added shared skill identity/slug helper across skill, weapon and active effect.
- Added Sp2 templates to Thunder's Voice, Radiant Appearance, Stink Bomb, Fanaticism, Berserk, Demoralise and Glow (item IDs unchanged); rules text carries restrictions, conflicts, resistance and remainders; Glow uses combat group and standard Dodge −5/magnitude, Demoralise combat group ×0.5, Fanaticism three standard-skill changes.
- Coverage rows flipped to target treatments; `Magic.html`, `Actors.html`, `Rolls.html` and `GLOSSARY.md` (**standard skill**) updated; generated documentation pack regenerated.
- Tests: effect-contributions standard selector tests, pack-content selector invariants (including rejection of named skill on templates and basic-skills slugs), worked examples for Fanaticism, Thunder's Voice found/missing and Demoralise conflict review/end (Close Combat 65 → 32 after Fanaticism ends).
- **Dependency note:** owner-passive collection itself is delivered by Itm2 (OQ-40/41). OQ-82 adds the shared standard-selector logic and verifies it on copied/passive-shaped effect data; OQ-40/41 will supply item passives to the same pure path.

## Manual QA — 2026-12-28, Foundry 14.371, world `oq-dev`, GM client (headless Chromium), HEAD `40a2585`

- Fresh pack copies on character + hand-built NPC, linked and unlinked:
  - Thunder's Voice on hand-built NPC with skill "Influence" 40 → +20 (target 60), stored selector `{type: "standard", value: "influence"}`, no named skill chosen. NPC without Influence → applied effect state `missingTarget`, no contribution, sheet shows Missing target.
  - Fanaticism: Persistence 40 → 90 (+50), Close Combat 65 → 85 (+20), Unarmed Combat 30 → 50 (+20) on all four actor kinds; rules text includes no-casting, Demoralise cancels, Berserk supersedes.
  - Demoralise with Fanaticism active: conflict review showed Fanaticism 2 (active) with `End when applying`; applying ended Fanaticism (receipt `endedTime: 0`) and left Close Combat 32 (65 × 0.5 floor), Unarmed 15; persisted after reload. Template rules text includes `Resist (Persistence)`.
  - Radiant Appearance: Influence 40 → 90 (+50), light-hating reminder present.
  - Stink Bomb: Influence 40 → 20 (−20), `Resist (Resilience)` and reminders present, HP unchanged.
  - Berserk: Close Combat modifier +50 (target capped at 100 from effective 115), duration 15 Minutes, restrictions/aftermath present.
  - Glow magnitude 2: combat group −10 (Close Combat 65 → 55, Unarmed 30 → 20) and Dodge 40 → 30; rules reminder present.
- Editor standard-skill dropdown offered Named skill / Standard skill / Skill group / All skills; standard list had blank + 31 SRD skills matching the basic-skills pack names. Standard `influence` effect on actor without Influence shows Missing target; named-skill binding by item ID becomes missing when copied to an actor with a different skill item ID and gives no contribution.
- Reload persistence checked across all 8 test actors / 13 applied effects; deterministic IDs verified. `nix run .#start-dev -- test --json` effect suite passed (Protection AP 2 → 4; no errors, no cleanup issues).
- All QA fixtures, actors and chat messages were removed; world restored to initial actors/messages, scene and combat, no pending flags; working tree clean.

---
<!-- COMMENTS:END -->
