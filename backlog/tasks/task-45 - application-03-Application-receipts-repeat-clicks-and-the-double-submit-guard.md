---
id: TASK-45
title: >-
  application 03: Application receipts, repeat clicks and the double-submit
  guard
status: Done
assignee: []
created_date: '2026-12-25T01:33:27Z'
updated_date: '2026-12-25T01:35:24Z'
field_updated_at:
  status: '2026-12-25T01:35:24.603Z'
  content: '2026-12-25T01:35:24.603Z'
labels:
  - chunk:App1
milestone: m-4
dependencies:
  - TASK-44
documentation:
  - doc-16
ordinal: 45000
workflow_history:
  - at: '2026-12-25T01:33:28Z'
    status: To Do
  - at: '2026-12-25T01:35:24Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** The ally's owner applies Protection 3 and then clicks Apply effect on the same card again. The dialog
shows the earlier application from this card and the current state of its effect (active, disabled, ended). Confirming
without ticking **new application** keeps the existing one: AP stays 5, no second effect, no duration refresh. A
double-click on confirm, or two simultaneous submissions, creates one effect and one receipt. Deleting the applied
effect and reopening the card, as the ally's owner without rights to edit the caster's message, shows that the
application ended; applying again needs the explicit tick. Third and last slice of chunk **App1**; see the
spec (doc-16), section "Application workflow" (Repeat, Write, Application receipt), and user stories 19–22, 84.

Each confirmation has an application id. The applied effect's id is derived deterministically from the application id
and the recipient, so a resubmission or retry of an already-written recipient can't create a second effect and reports
the existing one as applied. The confirm control is disabled while writing. The recipient actor's system data gains
**application receipts**: application id, card message id, template key, source name, applied effect id, confirmed time
and, once ended, the end time. Deleting the applied effect marks its receipt ended. Receipts never recreate effects.
Before writing code, confirm in the v14 sources that an embedded effect can be created with a caller-supplied id on
world actors and on unlinked token actors.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A confirmed application writes the applied effect, then the receipt, on the recipient (world actor or unlinked token actor); nothing is written to the caster's message.
- [x] #2 The dialog shows earlier receipts for this card with the current state of their effect; applying again needs a per-recipient "new application" tick, and unticked the recipient is kept as is.
- [x] #3 Applied effect ids derive from application id and recipient; double submission yields one effect and one receipt.
- [x] #4 Deleting an applied effect marks its receipt ended with the end time.
- [x] #5 Duplicating, exporting and importing an actor keeps its receipts, which refer only to the copy's own effects.
- [x] #6 Applied-effects module tests: repeat detection from receipts, the new-application requirement, deterministic effect ids and outcomes for an already-written recipient.
- [x] #7 The Magic documentation page explains receipts and repeat applications.
- [x] #8 Manual: the spec's App1 rows "Click again; keep", "Double-click confirm on a new application" and "Delete the applied effect; reopen the card as ally owner" pass, with reloads, on linked and unlinked tokens.
- [x] #9 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:24Z

---

### 2026-11-27: v14 check, caller-supplied ids

`keepId` is honoured by the server (`common/abstract/document.mjs:481` only strips `_id` client-side for
`fromSource`-style construction). An embedded create on a token actor is rerouted to the token's ActorDelta with the
same operation (`client/data/client-backend.mjs` `#adjustActorDeltaRequest`), so the id is kept there too. Confirmed in
the world: two parallel `createEmbeddedDocuments('ActiveEffect', [{_id}], {keepId: true})` on a world actor and on an
unlinked token actor each created one effect with the given id; the second was rejected ("The _id [...] already exists
within the parent collection: Actor/ActorDelta").

---

created: 2026-12-25T01:35:24Z

---

### 2026-11-27: implementation notes

- One open dialog is one confirmation: `applicationId` is drawn when the dialog opens. Effect ids come from
  `appliedEffectId(applicationId, recipientKey, templateIndex)` (FNV-1a based, 16 letters/digits). The confirm handler
  also ignores submissions while one is writing and disables the button.
- Write order: effects (`keepId: true`), then receipts. A failed create is followed by `writeOutcome`, which reports
  applied when every planned id exists (an earlier submission wrote them), and failed otherwise.
- Receipts: `system.applicationReceipts` on characters and NPCs (`applicationId`, `messageId`, `templateKey`,
  `sourceName`, `effectId`, `confirmedTime` in world time, `endedTime`). `withReceipts` adds each once.
- `OQActiveEffect#_onDelete` marks the receipt ended on the deleting user's client (`endReceipts`), skipped when the
  whole actor is gone.
- `applicationPlan` decides per recipient: `apply`, `keep` (earlier receipts from this card, "new application"
  unticked) or `alreadyApplied` (this confirmation's receipt exists). States: active, disabled, expired (core
  `duration.expired`, for Clk1), ended (receipt ended or effect gone).

---

created: 2026-12-25T01:35:24Z

---

### 2026-11-27: manual QA

Foundry 14.370, world `oq-dev`; GM client and player Edek (owns "QA App1 Ally", not the GM's card:
`canUserModify(update)` false). Card: Protection 3 from "QA App1 PC".

- Apply to ally: AP 2 → 5, effect id derived (`w1K3iPMZ4re74zYr`), one receipt.
- Click again; keep: dialog lists "Applied from this card before: ... active" with an unticked New application;
  Apply → "QA App1 Ally keeps its earlier application; nothing was applied.", AP 5, one effect, one receipt.
- Double-click confirm on a new application (two clicks plus a `requestSubmit`): AP 8, one new effect, one new
  receipt.
- Delete the applied effect; reopen the card as ally owner: Edek deleted it from the ally's Effects list; its receipt
  got `endedTime`; reopening listed it "ended" and the other "active"; Apply unticked wrote nothing. After deleting the
  other too, both "ended"; ticking New application applied again (AP 5, a third receipt, open).
- Reload: AP 5, receipts ended, ended, open.
- Unlinked NPC token: apply, then click again shows the earlier application "active"; unticked keeps it. Receipt and
  effect on the token actor; base actor has none.
- Duplicate the ally (`Actor.create(ally.toObject())`): same effect ids, receipts refer to the copy's own effect;
  deleting the copy's effect ended only the copy's receipt. Export/import (`toCompendium` → `importFromJSON`) kept
  the effects and receipts.
- No console errors on either client.

Not checked: two different users confirming at once from their own dialogs (two confirmations by design, each
needing the tick once the other's receipt exists).

---

created: 2026-12-25T01:35:24Z

---

### 2026-11-27: review fixes

From `/code-review master` (standards and spec reviewers):

- Receipts are stored by applied effect id (`TypedObjectField`, keys validated as document ids) instead of an array,
  so a write adds only its own keys and ending a receipt writes one `endedTime` path: concurrent applications or
  deletions on one recipient can no longer drop each other's receipts. Pure helpers: `applicationReceipts`,
  `receiptsToAdd`, `endedReceiptTime` (replacing `withReceipts`/`endReceipts`). The field was never released, so no
  migration; the dev world's array data cleaned to `{}` on load.
- "Two simultaneous submissions" means two submissions of one confirmation (spec, Application workflow: "a double
  submission or a retry of an already-written recipient"). Two users confirming from their own dialogs are two
  confirmations; the second sees the first's receipt only if it opens later. Revalidation before write is App2's.
- The Magic page no longer lists "expired" among receipt states: applied effects can't expire before Clk1, which
  makes the existing `expired` state reachable.

Re-checked in the world after the change: apply (keyed receipt), double-click on a new application (one effect, one
receipt), delete (only that receipt ended), reopen (ended + active), no console errors.

---
<!-- COMMENTS:END -->
