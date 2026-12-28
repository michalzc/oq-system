# Shared tooling

Where the cross-project development-tooling patterns live, so a workspace tooling ticket starts from the reference
implementation instead of rediscovering it. The workspace review is the source of truth for which project owns which
change and which cross-project blockers apply; the sibling checkouts below are the working examples. Sibling paths are
local-only conveniences — they exist beside this checkout (`../`), not in CI — and may have uncommitted changes, so
treat them as patterns to adapt, never copy blindly.

## Start here

- Shared, verified Foundry 14 behaviour: `foundry-dev-docs/foundry-14-notes.md` (linked from the revision pinned in
  `flake.lock`); `docs/foundry-v14-notes.md` keeps OpenQuest-specific exceptions and workarounds.
- The workspace review (the milestone's `doc-1` and its waves): from this repo run
  `(cd ../foundry-projects-workspace && backlog doc view doc-1 --project .)`. Its "Pack diagnostics and build checks",
  "Vite watch experiment and extraction boundary" and "Direct transfers between systems" sections name the source and
  target files for each transfer.

## Reference implementations

| Concern | Where |
| --- | --- |
| Isolated build verification (temp output, manifest paths, symlink/escape safety, cleanup) | `foundry-dev/docs/examples/verify-build.mjs` and `foundry-dev/tools/verify-build.test.mjs` |
| Vite watch tests (create/rename/delete/atomic replacement/failed-build recovery) and the fixed `systemMeta` plugin | `flexible-d6/tools/vite-plugin-system-meta.mjs`, `flexible-d6/tools/vite-plugin-system-meta.test.mjs`, `flexible-d6/tools/script-fixture.mjs` |
| Manifest id, settings/sheet namespace and template/partial checks | `flexible-d6/tools/system-id.test.mjs`, `ewhen08x/tools/system-id.test.mjs` |
| Release/package metadata checks | `ewhen08x/tools/package-metadata.test.mjs` |
| One-command project check with temp-dir builds and `finally` cleanup | `mythras-ng/scripts/check.mjs` |

## Already adopted here

OQ owns `tools/verify-build.mjs`, `tools/system-references.mjs`, `tools/compile-packs.mjs` and
`tools/vite-plugin-system-meta.mjs`; their tests are the in-repo reference for this system. When a later transfer
changes one, update both the tool and its test, and keep `yarn verify:build` (wired into `.github/workflows/check.yml`
and `release.yml`) passing.
