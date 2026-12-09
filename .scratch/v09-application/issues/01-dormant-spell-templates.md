# 01: Dormant effect templates on spells

**What to build:** A Referee opens the Protection spell and finds an Effects section. They add an effect, give it the
"apply to recipient" role (the default for new spell definitions), a +1 AP change marked **per magnitude**, rules text,
an icon and a duration of ten minutes of world time. The section shows it as "apply to recipient", distinct from the
other roles. A character who knows Protection gains no AP from it, now or after reload: the template is dormant until a
cast is applied (tickets 02 onwards). First slice of chunk **App1**; see [the spec](../spec.md), sections "Effect
templates" and "Pure applied-effects module (the main seam)", and user stories 1–6.

The role field from the actor-effects track gains its third value, "apply to recipient": transfer off, explicitly
excluded from all live calculation and never suppressed into or out of activity. Templates reuse the curated change
vocabulary. The duration lives in the template's system data (clock: none, rounds or world time with a unit; base
amount; optional increase per magnitude), never in core duration fields, so core never tracks or expires a template.
Every template has a **template key**: the originating item's compendium source plus the template id, or the item's
identity plus the template id when it didn't come from a compendium. This slice also creates the new pure
applied-effects module (free of Foundry calls at import time) with its first operation, snapshot resolution.

**Blocked by:** [actor-effects 13 (Item-local weapon damage; item Effects section and
role)](../../v09-actor-effects/issues/13-item-local-weapon-damage.md), which adds the role field and the item Effects
section this ticket extends, and comes after actor-effects 02 (closes Fx1)

**Status:** resolved

- [x] The role field gains "apply to recipient" (transfer off). The spell sheet has an Effects section listing
      definitions with their role; new spell definitions default to "apply to recipient".
- [x] Templates are excluded from every live calculation of the owning actor and of the spell, enabled or not.
- [x] Template changes offer the curated actor change vocabulary; on spell templates each change value can be marked
      per magnitude.
- [x] The editor shows template duration fields (clock, unit, base amount, increase per magnitude) stored in system
      data; core duration fields stay empty.
- [x] The template key is derivable for compendium-sourced and world spells; copies of the same SRD spell share it.
- [x] Applied-effects module tests (new test file): snapshot resolution of a template at a cast magnitude (Protection
      magnitude 3 → +3 AP; fixed values unchanged; base duration plus per-magnitude increase); template key derivation.
- [x] The Magic documentation page explains effect templates, their role, per-magnitude values and durations (edit the
      HTML source and regenerate the journal sources).
- [x] Manual: a character with Protection (template +1 AP per magnitude) keeps its AP unchanged on the sheet, with the
      template enabled and disabled, after reload; the spell sheet labels the template "apply to recipient".
- [x] `yarn test`, `yarn lint` and `yarn build` pass.

## Comments

### 2026-11-27: implementation notes

- Role `applyToRecipient` in `EFFECT_ROLES` (transfer off, actor targets, `dormant: true`). `isTemplate(effect)` reads
  it; `activeEffectChanges` skips templates whatever their `disabled`, so no calculation reads one even if it were
  passed in. Actors read only their own `effects`, and `transfer: false` keeps core's `allApplicableEffects` away.
- Change field `perMagnitude` (optional boolean, absent unless set) and effect field `system.templateDuration`
  (`clock`, `unit`, `base`, `perMagnitude`; absent on other effects). The editor shows the per-magnitude column and
  the duration's increase only on spell templates (`offersPerMagnitude`), ready for App4's fixed-value ability
  templates. Hidden duration fields still submit, so the stored duration is always whole.
- New pure module `utils/applied-effects.js`: `templateKey(item, templateId)` (`<compendiumSource or item uuid>
  .ActiveEffect.<id>`) and `resolveTemplate(template, magnitude, item)` (key, name, img, rules text, changes with
  per-magnitude values multiplied, duration `{clock, unit?, amount}`). Tests in `test/test-applied-effects.js`.

### 2026-11-27: manual QA

Foundry 14.370, world `oq-dev`, GM client. Character "QA App1 PC" (AP 0) with Protection from the SRD compendium.

- Spell sheet Effects section: Add effect created "New effect" with role applyToRecipient, `transfer: false`, core
  `duration.value` null. Editor: per-magnitude column shown; added AP add 1 per magnitude, clock World time, 10
  minutes. Stored `{target: 'ap', value: 1, perMagnitude: true}`, `templateDuration {worldTime, minutes, 10, 0}`.
- Clock None hides amount, unit and increase; Rounds shows amount and increase, no unit; World time shows all. Each
  saves (`rounds` stored, then back to `worldTime`). Every editor control fired `change` with no exception.
- AP stayed 0 and `actor.effectChanges` empty with the template enabled, disabled (from the section's toggle), after
  reload disabled and re-enabled after reload. `update({transfer: true})` stored `false`.
- The section row reads "Protection / Apply to recipient / Enabled". Weapon "this item" and actor effect editors show
  no duration fieldset and no per-magnitude column.
- No console errors.

Not checked: a player client; templates on an NPC's spell (same sheet and code path).
