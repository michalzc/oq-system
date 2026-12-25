---
id: TASK-87
title: 'content 10: Sp4b: damage additions, Befuddle, Hinder and Sun Disc'
status: To Do
assignee: []
created_date: '2026-12-25T01:34:42Z'
updated_date: '2026-12-25T01:35:31Z'
field_updated_at:
  content: '2026-12-25T01:35:31.315Z'
labels:
  - chunk:Sp4
  - ready-for-agent
milestone: m-7
dependencies:
  - TASK-82
  - TASK-83
  - TASK-33
  - TASK-34
  - TASK-35
  - TASK-52
  - TASK-62
documentation:
  - doc-19
ordinal: 87000
workflow_history:
  - at: '2026-12-25T01:34:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** Strength 2 adds +2 to the recipient's weapon damage without changing STR, and offers its Athletics
bonus unchecked for STR-based uses. Hinder 2 bound to Stealth lists −20 unchecked on Stealth tests and nothing on
Perception. Befuddle subtracts 20 from skills whose formula directly references INT. Enhance Unit adds 1D6 to the damage
of the troops it's applied to. Sun Disc offers two alternatives, the caster's cold resistance and a blinded target, so
the two don't get mixed up. Second and last slice of chunk **Sp4**; see the spec (doc-19), section "Spell batches"
(Sp4 table), and user stories 13–19, 22, 48, 50–53, 55.

This is template authoring only, with no new capability. Hinder uses the identity binding from application 10 and its
rules text says to end it after use. Sun Disc's blinded alternative carries the Blinded marker.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The pack's Strength, Befuddle, Hinder (Skill), Enhance Unit and Sun Disc carry the templates in the spec's Sp4 table, keeping their item ids.
- [ ] #2 Sun Disc has two alternatives: the caster's resistance-group +50 conditional "against cold", and the target's Blinded with its 1D4-hour duration stated in the rules text and no clock.
- [ ] #3 Rules text carries each remainder: Befuddle's restrictions, Enhance Unit's limit of 30 and its immunities, Hinder's "end after use".
- [ ] #4 Worked examples: Strength 2, Befuddle on an INT-based and a non-INT skill, Enhance Unit, Hinder 2 bound to a skill.
- [ ] #5 These spells' coverage rows flip to their target treatments.
- [ ] #6 Manual: on fresh pack copies, the spec's Sp4 Hinder row and the Strength part of its Athletics row pass, with Coordination if ticket 09 has merged. Sun Disc applied to a target shows the Blinded marker, and the caster's alternative shows no marker. Run on a character and an NPC with a reload.
- [ ] #7 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->
