# Migration QA

Legacy data has to be stored by the old code. While the page still runs the previous build, create the fixtures
(actors, unlinked tokens with deltas, a locked world compendium, an exported JSON kept in `localStorage`); then
`start-dev reload` (or, without `--watch`, `yarn build:code` and a reload) into the new build, which runs the migration.
Under `--watch` the watcher rebuilds `build/` as soon as the migration is saved, so create the fixtures first, or open
no new sheet or template meanwhile: templates load lazily from the new build. Check what was stored with the raw
`modifyDocument` read above. To test a retry, pass `navigate_page` an `initScript` that waits for `window.Hooks` and
registers a `preUpdateActor` hook returning `false` for one document while `options.diff === false`; answer the
migration's dialog with Retry, then reload without the script.
