# 03: Template invariants and worked-example harness

**What to build:** A maintainer adds one table row, (pack item, magnitude, choices, entered values, fixture actor) →
expected values, and the test proves what that pack template really does through the same pure modules the game uses.
Protection at magnitude 3 gives +3 AP and Shield at magnitude 2 gives its AP, starting from the pack sources. A template
with an unknown change target, or an item marked Manual that carries a numeric change, fails the test. This ticket
gives every content batch one place to add its acceptance examples, so no batch has to build the harness first. See
[the spec](../spec.md), sections "Testing Decisions" (seam 1) and "Template authoring rules", and user stories 12–16, 22.

The harness reads the pack sources and runs them through the application track's snapshot resolution and the actor-effects
track's effect-contributions module, in plain Node with stubbed globals. Its blocker also makes **Apply effect** available
on non-rolled Divine cards, which every spell batch needs: each one contains Divine spells.

**Blocked by:** 01 (Coverage journal: Overview, spell pages and the pack-content test),
[application 06 (Non-rolled Divine casts offer Apply effect; Shield template)](../../v09-application/issues/06-divine-cast-apply.md)

**Status:** resolved

- [x] The pack-content test gains the template invariants: only known change targets, operations and selectors; template
      ids unique and stable; template icons themed and existing; per-magnitude values only on spells.
- [x] It checks treatments against content: an item with an Automated or Assisted row carries at least one numeric
      change, and an item whose rows are all Manual carries none. A reminder template doesn't count as numeric.
- [x] The worked-example table runs a pack item at a magnitude, with choices and entered values, against a fixture
      actor, and asserts the resulting actor values.
- [x] Protection and Shield are the first rows, and their coverage rows agree with their templates.
- [x] A failure names the pack item and the broken rule or example.
- [x] The test covers the effect template conventions in the spec: a template's duration, rules text and stable id are
      readable from the pack source.
- [x] Manual: change a pack template to an unknown target and see the test fail naming the item; restore it.
- [x] `yarn test`, `yarn lint` and `yarn build` pass.

## Comments

Implemented in `test/test-pack-content.js`:

- **Effect templates**: every item effect in the spells, equipment and basic-skills packs follows the rules of its role
  (known targets and operations, no unknown change fields, blank core key, numeric values, minimums only where the
  target allows them, `_key` matching item and effect, `transfer` matching the role). Templates also need rules text
  and a readable duration; per-magnitude values and durations are refused on non-spells. Template ids are unique,
  released ones (`RELEASED_TEMPLATES`) are kept, icons are themed and exist, and each spell's cast snapshot validates.
  A batch adding a capability extension adds its change field to `CHANGE_FIELDS`.
- **Treatments against templates**: an item whose strongest coverage row is Automated or Assisted has a template that
  contributes once applied; an all-Manual item has none. A reminder (rules text, no changes) is not numeric. Only spell
  rows link items today; ability items join the map when Ab batches link them.
- **Worked examples**: `WORKED_EXAMPLES` rows (item, magnitude, `choices`, `entered`, fixture actor, `expected`, optional
  `treatment`) run through `castSnapshot`, `appliedEffectData` and the effect-contributions functions the actor's
  preparation uses. `expected` lists only changed values; every other value must stay as before. `entered` must be empty
  until Sp3 adds values entered at application.
- Manual check done: Protection's target changed to `armour` fails naming Protection, its template and the unknown
  target; Shield's row set to Manual fails naming Shield; a reminder template on Fly passes, a numeric one fails.

Review fixes: a pack effect without a role now fails (it would escape the vocabulary and the treatment check); the
numeric check casts at magnitude 12, so a per-N step contributes, and counts every target of the "apply to recipient"
role; released template ids are checked by item id. Left as is: the template duration check restates the clock and unit
rules of `applied-effects.js`'s private `isValidDuration` over template fields (`base`, `perMagnitude`), not the
snapshot's `amount`; the snapshot validation test covers the resolved side.
