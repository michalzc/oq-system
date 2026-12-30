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

## Repeatable suites

The suites configured in `flake.nix` run through the shared foundry-dev runner against a ready `oq-dev` session:

```sh
start-dev test
# Outside the shell:
nix run .#start-dev -- test
# One suite, listing its passed checks and notes too:
start-dev test --suite=roll-dialog --verbose
```

Plain output is one line per suite, with the failed checks. `--json` is one line of about 20 KB: write it to a file and
read fields from it with a script.

Each suite's header comment says what it covers; keep that description there only. Extend a suite for a change it covers
instead of driving the dialogs by hand:

- `roll-dialog` (`tools/foundry/roll-dialog.mjs`): test, cast and ability dialogs, quick rolls, their cards.
- `condition-sources` (`tools/foundry/condition-sources.mjs`): conditions on the token HUD, the condition sources view,
  its entry points on the sheet and in the tracker.
- `effect` (`tools/foundry/apply-effect.mjs`): applying effect templates from a cast card.
- `effect-editor` (`tools/foundry/effect-editor.mjs`): conditions and Show icon in the effect editor, conditions of an
  applied template, tracker icons.
- `item-passives` (`tools/foundry/item-passives.mjs`): owner passives of items, their states, copies and rows.

If fixture cleanup fails, the report names the leftover actor id. Reload and run `tools/qa-fixtures-remove.js` (fixture
recipe below) to retry; when no fixture record exists, delete the named actor by hand. `--fail-fast` stops before any
later suite writes.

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
     Gamemaster; `list_pages`. Keep the session through review so fixes are verified without a cold start. Stop it
     with TaskStop once `start-dev test` has passed on the final code, review fixes included, and your fixtures are
     gone (the Chromium `ERROR:` lines a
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
   if (actor.type === 'character') actor.sheet.changeTab('effects', 'primary'); // an NPC's are on its first tab
   actor.sheet.element.querySelector('[data-action=addEffect]').click();
   await new Promise((r) => setTimeout(r, 1000)); // let the update and re-render land
   ```

   Fill a form by setting input values, then click its `button[type=submit]`. Other input paths:
   - Shift-click: `el.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`.
   - A right-click action (`buttons: [0, 2]`) fires on `auxclick`:
     `el.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }))`. A `contextmenu` event does nothing.
   - A value set from a script and then blurred fires no `change`. For Enter, Tab or blur behaviour, focus the field
     in `evaluate_script`, then type with `type_text` (its `submitKey`) or `press_key`.
   - Token HUD: `canvas.tokens.hud.bind(token.object)`, then set `input[name=bar1]` and fire `change` on it.
   - Chat card buttons: post the card (`await ui.chat.processMessage('/hp 5')`), select the target token
     (`token.object.control({ releaseOthers: true })`), then click the button inside
     ``ui.chat.element.querySelector(`[data-message-id="${message.id}"]`)``.
   - Compendium pack: `game.packs.get('oq.<name>')`, with the `name` from `packs` in `src/system.yaml`, not its folder
     (`oq.oq-system-spells`).
   - Compendium journal page: `(await game.packs.get('oq.oq-system-documentation').getDocument(id)).sheet.render(true,
     { pageId })`. Clicking an `a.content-link` opens its document.
   - Drag a link onto a sheet: `const dt = new DataTransfer()`, fire `dragstart` (with `dataTransfer: dt`) on the
     `a.content-link`, then `drop` on the sheet's `.window-content` with the same `dt`. Check the new item's
     `_stats.compendiumSource`.

   Name hand-made fixtures after the ticket (`QA OQ-36 caster`), so a leftover shows whose it is. Remove only what your
   scripts created, by the IDs they returned. The world holds the user's and other tickets'
   fixtures, such as encounters in `game.combats` and tokens on the active scene.
5. **Verify** each step:
   - Prepared values (`actor.system...`) and stored data (`actor.toObject()`). To prove "no stored field changes",
     save a baseline in `localStorage` (page state is lost on reload) and compare after each reload.
   - On an unlinked token, reload before the action, not only after it: act on documents the page loaded, then write to
     the token's actor (rename it) and check that the action's result is still there. Core builds the actor differently
     on a load, so documents created since the last one can hide a lost change (`docs/foundry-v14-notes.md`, Unlinked
     tokens). In a suite, `unlinkSources` (`tools/foundry/unlinked-tokens.mjs`) puts a token's items in that state.
   - What the server stored, when a data model's `migrateData` converts on load and so `toObject()` cannot tell:
     `await new Promise((r) => game.socket.emit('modifyDocument', { type: 'Actor', action: 'get', operation: { query:
     {}, pack } }, r))` returns the raw sources in `.result` (omit `pack` for world documents).
   - Layout, before the first screenshot: in one script, list the changed elements that overflow (`scrollHeight >
     offsetHeight` or `scrollWidth > offsetWidth`) or squeeze their text into a column a letter wide
     (`squeezedText` in `tools/foundry/layout.mjs`), with long names in them, on every sheet type they appear on. The
     right column of the NPC sheet is the narrowest place an actor's rows are shown.
   - `take_screenshot` with `format: 'jpeg', quality: 70` and without `filePath`, then `Read` the returned path: a
     1400×900 JPEG is about 110 KB, the same PNG 1.4 MB. Before the first one, set a small viewport with `emulate`
     (`viewport: '1400x900x1'`): the full window returns images of about 2500×2000 px.
     Call `emulate` without `viewport` when the QA is done, to give the user their window back. To show a tooltip
     first: `game.tooltip.activate(element)`. Shoot every sheet type a changed template appears on, one at a time
     and unobstructed: a layout bug hidden behind an overlapping window goes unseen. Fill one row with a long name and
     several values of whatever can repeat; short data hides clipping.
   - Each dialog the change touches, at `viewport: '1366x768x1'` in its tallest state (long rules text, every choice
     ticked): its buttons are on the screen and its content scrolls to the end.
   - Every control of a form the change touches, not only the ones the scenario needs: set each `select`/`input`
     and fire `change` on it while a `window` `error` listener records exceptions. Core listeners that throw on a
     change (see `foundry-dev-docs/foundry-14-notes.md`, Active Effects) leave no console warning and no visible trace.
   - Each recipe the change adds or edits in `docs/packs/`: follow its steps as written and check that every result it
     states appears.
   - `list_console_messages` with `types: ["error", "warn"]`: none expected. Errors logged at startup or during a
     reload are also in the `start-dev` log: `grep -F '[browser]' "$LOG"` (trimmed to 12 lines; warnings are not
     printed).
6. **Record** the result in the ticket's `## Comments`: date, Foundry version, world, client (GM or player), each
   scenario with its observed values, and anything not checked.

## Recipe: character and NPC, linked and unlinked

For acceptance rows that ask for every combination, pass the entire file
[tools/qa-fixtures-create.js](../../../tools/qa-fixtures-create.js) as the `function` argument. It requires a ready
Foundry 14 GM session in `oq-dev` using the `oq` system and creates a scene with a linked and an unlinked character and
NPC (two tokens of each unlinked actor), all with characteristics of 12 and full HP and MP, and an active encounter with
all six tokens, views the scene and returns the IDs. They stay in `localStorage['oq-qa-fixtures:oq-dev:oq']`, bound to
that world and system, across reloads; loop over `tokens` so that every step runs on every combination. When done, pass
[tools/qa-fixtures-remove.js](../../../tools/qa-fixtures-remove.js): it removes only the recorded fixtures and returns
`Removed`. If cleanup or restoring the previous scene or combat fails, it throws with the unfinished state recorded;
reload and run it again to retry.

## Recipe: several reloads or two clients

For a sequence with a reload between steps, or a GM and a player at once, write a throwaway Node script in the
scratchpad over [tools/qa-clients.mjs](../../../tools/qa-clients.mjs) (import it by absolute path) instead of one MCP
call per step:

```js
const gm = await gmClient(); // the start-dev tab
let player;
try {
  const ids = await createFixtures(gm); // the recipe above, with its scene viewed
  player = await joinSecondClient(gm, { name: 'QA OQ-36 player' }); // a temporary user in its own browser context
  const actorId = ids.actors[0]; // the linked character
  await gm.run(async (id) => game.actors.get(id).update({ name: 'QA renamed' }), actorId); // one JSON argument
  await Promise.all([gm.reload(), player.reload()]); // resolves when the world is ready, on the active scene
  await gm.viewScene(ids.scene); // a reload returns to the active scene
  // Return plain data, never documents.
  console.log(await player.run((id) => game.actors.get(id).name, actorId), gm.problems(), player.problems());
} finally {
  await player?.leave(); // also deletes the user
  await removeFixtures(gm);
  gm.close();
}
```

## Recipe: build an effect in the editor

The editor's toolbar adds about a hundred `data-action`s, so use these selectors rather than listing them:

1. `[data-action=addEffect]` in the actor's Effects tab or an item's Effects section creates the effect and opens its
   editor (`effect.sheet`). An item sheet has one button per role it
   offers: pick by `[data-role=…]` (`thisItem`, `ownerWhileActive`, `applyToRecipient`).
2. `[data-action=addEffectChange]` adds a change row; the editor re-renders, so query fields again after it.
3. Fields: `name`, `system.sourceName` (not on passives), `system.eligibleStates` (passives of items with states: a
   `multi-checkbox`), `disabled`, `showIcon` (a select), `statuses` (the conditions: checkboxes sharing that name, so
   pick one by its `value`, such as `[name=statuses][value=prone]`), and per row `oqChanges.<n>.target`,
   `oqChanges.<n>.operation`, `oqChanges.<n>.value` (a number input, or text for formula targets such as
   `weaponDamage`). Set each value and fire `change`; a target change re-renders the row. `thisItem` effects have
   neither `showIcon` nor `statuses`, templates no `showIcon`. A stored status outside the palette has a trash button,
   `[data-action=removeStoredStatus][data-status=…]`, which saves the form and re-renders it.
4. `button[type=submit]` saves and closes the editor; check `effect.toObject().system.changes`.

For fixtures the editor is not under test for, `createEmbeddedDocuments('ActiveEffect', [{ name, system: { role,
sourceName, changes: [{ key: '', target, type, value, phase: 'initial' }] } }])` is faster; give `role` only on item
effects.

## More recipes

- [Migration QA](recipes/migration.md): a change to `src/module/migration/`, which needs data stored by the old code.
- [Is it the branch?](recipes/is-it-the-branch.md): telling a regression from behaviour `master` already had.
- [Apply effect conflict review](recipes/apply-effect-conflicts.md): a change to repeat, replace or end decisions in the
  Apply dialog.

## Traps

- In the Apply effect dialog, Apply stays disabled until a recipient is ticked.

- On a fresh unlinked token named like its actor, effects or items created in one batch appear until reload, then
  disappear (`foundry-dev-docs/foundry-14-notes.md`, Unlinked tokens). Create them one per call, or use the fixtures
  recipe (`docs/foundry-v14-notes.md`, Unlinked tokens).
- Give a fixture weapon a `correspondingSkill` the actor has: the NPC sheet, and the character's Combat tab, list
  weapons only under their skill.
- Documents created in one batch come back, and sit in their collection, in any order. Look them up by name, and sort
  before comparing lists.
- "Vision unchanged" passes vacuously where tokens have no vision source, as on the default `oq-dev` scene. Test on a
  temporary scene with `tokenVision: true` and global light, with the viewing token controlled and
  `token.object.vision.active` true. Then break the behaviour on purpose (e.g. restore
  `CONFIG.specialStatusEffects.INVISIBLE`) and see the check fail.
- A player's view: create a temporary user, then `new_page` on `/join` with an `isolatedContext`, so its login does not
  replace the GM's. From a script, `joinSecondClient` does both (Recipe: several reloads or two clients).
- `take_snapshot` on `/game` includes the whole chat log: about 1,400 lines in `oq-dev`. Read state through
  `evaluate_script` instead.
- A reload clears `window`: a helper one script defines there is gone in the next. Define helpers inside each script
  that follows a reload.
- `take_screenshot` with `filePath` writes only inside the MCP's workspace roots; the job tmp directory is outside.
- Core `ActiveEffectConfig` (the system effect editor) closes on submit. Call `effect.sheet.render(true)` again before
  the next interaction; `sheet.form` is `null` while closed.
- An action that submits the form without closing it (add or delete a change row, remove a stored status) re-renders
  the sheet: query inputs again afterwards.
- Find an open dialog by class and document, not by a guessed id (ids embed the document, e.g.
  `TemporaryPointsDialog-Actor-<id>-mp`):

  ```js
  [...foundry.applications.instances.values()].find(
    (app) => app.constructor.name === 'TemporaryPointsDialog' && app.actor === actor,
  );
  ```

- After a browser restart, page ids change: call `list_pages` again.
- `resize_page` resizes the user's real browser window, and the window manager overrides the size it asks for (a
  1400×900 request left a 513 px wide page at a new device pixel ratio). Size screenshots with `emulate`, which
  changes only the page's viewport.
