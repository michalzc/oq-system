# Is it the branch?

To tell a regression from behaviour that was there before, run one probe on both builds, unchanged:

1. Run it on the branch's build. Have it return a marker of the branch, such as
   `'newMethod' in game.actors.contents[0]`.
2. `node tools/build-ref.mjs master`, then `navigate_page` with `type: reload, ignoreCache: true`. Save no source file
   meanwhile: the watcher would put the branch's code back. Packs stay the branch's.
3. Run the same probe; the marker shows which build answered.
4. Restore the branch's code: `yarn build:code` and reload. Under `--watch` that build is refused:
   run `touch src/module/oq.js`, then `start-dev reload`.
