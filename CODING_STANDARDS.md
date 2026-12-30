# Coding standards

Judgement rules for reviewing a change. Mechanical rules live in the linters (`eslint.config.mjs`, stylelint,
Prettier) and need no review. The conventions in `CLAUDE.md` (architecture, data preparation order, migrations,
compendium content, icons, tests) apply as well; check the diff against the sections it touches.

## Documentation matches the branch

The journal pages (`docs/packs/`), the interface text (`src/lang/en.yaml`: hints, labels, tooltips), `CLAUDE.md`,
`docs/` and agent-facing guidance (`.agents/skills/`, linked as `.claude/skills` and `.opencode/skills`) describe what
the code on the branch does or how to work with it. When behaviour changes, search all of them for text about it,
including text the diff leaves alone. Check every changed sentence against the code and, for Foundry-engine claims,
against the pinned 14.371 sources (`foundryvtt-api/`) and the shared notes (`foundry-dev-docs/foundry-14-notes.md`):

- A feature that a later ticket delivers is not described yet, not even by implication ("earlier versions let you
  type…" implies this one prevents it).
- A sentence about several things (HP and MP, characters and NPCs, linked and unlinked tokens) holds for each of them.
- Examples use values the code actually produces.
- General Foundry behaviour lives in the shared notes; `docs/foundry-v14-notes.md` keeps only OpenQuest exceptions and
  workarounds with links to them.

## Rules text follows the SRD

Coverage rows (`docs/packs/documentation/spell-and-ability-coverage/`), effect template rules text, ability
descriptions and the recipes and rules claims of the system documentation pages
(`docs/packs/documentation/system-documentation/`) match the entry in `docs/OpenQuest3-SRD/`: its Resist trait and
test, magnitude comparisons (equal or higher versus strictly higher), conditions, scope (all combat skills, not a few;
non-combat skills only) and named interactions with other spells. A rule the system adds or interprets is worded as
the system's, never attributed to the SRD. The coverage inventories in Backlog.md (doc-12, doc-3) are starting
wording; the SRD is the rules source.

## One route per resource change

Ordinary HP and MP and their temporary-point pools change only through `OQBaseActor`'s resource methods
(`damageHp`, `healHp`, `setOrdinaryHp`, `grantTemporaryPoints`, `correctTemporaryPool`, `removeTemporaryPool`, and
their MP counterparts). Every route — chat buttons, sheet inputs and clicks, the token HUD, dialogs, macros the
system ships — calls them, so later chunks extend one place. Data migrations are the exception: they write sources
directly.

## Updates carry only what changed

A document update writes the fields the action changed. Resending unchanged data, a whole array above all, can
overwrite another user's edit made between the read and the write, and triggers needless re-renders. A computation
that leaves a field as it was leaves it out of the update; one that changes nothing makes no update.

## Recovery keeps state until success

A handler that guards against re-entry sets its guard synchronously before its first `await` and releases it in a
`finally`; a guard read after an `await` lets two calls in the same task both enter. A multi-step write rechecks its
readiness, session and role guards before every write, not only at entry. Recovery persists pending cleanup or
restoration across a failure and clears it only after success. It restores prior state only when the operation
actually displaced it. Tests cover a failure partway through, a failed restoration after reload, and the session
changing mid-operation.

A build or cleanup step treats its output as state: it validates every fallible input and protected path before
deleting or overwriting anything, and when generation can still fail after cleanup it stages the output or restores
the previous files. Tests trigger a failure after cleanup or copying begins (not only during input parsing) and check
that the previous output, compiled packs and unrelated files are untouched.

## Shown state stays current

A sheet, dialog or HUD element that shows document state either re-renders when that state changes (document sheets do;
an actor dialog extends `OQLiveActorDialog`; other applications register in `document.apps`, see
`foundry-dev-docs/foundry-14-notes.md`, ApplicationV2) or reads it at the moment of use. A form that saves on change
re-reads the stored state, so an edit made elsewhere since it rendered is neither shown stale nor overwritten.

A value a dialog derives from its own inputs is redrawn when they change, so the person sees the outcome they are about
to confirm (ticking a conditional choice shows the tie it makes before the roll).

A test or cast dialog is the exception for effects: it rolls with the modifiers, choices and reminders it listed when it
opened, so the person gets the roll they were shown. Resources it spends (MP) are still read at confirmation.

## Writes use values without effects

A document update computed from prepared data reads the values without effects (a characteristic's `base` and
`unmodified`, a skill's `learnedValue` and `learnedBaseValue`). An effective value written back stores the effect in
the document, where it outlives the effect. Template inputs are checked by the `handlebars/input-shows-named-field`
lint rule; this rule covers the JavaScript that builds updates (action handlers, dialogs, chat buttons).

## Checks cover what they filter out

A test or invariant that filters its input before checking (by role, type or pack) fails on the cases it excludes, or a
comment says why they cannot occur. A check that returns early for an unexpected shape lets exactly that shape through.

A verifier inspects the artifact the build produces (the built manifest, emitted JSON, the bundle), not the source it
was derived from; a source that stays valid cannot cover a build that drops fields or writes a different value.
Missing or empty collections and malformed shapes are failures, and only a validated remote URL is exempt from the
filesystem checks.

## Fallbacks mirror their contract

A local fallback replacing an external tool or service mirrors its whole documented contract: every status, exit code,
payload invariant and unavailable case, not just the common path. Validate external output before a destructive action;
malformed, contradictory or unknown results are not success. Tests cover each contract branch, including malformed and
contradictory output and unavailable inspection.
