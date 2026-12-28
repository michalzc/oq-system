---
name: dev-world-qa
description: >-
  Drive the running oq-dev Foundry world through the Chrome DevTools MCP. Use for in-world QA, a ticket's Manual
  acceptance rows, or seeing a change work in Foundry.
---

# In-world QA in the oq-dev world

`start-dev` runs `yarn build`, links `build/` into `foundryvtt-data/Data/systems/oq`, starts Foundry on port 32000 with
the `oq-dev` world and Chromium on `127.0.0.1:9222`, which the `chrome-devtools` MCP attaches to, and joins as
Gamemaster. `--watch` also runs `yarn dev`; `--headless` opens no window. Drive the world with `evaluate_script`, check
with data reads and screenshots.

## Repeatable effect suite

The `effect` suite configured in `flake.nix` runs through the shared foundry-dev runner against a ready `oq-dev`
session:

```sh
start-dev test --json
# Outside the shell:
nix run .#start-dev -- test --json
# More detail, or only the suite:
start-dev test --suite=effect --verbose
```

It creates a disposable actor with leather armour, loads Protection from the spell compendium and applies magnitude 2
through a cast card's Apply effect button and dialog, checks the AP change and the stored effect and receipt source,
then opens Fear, checks its unchecked alternative templates and a disabled Confirm, ticks Shaken, double-clicks Apply
to check one deterministic effect and receipt are written, and removes the actor. `allowedWorlds` limits it to
`oq-dev`. The runner compares document ids, tokens and open windows before and after; the suite records the actor id in
the QA fixture record (`localStorage['oq-qa-fixtures:oq-dev:oq']`) before creating it and clears only its own entry
after deletion succeeds. If fixture cleanup fails, the report names
the leftover actor id and keeps that record, so reload and run `tools/qa-fixtures-remove.js` from the fixture recipe
below to retry; when no record exists the error names the actor to delete manually. A forced failure still closes the
dialog and removes the actor, with the failure reported in its section and open-window context; `--fail-fast` stops
before any later suite writes. The manual recipes below remain for exploration and checks that are not automated.

## Steps

1. **Start or attach.** Use `nix run .#start-dev --` over the `start-dev` on PATH: after a `flake.nix` edit, PATH keeps
   the old build until direnv reloads. Check `nix run .#start-dev -- status > /dev/null 2>&1`: 0 ready, 1 starting or
   restarting the world, 2 none runs. On 2, also check `curl -sf http://127.0.0.1:32000 > /dev/null`: Foundry may run
   without `start-dev` (`start-foundry`).
   - **Nothing runs:** start `nix run .#start-dev -- --headless --watch` with `run_in_background`, its output in a
     log in the scratchpad, then wait for ready, or for the session to die:

     ```sh
     sleep 10; timeout 300 sh -c 'while :; do nix run .#start-dev -- status > /dev/null 2>&1; s=$?
       [ $s = 1 ] || exit $s; sleep 2; done'
     ```

     Exit 0 is ready; on 2 (it died) or 124 (timeout) the reason is in the log. It exits 1 at once if Foundry needs its
     license entered: ask the user to run `start-dev` with a window once. Once ready the tab is on `/game` as
     Gamemaster; `list_pages`. Keep the session through review so fixes are verified without a cold start, then stop it
     with TaskStop, once the last script's result is read and its fixtures are gone (the Chromium `ERROR:` lines a
     headless session logs as it stops are harmless).
   - **A session runs that this conversation did not start:** it is the user's. Attach and `reload` (step 2), but ask
     before `restart-world`, and never stop it. Without `--watch`, `reload` exits 1: build and reload by hand (step 2).
   - **Foundry runs without `start-dev`** (usually the user's `start-foundry`, which starts only the server: no build,
     no link, no Chromium on `9222`): with no debug browser, `list_pages` finds no Foundry tab. Ask the user to stop it
     and run `start-dev`, or to open Chromium with `--remote-debugging-port=9222`; a second session would collide on
     port 32000. With a debug browser: on `/setup` the world was shut down: ask the user before launching it
     (`[data-package-id="oq-dev"] [data-action="worldLaunch"]`). On `/join`, log in as the GM (no password); the
     navigation destroys the script, so wait for ready in the next one:

     ```js
     const form = document.getElementById('join-game-form');
     form.querySelector('[name=userId]').value = [...form.userId.options].find((o) => o.text === 'Gamemaster').value;
     setTimeout(() => form.querySelector('button[type=submit]').click(), 50);
     ```

2. **Publish edits.** Check the exit code; the page keeps its id.
   - Code, styles, templates, lang: `nix run .#start-dev -- reload`. Exit 1 with a build error means nothing was
     reloaded: fix it and run `reload` again.
   - `src/packs/`, `src/system.yaml`, `vite.config.js`: `nix run .#start-dev -- restart-world` (Setup, `yarn build`,
     relaunch, join). If the build fails it exits 1 and the world stays in Setup with the watcher stopped: fix the build
     and run it again. While the world runs, `yarn check:packs` only checks that the packs compile.
   - `flake.nix`, `flake.lock`: stop the session and start again; Chromium restarts, so `list_pages` again.
   - Without `start-dev`: `yarn build:code`, then `navigate_page` with `type: reload, ignoreCache: true`. Packs need the
     world in Setup: ask the user, return to Setup, run `yarn build:packs`, relaunch the world as in step 1.
3. **Wait for ready** at the start of every script that follows a reload you did not make with `start-dev reload`:

   ```js
   for (let i = 0; i < 60 && !game.ready; i++) await new Promise((r) => setTimeout(r, 500));
   ```

4. **Drive the UI** with DOM clicks inside the sheet, the same path a user takes:

   ```js
   const actor = game.actors.getName('A'); // unlinked token: canvas.scene.tokens.get(id).actor
   await actor.sheet.render(true);
   actor.sheet.changeTab('effects', 'primary');
   actor.sheet.element.querySelector('[data-action=addEffect]').click();
   await new Promise((r) => setTimeout(r, 1000)); // let the update and re-render land
   ```

   Fill a form by setting input values, then click its `button[type=submit]`. Other input paths:
   - A right-click action (`buttons: [0, 2]`) fires on `auxclick`:
     `el.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }))`. A `contextmenu` event does nothing.
   - A value set from a script and then blurred fires no `change`. For Enter, Tab or blur behaviour, focus the field
     in `evaluate_script`, then type with `type_text` (its `submitKey`) or `press_key`.
   - Token HUD: `canvas.tokens.hud.bind(token.object)`, then set `input[name=bar1]` and fire `change` on it.
   - Chat card buttons: post the card (`await ui.chat.processMessage('/hp 5')`), select the target token
     (`token.object.control({ releaseOthers: true })`), then click the button inside
     ``ui.chat.element.querySelector(`[data-message-id="${message.id}"]`)``.
   - Compendium journal page: `(await game.packs.get('oq.oq-system-documentation').getDocument(id)).sheet.render(true,
     { pageId })`. Clicking an `a.content-link` opens its document.
   - Drag a link onto a sheet: `const dt = new DataTransfer()`, fire `dragstart` (with `dataTransfer: dt`) on the
     `a.content-link`, then `drop` on the sheet's `.window-content` with the same `dt`. Check the new item's
     `_stats.compendiumSource`.

   Remove only what your scripts created, by the IDs they returned. The world holds the user's and other tickets'
   fixtures, such as encounters in `game.combats` and tokens on the active scene.
5. **Verify** each step:
   - Prepared values (`actor.system...`) and stored data (`actor.toObject()`). To prove "no stored field changes",
     save a baseline in `localStorage` (page state is lost on reload) and compare after each reload.
   - What the server stored, when a data model's `migrateData` converts on load and so `toObject()` cannot tell:
     `await new Promise((r) => game.socket.emit('modifyDocument', { type: 'Actor', action: 'get', operation: { query:
     {}, pack } }, r))` returns the raw sources in `.result` (omit `pack` for world documents).
   - `take_screenshot` with `format: 'jpeg', quality: 70` and without `filePath`, then `Read` the returned path: a
     1400×900 JPEG is about 110 KB, the same PNG 1.4 MB. Before the first one, set a small viewport with `emulate`
     (`viewport: '1400x900x1'`): the full window returns images of about 2500×2000 px.
     Call `emulate` without `viewport` when the QA is done, to give the user their window back. To show a tooltip
     first: `game.tooltip.activate(element)`. Shoot every sheet type a changed template appears on, one at a time
     and unobstructed: a layout bug hidden behind an overlapping window goes unseen. Fill one row with a long name and
     several values of whatever can repeat; short data hides clipping.
   - Every control of a form the change touches, not only the ones the scenario needs: set each `select`/`input`
     and fire `change` on it while a `window` `error` listener records exceptions. Core listeners that throw on a
     change (see `foundry-dev-docs/foundry-14-notes.md`, Active Effects) leave no console warning and no visible trace.
   - `list_console_messages` with `types: ["error", "warn"]`: none expected. Errors logged at startup or during a
     reload are also in the `start-dev` log: `grep -F '[browser]' "$LOG"` (trimmed to 12 lines; warnings are not
     printed).
6. **Record** the result in the ticket's `## Comments`: date, Foundry version, world, client (GM or player), each
   scenario with its observed values, and anything not checked.

## Recipe: Apply effect conflict review

After step 3, use the GM tab in `oq-dev`. Read [tools/qa-apply-effect.js](../../../tools/qa-apply-effect.js)
and pass the entire file as the `function` argument of Chrome DevTools `evaluate_script` with that tab's `pageId`.
This works even when the browser server cannot read the checkout through `sourcePath`.

Expect five entries in `passed`. The script opens two synthetic cards in one GM session to simulate a new duplicate,
keeps Protection at 4 AP, edits a marked effect's duration during review, ends Fanaticism and checks its receipt,
then replaces Protection after an unrelated removal and checks for 5 AP. It posts nothing to chat and closes its
dialogs and deletes its temporary actor on success or failure. Check separate clients manually for permission changes.

## Recipe: character and NPC, linked and unlinked

For acceptance rows that ask for every combination, pass the entire file
[tools/qa-fixtures-create.js](../../../tools/qa-fixtures-create.js) as the `function` argument. It requires a ready
Foundry 14 GM session in `oq-dev` using the `oq` system and creates a scene with a linked and an unlinked character
and NPC (two tokens of each unlinked actor) and an active encounter with all six tokens, views the scene and returns
the IDs. They stay in `localStorage['oq-qa-fixtures:oq-dev:oq']`, bound to that world and system, across reloads; loop
over `tokens` so that every step runs on every combination. When done, pass
[tools/qa-fixtures-remove.js](../../../tools/qa-fixtures-remove.js): it removes only the recorded fixtures and returns
`Removed`. If cleanup or restoring the previous scene or combat fails, it throws with the unfinished state
recorded; reload and run it again to retry.

## Recipe: is it the branch?

To tell a regression from behaviour that was there before, run one probe on both builds, unchanged:

1. Run it on the branch's build. Have it return a marker of the branch, such as
   `'newMethod' in game.actors.contents[0]`.
2. `node tools/build-ref.mjs master`, then `navigate_page` with `type: reload, ignoreCache: true`. Save no source file
   meanwhile: the watcher would put the branch's code back. Packs stay the branch's.
3. Run the same probe; the marker shows which build answered.
4. `yarn build:code` and reload to restore the branch's code.

## Recipe: build an effect in the editor

The editor's toolbar adds about a hundred `data-action`s, so use these selectors rather than listing them:

1. `[data-action=addEffect]` in the actor's Effects tab or an item's Effects section creates the effect and opens its
   editor (`effect.sheet`). An item effect gets its sheet's role (`thisItem` on weapons).
2. `[data-action=addEffectChange]` adds a change row; the editor re-renders, so query fields again after it.
3. Fields: `name`, `system.sourceName`, `disabled`, and per row `oqChanges.<n>.target`, `oqChanges.<n>.operation`,
   `oqChanges.<n>.value` (a number input, or text for formula targets such as `weaponDamage`). Set each value and fire
   `change`; a target change re-renders the row.
4. `button[type=submit]` saves and closes the editor; check `effect.toObject().system.changes`.

For fixtures the editor is not under test for, `createEmbeddedDocuments('ActiveEffect', [{ name, system: { role,
sourceName, changes: [{ key: '', target, type, value, phase: 'initial' }] } }])` is faster; give `role` only on item effects.

## Recipe: migration QA

Legacy data has to be stored by the old code. While the page still runs the previous build, create the fixtures
(actors, unlinked tokens with deltas, a locked world compendium, an exported JSON kept in `localStorage`); then
`start-dev reload` (or `yarn build:code` and a reload) into the new build, which runs the migration. Under `--watch` the
watcher rebuilds `build/` as soon as the migration is saved, so create the fixtures first, or open no new sheet or
template meanwhile: templates load lazily from the new build. Check what was stored with the raw
`modifyDocument` read above. To test a retry, pass `navigate_page` an `initScript` that waits for `window.Hooks` and
registers a `preUpdateActor` hook returning `false` for one document while `options.diff === false`; answer the
migration's dialog with Retry, then reload without the script.

## Traps

- On a fresh unlinked token named like its actor, effects or items created in one batch appear until reload, then
  disappear (`foundry-dev-docs/foundry-14-notes.md`, Unlinked tokens). Create them one per call, or use the fixtures
  recipe (`docs/foundry-v14-notes.md`, Unlinked tokens).
- "Vision unchanged" passes vacuously where tokens have no vision source, as on the default `oq-dev` scene. Test on a
  temporary scene with `tokenVision: true` and global light, with the viewing token controlled and
  `token.object.vision.active` true. Then break the behaviour on purpose (e.g. restore
  `CONFIG.specialStatusEffects.INVISIBLE`) and see the check fail.
- A player's view: create a temporary user, then `new_page` on `/join` with an `isolatedContext`, so its login does not
  replace the GM's.
- `take_snapshot` on `/game` includes the whole chat log: about 1,400 lines in `oq-dev`. Read state through
  `evaluate_script` instead.
- A reload clears `window`: a helper one script defines there is gone in the next. Define helpers inside each script
  that follows a reload.
- `take_screenshot` with `filePath` writes only inside the MCP's workspace roots; the job tmp directory is outside.
- Core `ActiveEffectConfig` (the system effect editor) closes on submit. Call `effect.sheet.render(true)` again before
  the next interaction; `sheet.form` is `null` while closed.
- An action that submits the form without closing it (add or delete a change row) re-renders the sheet: query inputs
  again afterwards.
- Find an open dialog by class and document, not by a guessed id (ids embed the document, e.g.
  `TemporaryPointsDialog-Actor-<id>-mp`):
  `[...foundry.applications.instances.values()].find((a) => a.constructor.name === 'TemporaryPointsDialog' && a.actor === actor)`.
- After a browser restart, page ids change: call `list_pages` again.
- `resize_page` resizes the user's real browser window, and the window manager overrides the size it asks for (a
  1400×900 request left a 513 px wide page at a new device pixel ratio). Size screenshots with `emulate`, which
  changes only the page's viewport.
