---
id: OQ-82
title: 'content 05: Sp2a: standard-skill selector and skill test spells'
status: In Progress
assignee:
  - '@opencode'
created_date: '2026-12-25T01:34:33Z'
updated_date: '2026-12-28T20:24:36Z'
field_updated_at:
  content: '2026-12-25T01:35:30.463Z'
  status: '2026-12-28T20:24:36.337Z'
  assignee: '2026-12-28T20:24:36.337Z'
labels:
  - chunk:Sp2
  - ready-for-agent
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
- [ ] #1 The skill test modifier target gains a standard-skill selector in the data model, and the editor offers the SRD basic skills as a fixed list.
- [ ] #2 The selector matches by slug on any recipient. No match shows a missing target with no contribution on the applied effect.
- [ ] #3 The selector works on templates and owner passives, and after copying to another actor.
- [ ] #4 The pack's Thunder's Voice, Radiant Appearance, Stink Bomb, Fanaticism, Berserk, Demoralise and Glow carry the templates in the spec's Sp2 table, keeping their item ids. Rules text names conflicting spells so the conflict review shows them.
- [ ] #5 Effect-contributions module tests: slug match, no match, hand-built NPC skill, passive after a copy.
- [ ] #6 The pack-content test checks that standard-skill selectors name a slug of a basic-skills pack skill.
- [ ] #7 Worked examples: the spec's Sp2 rows for Fanaticism, Thunder's Voice (found and missing) and Demoralise.
- [ ] #8 These spells' coverage rows flip to their target treatments.
- [ ] #9 The glossary gains **standard skill**, and the Magic documentation page explains the selector.
- [ ] #10 Manual: on fresh pack copies, the spec's Sp2 rows (except Fear) pass on a character and a hand-built NPC, linked and unlinked, with a reload.
- [ ] #11 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
