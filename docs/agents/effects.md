# Effects and application

Where OpenQuest effect mechanics live, so a change starts at the right seam instead of rediscovering the pipeline.
Reference `doc-15`, `doc-16`, `doc-17` and `doc-19` in Backlog.md hold the behaviour specs; this page only points at
the code and the invariants the checks enforce.

## Effect data and roles

- Every ActiveEffect stores OpenQuest data in `system` (`src/module/dataModel/data-models-effect.js`): `role`,
  `sourceName`, `changes`, `templateDuration` and `applied`. Change fields (`target`, operation `type`, `value`,
  `minimum`, `selector`, `conditional`, `condition`, `perMagnitude`) are defined there and read through the pure helpers.
- `EFFECT_ROLES` in `src/module/utils/effect-contributions.js` lists item roles. `thisItem` changes only its own weapon
  (`weaponHit`, `weaponDamage`); `applyToRecipient` is a dormant template until a cast applies a copy to a recipient.
  Actor effects have no role and use `ACTOR_TARGETS`.
- Templates carry `templateDuration` even when `clock: none`. Applied copies keep the source in `system.applied`
  (`templateKey`, `sourceName`, `messageId`, `applicationId`, `magnitude`, `duration`, `start`).

## Selectors, contributions and preparation

- `src/module/utils/effect-contributions.js` is the pure rules module: the target vocabulary (`EFFECT_TARGETS`) and
  target sets (`TEMPLATE_TARGETS`, `ACTOR_TARGETS`), selector types (`SKILL_TEST_SELECTORS`: named `skill` by item
  ID, `standard` by name slug, `group` and `all`; templates only offer standard/group/all), and `STANDARD_SKILLS`
  (the 31 basic-skill names and slugs aligned with the basic-skills pack).
- `effectListEntry` resolves list/editor state and `missingTarget`; `effectChangesToSave`/`changeSelector` normalise
  saved selectors; `activeEffectChanges` filters dormant/disabled changes; `skillTestContributions`,
  `weaponTestContributions`, `attributeContribution`, `combatOrder` and `weaponDamage` calculate results.
- `conditional` skill test changes stay in `effectChanges` but out of every prepared modifier. `skillTestOptions` lists
  the matching ones and the test's reminders at roll time (`OQBaseItem#getTestOptions`, for items with a
  `testedSkill`: skills and weapons); `withConditionalChoices` adds the ones ticked in `promptTestRoll` to the roll
  data. A selection is never stored on the effect.
- `OQBaseActor#prepareBaseData` reads actor effect changes once into `effectChanges` before items prepare. Skills
  prepare before weapons and spell casting; `OQSkill#prepareDerivedData` sets `system.slug = makeSlug(this.name)`
  before `calculateRollValues`, and `skillIdentity()` supplies `{ id, slug }` to the test descriptor. Standard
  selectors match a recipient skill by `slug`; named selectors compare item IDs and intentionally become missing when
  copied to another actor. `OQActiveEffect#ownerSkills` includes `slug` for list resolution.
- `OQActiveEffect` and item docs apply OpenQuest changes only through `effect-contributions.js`, never core key-path
  application (`shouldApplyChange` skips changes with an OpenQuest target). Follow `CLAUDE.md` data preparation order.

## Editor

- `src/module/sheet/effect/effect-config.js` and `src/public/templates/effect/effect-config.hbs` render the effect
  editor (ApplicationV2). Selector type options are filtered by role (`selectorTypes`), standard skills are the fixed
  `STANDARD_SKILLS` list, and `_processFormData` saves normalized changes through `effectChangesToSave`. Template
  fields use `oqChanges.*` names so core `ActiveEffectConfig` does not treat `*.type` as a core change row.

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
  pack; named `skill` rejected on templates), treatment vs template numeric changes, coverage rows,
  `RELEASED_TEMPLATES`, `CHANGE_FIELDS` and worked examples in `WORKED_EXAMPLES` (skill-aware actor fixtures and
  missing-target rows).
  Coverage rows live in `docs/packs/documentation/spell-and-ability-coverage/`; system documentation (Magic, Actors,
  Rolls) lives under `docs/packs/documentation/system-documentation/`. Edit those sources, then run `yarn build:docs`
  and commit regenerated `src/packs/documentation/*.yml`. `GLOSSARY.md` defines terms such as **standard skill**.
- Relevant tests: `test/test-effect-contributions.js`, `test/test-applied-effects.js`,
  `test/test-apply-transaction.js`, `test/test-apply-effect-dialog.js` and `test/test-qa-effect-suite.js` (mock of the
  in-world suite). The in-world suite is `tools/foundry/apply-effect.mjs`, run with `start-dev test`; it applies
  Protection and Fear's alternative branch through the real dialog and removes its fixture. Manual recipes live in
  `.agents/skills/dev-world-qa/SKILL.md`.
