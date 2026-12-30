# OpenQuest Foundry v14 notes

General Foundry 14 behaviour is maintained once in the pinned
[foundry-dev Foundry 14 notes](../foundry-dev-docs/foundry-14-notes.md) (`foundry-dev-docs/foundry-14-notes.md` in the
dev shell, linked from the revision in `flake.lock`). It covers startup order, settings, data models and migration,
ApplicationV2, tokens, [unlinked tokens](../foundry-dev-docs/foundry-14-notes.md#unlinked-tokens),
[status effects](../foundry-dev-docs/foundry-14-notes.md#status-effects), forcing dice results and Active Effects,
with references checked against 14.371.

This file keeps additional OpenQuest observations, exceptions and workarounds. Paths are relative to the
`foundryvtt-api` symlink; line references were checked against 14.371.

## Settings typed by a data field

General behaviour is in the
[shared settings notes](../foundry-dev-docs/foundry-14-notes.md#settings-typed-by-a-data-field).

- `register` with `type: new fields.SchemaField({...})` gives `field.name = '<namespace>.<key>'`, so sub-field
  `fieldPath`s start with it. `get` returns a plain object; stored JSON missing a key is filled from that field's
  `initial`. Clone it before keeping it.
- `requiresReload` is honoured only by the core settings form; `game.settings.set` never prompts.
- `NumberField` rounds integer input and clamps to `min`/`max` (150 with `max: 100` is saved as 100).

## Data model fields and migration

General behaviour is in the
[shared data model notes](../foundry-dev-docs/foundry-14-notes.md#data-models-and-migration).

- **Array and object defaults:** `DataField#getInitialValue` (`common/data/fields.mjs:269-272`) calls a function
  `initial` and deep-clones an object or array `initial` (`deepClone(this.initial)`, line 271). On 14.371 a literal
  `initial: []` or `initial: {}` is therefore already a fresh copy per document. Factories (`initial: () => []`) remain
  the repository convention, enforced by `eslint.config.mjs`; they are explicit and do not rely on Foundry's cloning.
- World load, compendium load and `fromImport` (JSON import) migrate complete sources.
- `ActorDelta#system` is an `ObjectField` (`common/documents/actor-delta.mjs:51`): token deltas are never passed to the
  system's `migrateData`.

## ApplicationV2 forms

General behaviour is in the [shared ApplicationV2 notes](../foundry-dev-docs/foundry-14-notes.md#applicationv2).

- To reject a form submission without a console error, call `ui.notifications.error(message, { console: false })` and
  return instead of throwing; returning still closes a form with `closeOnSubmit: true`.
- `_onChangeForm(formConfig, event)` fires on every input change; override it for live updates and call `super`.
- `{{formGroup field ...}}` renders a `NumberField` as a `<range-picker>` when `min`, `max` and a step are defined
  (integer fields default to step 1) and neither `choices` nor `type: 'number'` overrides the input; its number box is
  40px wide in core CSS.
- Core example of a settings menu with its own form: `client/applications/settings/menus/ui-config.mjs`.

## Tokens: bars and HUD

General behaviour is in the [shared token notes](../foundry-dev-docs/foundry-14-notes.md#tokens).

- The `refreshBars` rule also applies to synthetic token actors, and `Token#_drawBar`
  (`client/canvas/placeables/token.mjs:1797`) runs for every animation frame.
- The HUD's bar containers (`#token-hud .attribute.bar1`) are `position: static`: an absolutely positioned element
  inside one lands relative to the middle column, and outside the input the side columns cover it.

## Unlinked tokens

General behaviour and the 14.371 live verification are in the
[shared unlinked-token notes](../foundry-dev-docs/foundry-14-notes.md#unlinked-tokens). OpenQuest workarounds:

- Every unlinked QA fixture token gets a name different from its actor's (`tools/qa-fixtures-create.js`), so Foundry
  stores a delta at creation and the fixtures can take effects in batches. In ad-hoc QA on a fresh token named like its
  actor, create effects or items one per call, or use the fixtures recipe (`.agents/skills/dev-world-qa/SKILL.md`,
  Traps).
- The Apply effect dialog creates all effects of one application in one call
  (`src/module/application/apply-effect-dialog.js`). On a fresh unlinked token named like its actor, a multi-effect
  application can show until reload and then disappear (OQ-59).
- **Effects of a token's own items after a load.** `BaseActorDelta.applyDelta`
  (`common/documents/actor-delta.mjs:98`) builds the synthetic actor from a copy of the delta, so the `_source` of an
  item held by the delta is not its entry in `token.delta._source.items`. An operation on the item itself links them
  again (`collection.set` in `client/data/client-backend.mjs`), but one on its effects changes only the item's copy:
  `ActorDelta#_handleDeltaCollectionUpdates` (`client/documents/actor-delta.mjs`) skips items the delta already manages.
  Every write to the token's actor then rebuilds the actor from the delta (`ActorDeltaField#_updateCommit`,
  `common/documents/token.mjs:1029`) and reverts the effect on that client until the next load; the server's data stays
  right. `OQBaseActor#relinkItemSource`, called by its `_pre…DescendantDocuments` on every client, links the two before
  each operation on an item's effects. Items still inherited from the base actor have no entry; core adds the item
  itself, already linked.

## Status effects

General behaviour is in the [shared status-effect notes](../foundry-dev-docs/foundry-14-notes.md#status-effects).
OpenQuest's exceptions:

- OpenQuest replaces the core status list with its condition palette during `init`
  (`src/module/init/register-conditions.js`). Every entry keeps a fixed `_id` (stored in worlds, never change one), so
  core's toggle acts only on that condition's standalone marker; `id`s reuse core's where the condition is the
  same so pre-v0.9 effects keep their meaning (`src/module/consts/conditions-config.js`).
- Blinded and Invisible are reminders, so registration deletes the `BLIND` and `INVISIBLE` entries from
  `CONFIG.specialStatusEffects`; Dead remains the defeated status.
- `OQActiveEffect._fromStatusEffect` also localizes the entry's `description` (the rules summary), where core only
  localizes `name`. `OQBaseActor#toggleStatusEffect` opens the condition sources view when other effects still supply a
  condition after its standalone marker is removed.
- `OQTokenHUD` (`src/module/application/token-hud.js`, `CONFIG.Token.hudClass`) replaces core's per-marker highlighting
  and its `effect` action for palette conditions; statuses other modules add keep core's. It needs no hooks to stay
  current: every change of an actor's effects or items, also of an unlinked token's, ends in
  `TokenDocument#_onRelatedUpdate`, which renders an open HUD (`client/documents/token.mjs:3848`).

## Active Effects

General behaviour is in the [shared Active Effect notes](../foundry-dev-docs/foundry-14-notes.md#active-effects).

- `token.`-prefixed changes are split off after `shouldApplyChange` into `actor.tokenActiveEffectChanges`, so overriding
  `shouldApplyChange` to skip some changes keeps core status and token handling for the rest.
- Core reads the prepared `showIcon` when it draws token icons (`Token#_drawEffects`,
  `client/canvas/placeables/token.mjs:1915-1917`) and tracker icons (`CombatTracker#_prepareTurnContext`,
  `client/applications/sidebar/tabs/combat-tracker.mjs:296-303`), both from `Actor#appliedEffects`, so only for active
  effects. `OQActiveEffect#prepareDerivedData` widens the prepared value for marked effects and reminders
  (`widenedShowIcon`, `src/module/utils/condition-sources.js`), always starting from `_source`. The editor must read
  `source.showIcon`, never the document's. OpenQuest's tracker does not draw core's `turn.effects`: its icons come from
  `effectIcons` (same module), which applies the same rule to the stored setting and gives each icon its own tooltip.
- A system can replace the change schema of `ActiveEffectTypeDataModel` but must keep `type`, `phase` and `priority`.
  To extend core's change fields, take them from a throwaway `super.defineSchema()` and clear their `parent` before
  adopting them; field instances have no `clone`.
- A new optional field without an `initial` (`StringField({required: false, blank: true})`) cleans to `undefined`,
  which is not serialized, so changes stored without that field are saved back without it.
- OpenQuest's effect editor names its selects `oqChanges.N.operation` and `oqChanges.N.selector.kind` so core's
  `ActiveEffectConfig` does not take them for change rows; `test/test-effect-templates.js` checks the effect templates.
