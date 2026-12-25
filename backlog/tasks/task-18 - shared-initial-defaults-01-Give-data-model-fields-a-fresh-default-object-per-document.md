---
id: TASK-18
title: >-
  shared-initial-defaults 01: Give data model fields a fresh default object per
  document
status: Done
assignee: []
created_date: '2026-12-25T01:32:39Z'
updated_date: '2026-12-25T01:35:19Z'
field_updated_at:
  status: '2026-12-25T01:35:19.932Z'
  content: '2026-12-25T01:35:19.932Z'
labels: []
dependencies: []
ordinal: 18000
workflow_history:
  - at: '2026-12-25T01:32:40Z'
    status: To Do
  - at: '2026-12-25T01:35:19Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** Data model fields whose `initial` is a plain array or object share that one object between every
document that receives the default, because `DataField#getInitialValue` (`common/data/fields.mjs:264`) returns a
non-function `initial` by reference (see `docs/foundry-v14-notes.md`, "Data model fields and migration"). Any code that
changes such a value in place, rather than replacing it, then leaks the change into documents created later. Res1
ticket 01 hit this with the HP pool list (fixed in `04b879b` with `initial: () => []`).

Remaining fields with a plain default, found while reviewing Res1 ticket 01:

- `personal.money`: `ObjectField`, `initial: {}` (character data model, `src/module/dataModel/data-models-actor.js`).
- `traits`: `ArrayField`, `initial: []`, in the weapon, equipment, spell and special ability data models
  (`src/module/dataModel/data-models-item.js`).

Not yet confirmed as a live bug: first check whether anything mutates these values in place (the money service,
trait editing on item sheets, `_preCreate`/`updateSource` paths, macros in `src/packs/`). Either way the fix is cheap
and removes the trap: switch each to a factory (`initial: () => ({})`, `initial: () => []`).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each field listed above uses a factory `initial`; no data model field in `src/module/dataModel/` has a plain array or object `initial`.
- [x] #2 Manual: create a character, change its money; create a second character: it starts with empty money. Same for an item's traits.
- [x] #3 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:19Z

---

### 2026-11-26 resolution

Not confirmed as a live bug: rather than audit every in-place mutation path, the trap is closed for good.

- `eslint.config.mjs` rejects a plain array or object `initial` in `src/module/dataModel/` (`no-restricted-syntax`),
  so `yarn lint`, the pre-commit hook and CI catch the next one.
- `personal.money` (`initial: () => ({})`) and the four `traits` fields (`initial: () => []`) now use factories.
- Checked in `oq-dev` (Foundry 14.370, GM): after mutating one new document's `money` and `traits` source in place,
  the next new character and weapon, equipment, spell and special ability start with `{}` / `[]` and do not share the
  object; creating a character, setting its money and creating another leaves the second with `{}`. No errors.

---
<!-- COMMENTS:END -->
