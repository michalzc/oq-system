# Effects and application

Where OpenQuest effect mechanics live, so a change starts at the right seam instead of rediscovering the pipeline.
Reference `doc-15`, `doc-16`, `doc-17` and `doc-19` in Backlog.md hold the behaviour specs; this page only points at
the code and the invariants the checks enforce.

## Effect data and roles

- Every ActiveEffect stores OpenQuest data in `system` (`src/module/dataModel/data-models-effect.js`): `role`,
  `sourceName`, `changes`, `templateDuration` and `applied`. Change fields (`target`, operation `type`, `value`,
  `minimum`, `selector`, `conditional`, `condition`, `perMagnitude`) are defined there and read through the pure
  helpers.
- `EFFECT_ROLES` in `src/module/utils/effect-vocabulary.js` lists item roles. `thisItem` changes only its own weapon
  (`weaponHit`, `weaponDamage`); `applyToRecipient` is a dormant template until a cast applies a copy to a recipient.
  `ownerWhileActive` is an owner passive: it changes the actor owning the item (`ACTOR_TARGETS`) while the item is in
  one of its `eligibleStates` (absent: the defaults of the item's type) and its switch is on. Actor effects have no role
  and use `ACTOR_TARGETS`, where `weaponDamage` adds to every weapon of the actor that has a damage formula.
- `passiveInactiveReason` (`effect-vocabulary.js`) decides whether a passive works; `OQActiveEffect#isSuppressed`
  reports an ineligible one next to core's expiry, so `active` covers all three. Passives are never copied to the actor:
  `OQBaseActor#changingEffects` is its own effects plus `itemPassives`. Copies of an item keep the IDs of its effects,
  so tell effects of one actor apart by `effectKey`, not by ID; one copied onto an actor loses its role; `effectSource`
  names a passive's item as its source.
- Templates carry `templateDuration` even when `clock: none`. Applied copies keep the source in `system.applied`
  (`templateKey`, `sourceName`, `messageId`, `applicationId`, `magnitude`, `duration`, `start`).

## Selectors, contributions and preparation

The pure rules live in four modules of `src/module/utils/`. Of these four, each imports only from those above it
(`effect-calculations.js` also uses other pure helpers of that directory):

| Module | Holds |
| --- | --- |
| `effect-value-kinds.js` | `VALUE_KINDS`: per kind of change value (`number`, `damageTerm`), how it is saved, checked (with the message of a refused save), scaled per magnitude, applied and shown, and its editor input; `damageTerm`, `formatContribution` |
| `effect-vocabulary.js` | targets, roles and selectors, reading a change's fields by them (`changeSelector`, `withMinimum`), passive eligibility (`ITEM_STATES`, `eligibleStates`, `passiveInactiveReason`) and an effect's identity and source (`effectKey`, `effectSource`) |
| `effect-editing.js` | what the effects list and the editor show and save |
| `effect-calculations.js` | what changes contribute to attributes, tests and damage |

- `effect-vocabulary.js` has the target vocabulary (`EFFECT_TARGETS`) and target sets (`TEMPLATE_TARGETS`,
  `ACTOR_TARGETS`), selector types (`SKILL_SELECTORS`: named `skill` by item ID, `standard` by name slug, `group`,
  `characteristic` and `all`; templates offer all but `skill`), and `STANDARD_SKILLS` (the 31 basic-skill names and
  slugs aligned with the basic-skills pack).
- `effectListEntry` resolves list/editor state and `missingTarget`; `effectChangesToSave`/`changeSelector` normalise
  saved selectors; `activeEffectChanges` filters dormant/disabled changes; `skillTestContributions`,
  `weaponTestContributions`, `attributeContribution`, `combatOrder` and `weaponDamage` calculate results.
- `conditional` skill test changes stay in `effectChanges` but out of every prepared modifier. `skillTestOptions` lists
  the matching ones and the test's reminders at roll time (`OQBaseItem#getTestOptions`, for items with an
  `effectTest`: skills, weapons, spells cast with magic points and abilities whose formula gives a value);
  `withConditionalChoices` adds the ones ticked in the dialog (`openTestDialog`) to the roll data. A selection is never
  stored on the effect.
- `OQBaseActor#prepareBaseData` reads the changes of `changingEffects` once into `effectChanges` before items prepare.
  Skills prepare before weapons and spell casting; `OQSkill#prepareDerivedData` sets `system.slug = makeSlug(this.name)`
  before `calculateRollValues`, and `skillIdentity()` supplies `{ id, slug }` to the test descriptor (`EffectTest`),
  which also carries the group and the skill's own `formula`. Characteristic selectors match that formula through
  `referencedCharacteristics`; a rolled ability's descriptor has only its formula. Standard selectors match a recipient
  skill by `slug`; named selectors compare item IDs and intentionally become missing when copied to another actor.
  `OQActiveEffect#ownerSkills` includes `slug` for list resolution.
- `OQActiveEffect` and item docs apply OpenQuest changes only through `effect-calculations.js`, never core key-path
  application (`shouldApplyChange` skips changes with an OpenQuest target). Follow `CLAUDE.md` data preparation order.
- `OQBaseActor#effectAttribute` gives an attribute's effective value and its tooltip breakdown. Current HP and MP follow
  a maximum changed by an operation on the actor's own effects, on its items (a new state, creation, deletion) or on
  the effects of its items: `OQBaseActor` records its points in core's `_pre…DescendantDocuments`, and the operation
  callbacks of `OQActiveEffect` and `OQBaseItem` make the client that started the operation call
  `OQBaseActor#followMaximums` once (`src/module/document/owning-actor.js`). Preparation never moves points, nor does
  creating an actor with items or changing the base actor of an unlinked token. A `modifyBatch` combining an item or
  effect change with an HP or MP write on the same actor is not supported: core stores the whole batch before the
  callbacks of its first result, so `followMaximums` can overwrite the batch's points. Tests:
  `test/test-maximum-transitions.js` (in the order of core's operations) and the arithmetic in
  `test/test-resource-points.js`.

## Adding a change target

`EFFECT_TARGETS` puts a target in the vocabulary; each of these also has to know it:

- **Who may name it:** `TEMPLATE_TARGETS` (also `ACTOR_TARGETS`: a target for actors is offered on spell templates too)
  or the role's `targets`, and its label under `OQ.Effects.Targets` in `src/lang/en.yaml`.
- **What it changes:** a function in `effect-calculations.js`, called from the preparation level that owns the value,
  and the value's marker and tooltip (`src/module/sheet/actor/actor-base-sheet.js`).
- **What kind of value it takes** (`kind`): an entry of `VALUE_KINDS`. A new kind is a new entry with every property of
  its `ValueKind` type; the editor, cast snapshots, tooltips, the Apply dialog and the value rule of
  `test/test-pack-content.js` read it from there. A blank value (`blank`) can be saved and recorded by a cast, but pack
  content needs one that `isGiven`. The exception is `formatContribution`: a contribution carries no kind, so it takes
  the first entry whose `holds` accepts the value. `holds` tells the kinds apart by the type of the value (any string is
  a damage term), so a new kind whose values another entry also holds needs a narrower `holds` there, or contributions
  that name their kind.
- **Pages that list targets:** Actors (Effect editor, a recipe), Magic (templates), Items ("This item" targets, or the
  field it changes).

## Giving an item type a role

A sheet with any role shows the Effects section, with one add button per role. For a role that exists:

- **Sheet:** the role's key in the static `EFFECT_ROLE_KEYS` of the item type's sheet (`src/module/sheet/item/`).
- **States, for `ownerWhileActive`:** an item type absent from `ITEM_STATES` has no states, so only the switch gates its
  passives and the editor shows no eligible states (special abilities; `roleHint` in `effect-editing.js` words the role
  for them). A type with states needs its entry there and in `DEFAULT_ELIGIBLE_STATES`; `ItemConfig` derives its state
  lists from `ITEM_STATES`.
- **Checks:** passive eligibility in `test/test-effect-vocabulary.js`, the type in `tools/foundry/item-passives.mjs`.
- **Pages:** Items (which types have the section and which roles they offer), Actors ("Effects from items").

A new role is an entry of `EFFECT_ROLES`, with its label and hint under `OQ.Effects.Roles` and `OQ.Effects.RoleHint`.

## Test rolls

A skill, weapon or special ability test runs through four stops. A spell cast with magic points has its own first stop
(`OQSpell#castMagicPointsSpell`) and dialog (`promptSpellCast`), then calls the last two itself; a spell with no magic
point cost has no test, so no `effectTest`, choices or reminders:

1. `OQBaseItem#rollItemTest` and `#getTestRollData` (`src/module/document/item/base-item.js`) gather the roll data: the
   prepared roll values plus, for items with an `effectTest`, choices and reminders.
2. `promptTestRoll` (`src/module/application/test-roll-dialog.js`, template `applications/test-roll-dialog.hbs`) returns
   what the person chose. It and `promptSpellCast` share `openTestDialog` (choices, reminders, redrawn modifiers) and
   the `applications/parts/test-choices.hbs` partial. A quick roll (`rollItemTest(true)`: sheet shift-click or a script
   macro) goes straight to the next stop unless `hasMatchingChoice` (`src/module/utils/roll.js`) finds a conditional
   choice in the roll data; then the normal dialog opens. `game.oq.rollItem`, which hotbar macros call, never asks to
   skip the dialog.
3. `evaluateTestRoll` (`src/module/utils/roll.js`) works out the Modified skill and the result.
4. `postTestRoll` (same file) renders the card: `chat/parts/skill-ability-roll.hbs`, `weapon-roll.hbs` or
   `spell-cast.hbs`, which share `magic-modifier.hbs` with the dialogs, and `selected-choices.hbs` and `reminders.hbs`
   with each other. `reminder-entries.hbs` is the list of reminders inside both `reminders.hbs` and `test-choices.hbs`.

The in-world suite `tools/foundry/roll-dialog.mjs` covers the path from dialog to card.

## Editor

- `src/module/sheet/effect/effect-config.js` and `src/public/templates/effect/effect-config.hbs` render the effect
  editor (ApplicationV2). Selector type options are filtered by role (`selectorTypes`), standard skills are the fixed
  `STANDARD_SKILLS` list, and `_processFormData` saves normalized changes through `effectChangesToSave`. Template
  fields use `oqChanges.*` names so core `ActiveEffectConfig` does not treat `*.type` as a core change row.
- The Conditions field edits core's `statuses`: `conditionsField` (`effect-editing.js`) lists the palette and the other
  stored statuses, and `statusesToSave` merges the selection into the stored set. A `thisItem` effect is not offered the
  field, and saving leaves its statuses alone. A template is: its statuses mark no one until `resolveTemplate` records
  them in the cast snapshot (`statuses`, absent on older cards) and `appliedEffectData` gives them to the applied copy.
  Statuses are never an input of `effect-calculations.js`.

## Conditions and icons

- `src/module/utils/condition-sources.js` is the pure module deciding over plain records
  (`OQActiveEffect#conditionRecord`) which effects supply which conditions, what a marker toggle and a HUD click do, the
  state the HUD shows and which icons show. `conditionRecord` is read while the effect itself is prepared, so it must
  not depend on prepared items.
- `widenedShowIcon` turns the default show-icon setting into "always" for marked effects and reminders;
  `OQActiveEffect#prepareDerivedData` applies it to the prepared `showIcon`, which core draws token icons by. The source
  keeps the chosen setting: the editor and `conditionRecord` read it from there. An item effect whose role does not
  transfer has no such field in the editor.
- `ConditionSourcesDialog` (`src/module/application/condition-sources-dialog.js`) is the condition sources view for one
  actor and status, also one outside the palette. It is opened by `OQTokenHUD` (`token-hud.js`, beside it), by the
  sheet's chips and row conditions, and by `OQBaseActor#toggleStatusEffect` when a condition is switched off and other
  sources remain, marker or not, which covers the tracker's defeated toggle. It ends effects through
  `effect-list-actions.js`. An item passive is never ended there: its switch (`disabled`) is written on the item's
  effect. The in-world suite is `tools/foundry/condition-sources.mjs`.
- `effectIcons` supplies the combat tracker's icons and tooltips (`src/module/application/combat-tracker.js`, template
  `applications/combat-tracker/effect-tooltip.hbs`) in place of core's `turn.effects`; it leaves out every effect that
  carries Dead, whatever else it carries, as the tracker shows its combatant as defeated.
- **Pages:** Conditions (HUD, sources, recipes), Combat (icons, defeated combatants), Actors (Effects list, editor).

## Adding a field to the cast snapshot

A template's data reaches the recipient only through the snapshot, so each of these in `applied-effects.js` has to know
a new field:

- `resolveTemplate` records it, copied and resolved at the cast magnitude.
- `isValidTemplateEntry` refuses a malformed value and accepts an absent one: cards made before the field stay
  applicable under the same `SNAPSHOT_VERSION`.
- `appliedEffectData` writes it to the applied effect, with a default for those older cards.

Then show it in the review dialog (`entryContext` in `apply-effect-dialog.js`) and name it on the Magic page, among what
the card records and what the dialog shows. The recheck at confirmation needs nothing: it compares an effect marked to
end or replace by all its stored data.

## Applying a template

- `src/module/utils/applied-effects.js` is the pure application module: `templateKey` (compendium source or item UUID
  plus template `_id`), `resolveTemplate`, `castSnapshot`/`validateSnapshot`, `templateChoices`/`selectedTemplates`
  (one template always applies; several are alternatives with none preselected), `applicationPlan`/
  `decideApplication` (earlier receipts, duplicate decisions, end marks), `revalidateApplication`,
  `appliedEffectData`, `appliedEffectId` (`applicationId|recipientKey|templateKey` FNV hash), receipts and
  `writeOutcome`.
- `src/module/application/apply-effect-dialog.js` and its template
  `src/public/templates/applications/apply-effect-dialog.hbs` implement the review dialog. Form state is keyed by
  recipient key, alternatives render checkboxes with none preselected and Confirm disabled until at least one is
  ticked, a `needsReview` revalidation clears stale repeat/replace/end decisions, and the confirmation handler sets its
  writing guard and disables Submit synchronously before its first `await` (a synchronous double click must still
  write once). One-template snapshots keep the single-template flow.
- Writes go through `src/module/utils/apply-transaction.js`: it persists a `pendingApplication` actor flag first,
  rechecks session/role/readiness guards before every write, rolls back on failure and recovers a pending record after
  reload. `chat-handlers/apply-effect-from-chat.js` opens the dialog from a card's Apply effect button.

## Pack content, docs and checks

- Spell and ability templates are embedded `effects` in `src/packs/spells/*.yml` (and later ability packs): stable
  `_id`, exact `_key`, role `applyToRecipient`, themed `img`, rules text, valid changes and `templateDuration`.
- `test/test-pack-content.js` enforces template invariants, selector validation (standard slugs in the basic-skills
  pack; named `skill` rejected on templates), treatment vs template numeric changes and coverage rows. A content batch
  adds its acceptance examples to `WORKED_EXAMPLES` (skill-aware actor fixtures and missing-target rows), its shipped
  template ids to `RELEASED_TEMPLATES` and any new change field to `CHANGE_FIELDS`.
  Coverage rows live in `docs/packs/documentation/spell-and-ability-coverage/`; system documentation (Magic, Actors,
  Rolls) lives under `docs/packs/documentation/system-documentation/`. Edit those sources, then run `yarn build:docs`
  and commit regenerated `src/packs/documentation/*.yml`. `GLOSSARY.md` defines terms such as **standard skill**.
- Tests are named after their module; the calculations of skill and weapon tests (modifiers, multipliers, choices,
  reminders) are in `test/test-effect-calculations-skill-tests.js`. Shared fixtures are in `test/helpers/effects.js`.
  The in-world `effect` suite for applying templates is `tools/foundry/apply-effect.mjs`, run with `start-dev test`.
  Manual recipes live in `.agents/skills/dev-world-qa/SKILL.md`.
