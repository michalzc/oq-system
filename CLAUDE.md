# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

OpenQuest SRD game system (`id: oq`) for Foundry VTT 14 (minimum and verified 14; `flake.nix` pins the dev version).
Plain ES modules bundled by Vite; no TypeScript. Node.js 24 and Yarn 1.

## Commands

Work on a topic branch off `master`, for example `feature/OQ-<N>-<slug>`; `master` is protected and the pre-commit
hook refuses commits there.

```sh
yarn install --frozen-lockfile
yarn build            # build:packs then build:code, output in build/
yarn build:quiet      # same, printing the summary on success or diagnostics on failure (agent runs)
yarn build:code       # Vite: remove stale generated output (keep build/packs/ and unrelated files), bundle JS, compile Less, system/lang YAML -> JSON, copy src/public
yarn build:packs      # validate src/packs/ YAML against src/system.yaml (folders and embedded documents too), then compile into build/packs/; refuses invalid sources or open/unchecked packs
yarn check:packs      # validate and compile the packs into a temporary directory: checks src/packs/ while a world runs
yarn verify:build     # isolated Vite build and pack compile in temp: checks manifest paths, template/namespace references and --tag/RELEASE_TAG release metadata; leaves build/ untouched
yarn build:docs       # regenerate journal sources in src/packs/ from docs/packs/ HTML; not part of build, commit output
yarn check:docs       # fail if the committed journal sources differ from what build:docs would write (CI runs it)
yarn check:docs:links # validate Markdown links, heading anchors and Foundry source references (dev shell checks sources)
yarn dev              # watch mode for code/styles/meta/public assets; removes stale generated output, never rebuilds packs
yarn clean            # remove build/; refuses while packs are open or unchecked (stop Foundry and the watcher first)
yarn lint             # eslint JS + stylelint Less + eslint on Handlebars templates, --max-warnings 0
yarn lint:fix
yarn test             # mocha, runs test/*.js
yarn test:dot         # same with dot reporter
yarn test:quiet       # test:dot through quiet-run: summary on success, diagnostics on failure (agent runs)
npx mocha test/test-roll.js           # one test file
npx mocha test/test-roll.js -g 'mastered'   # filter by test name
```

Before submitting changes, run `yarn test:quiet`, `yarn lint`, `yarn build:quiet` and `yarn verify:build` (use
`yarn test` and `yarn build` for full output), and `yarn check:docs` after editing `docs/packs/`. Foundry need not be stopped: once the world is
left for Setup (Return to Setup), `yarn build` runs; while the dev world runs, `yarn build:code` and
`yarn check:packs` stand in for it. A pre-commit hook refuses commits on `master`, then runs lint-staged (eslint --fix,
stylelint, prettier, check:docs, check:docs:links). Prettier: single quotes, trailing commas, 120 columns.

The optional Nix shell (`direnv allow` / `nix develop`) comes from the shared
[`michalzc/foundry-dev`](https://github.com/michalzc/foundry-dev) flake (read its README before changing `flake.nix`).
It provides `start-dev [--watch] [--headless]`, which builds the system and runs Foundry with the `oq-dev` world, and
`start-dev test`, which runs the configured browser suite (`tools/foundry/apply-effect.mjs`; only `oq-dev` is
allowed) through the shared foundry-dev runner; the [dev-world-qa](.agents/skills/dev-world-qa/SKILL.md) skill has its
commands (`status`, `reload`, `restart-world`, `test`) and which one publishes which edit. Follow it before launching
Foundry and for any in-world QA.

The shell creates the `foundryvtt-api` symlink to the Foundry sources, the place to look up Foundry v14 APIs. It also
links `foundry-dev-docs` to the shared foundry-dev docs from the revision pinned in `flake.lock`;
`foundry-dev-docs/foundry-14-notes.md` holds verified Foundry 14 behaviour (startup order, settings, forms, status
effects, forcing dice), `docs/foundry-v14-notes.md` holds additional OpenQuest notes and workarounds, and
`foundry-dev-docs/README.md` documents shared tool contracts such as `foundry-packs-in-use --json`. Without a
`start-dev` session, refresh the browser after a rebuild; after changing `src/packs/`, return to Setup, run
`yarn build:packs`, relaunch the world.

## Architecture

**Entry point** `src/module/oq.js` registers everything on Foundry hooks: `init` (data models, document classes, sheets,
condition palette, Handlebars helpers, hooks, chat commands, settings, template preload, money service), `setup` (core
setting defaults, in-memory migrations), `ready` (GM persists migrations). World documents are prepared after `init` and
before `setup`, so anything data preparation reads (e.g. `CONFIG.OQ.Rules`) must be set during `init`. `CONFIG.OQ` is
the `OQ` object from `consts/consts.js`, which aggregates `ActorConfig`, `ItemConfig`, `RollConfig`, `ChatConfig`,
`SettingsConfig`.

**Type dispatch through config.** Actor types (`character`, `npc`) and item types (`skill`, `weapon`, `armour`,
`equipment`, `spell`, `specialAbility`) are mapped to their document class and sheet class in
`consts/actors-config.js` and `consts/items-config.js`. `CONFIG.Actor/Item.documentClass` is a `Proxy`
(`document/document-proxy.js`) that constructs the per-type subclass from those maps. Adding a type means touching:
the data model (`dataModel/`, registered in `init/register-data-models.js`), the document subclass, the sheet, the
config maps, `documentTypes` in `src/system.yaml`, and `src/lang/en.yaml` (`TYPES.*`).

**Data preparation order** (`document/actor/base-actor.js`) is deliberate:

1. `prepareBaseData` — reads the actor's active effect changes once (`effectChanges`), then attributes that need only
   characteristics and those changes (e.g. movement rate).
2. `prepareEmbeddedDocuments` — items prepared in dependency order (skills before weapons/spells that reference them).
   Items may read only `actor.getDataForItems()` (level-1 attributes plus skills prepared so far).
3. `prepareDerivedData` — attributes that need prepared items (e.g. armour points).

OpenQuest effect changes (those with a `target`) are applied only by the pure `utils/effect-contributions.js`, never
by core key-path application, and never written back to source; `OQBaseActor#effectAttribute` gives an attribute's
effective value and its tooltip breakdown. Current HP and MP follow a maximum changed by an effect: the client that
created, updated or deleted the effect calls `OQBaseActor#followMaximums` once; preparation never moves points.
Effect data, selectors, applied-effect plans and the Apply dialog are mapped in
[docs/agents/effects.md](docs/agents/effects.md): read it before changing effects, templates or application.

Items compute `system.rollValues` / `system.damageRollValues` in their own `prepareDerivedData`.

**UI** is all ApplicationV2: sheets extend `HandlebarsApplicationMixin(ActorSheetV2/ItemSheetV2)` with static
`DEFAULT_OPTIONS.actions` handlers; dialogs live in `application/`. Templates are in `src/public/templates/`
(preloaded in `init/preload-templates.js`). Sheets keep the light parchment theme (`theme-light` class). Vite runs with
`keepNames: true` because Foundry persists sheet identifiers derived from class names — do not rename sheet classes.

**Rolls and chat**: `utils/roll.js` (percentile test results, damage), dialogs in `application/*-roll-dialog.js`,
chat card templates in `templates/chat/`, chat-card button handling in `chat-handlers/updates-from-chat.js`, chat
commands in `chat-handlers/chat-command-listener.js`. `game.oq` exposes `rollItem` / `rollDamageFromItem` for macros.

**Combat** (`document/combat.js`, `combatant.js`, `application/combat-tracker.js`): a declaration phase per round.
Non-GM requests go to the active GM through `CONFIG.queries` (`OQCombat.registerQueries`); the tracker re-renders on
actor/item/token/effect changes via hooks in `init/custom-hook-handlers.js`.

**Default items for new actors**: compendium/world items flagged `flags.oq.newActor: [types]` are copied into new
actors in `OQBaseActor._preCreate` (`utils/compendium-utils.js`); embedded copies drop the flag.

**Settings, i18n**: settings in `init/register-settings.js` / `consts/settings-config.js`. Localization source is
`src/lang/en.yaml` (converted to JSON at build); keys live under `OQ.*`. `src/system.yaml` is the manifest source,
converted to `system.json`; the release workflow rewrites its `version`/`url`/`manifest`/`download` keys and runs
`yarn verify:build` with `RELEASE_TAG` to check the injected metadata before building the release artifact.

## Data migrations

Migrations in `src/module/migration/` are appended to `migrations` in `migrations.js` with the next `version`. Each
has handlers per document name (`Actor`, `Item`, `Token`, ...) receiving the document source and helpers `replace`,
`remove`, `parent`, `worldActor`, and returning the changes (or `{}`). They run on world documents (with embedded ones)
and world compendia; system compendia are rebuilt from `src/packs/`, so fix those sources directly. Sources are taken
after load, so a data model's `migrateData` has already converted them; actor deltas (`ObjectField`) are not. Add tests
to `test/test-migrations.js`; runner tests pass the migrations they run to `applyPendingMigrations` (only the tests of its
default run the registered list), so registering one leaves the others alone. **Never edit a released migration** — add a new one.

## Compendium content

- `src/packs/<pack>/` holds one YAML file per document (`<Name>_<id>.yml`); keep `_id`s stable so `@UUID` links work.
- Journal packs (`documentation`) are generated from `docs/packs/` by `yarn build:docs` (see `docs/packs/README.md`);
  edit the HTML there, not the generated YAML.
- `scripts/*.sc` are Scala (Ammonite/scala-cli) one-off generators that built spells/equipment/weapons packs from
  `CSV/`; `scripts/generateId.sc` generates Foundry IDs.
- `docs/OpenQuest3-SRD/` is a reference copy of the rules in AsciiDoc.
- Effect templates in item packs are checked by `test/test-pack-content.js`: a batch adds its acceptance examples
  to `WORKED_EXAMPLES`, its shipped template ids to `RELEASED_TEMPLATES` and any new change field to `CHANGE_FIELDS`.

## Icons

Use only `systems/oq/assets/icons/themed/...` in code, templates and packs. The SVGs directly in
`src/public/assets/icons/` (except `cultist.svg`) are legacy black-background copies kept for unmigrated stored
references; `test/test-legacy-icons.js` checks they match the themed set.

## Tests

Mocha with Node `assert` / `expect.js`, run in plain Node without Foundry. Tests import pure modules from
`src/module/` and stub the globals they need (e.g. `globalThis.CONFIG = { OQ: { RollConfig } }`), so logic meant to
be tested should stay free of direct Foundry API calls at import time. Recovery code follows
`CODING_STANDARDS.md` (Recovery keeps state until success); its tests exercise each failure path named there.
`test/test-build-output.js` covers stale-output cleanup and Vite watch mode, including new, renamed, deleted and
atomically replaced assets, templates, catalogs, metadata and code, plus recovery after failed builds.
`test/test-qa-effect-suite.js` tests the `start-dev test` browser suite in `tools/foundry/apply-effect.mjs` against a
Foundry-shaped mock, including forced failures, cleanup failure ids, recording before creation, record ownership,
recovery after reload with `tools/qa-fixtures-remove.js` and session changes mid-suite.

## Agent skills

### Code review

`CODING_STANDARDS.md` holds this repo's judgement rules for reviewing a change. Name it in the standards reviewer's
prompt, which must report a result for each of its sections.

### Issue tracker

Issues and specs live in Backlog.md (`backlog/`, changed only through the `backlog` CLI). See
`docs/agents/issue-tracker.md` for this repo's conventions.

### Triage labels

Default five roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as task
labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.

### Shared tooling

For workspace tooling tickets (build verification, pack checks, Vite watch, release metadata), start from
`docs/agents/tooling.md`: it points at the workspace review and the sibling implementations to reuse.

<!-- BACKLOG.MD GUIDELINES START -->
<!-- backlog.md-instructions-version: 2.0.0 -->
## Backlog.md

This project uses Backlog.md for tasks (plans, acceptance criteria, Q&A), drafts, milestones, docs and project decisions.

- `backlog agent-instructions` — Start here for Backlog work.
- `backlog <command> --help` — Commands and options (record changes via CLI only).
<!-- BACKLOG.MD GUIDELINES END -->
