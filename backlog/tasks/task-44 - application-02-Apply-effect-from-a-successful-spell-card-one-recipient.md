---
id: TASK-44
title: 'application 02: Apply effect from a successful spell card (one recipient)'
status: Done
assignee: []
created_date: '2026-12-25T01:33:25Z'
updated_date: '2026-12-25T01:35:24Z'
field_updated_at:
  status: '2026-12-25T01:35:24.430Z'
  content: '2026-12-25T01:35:24.430Z'
labels:
  - chunk:App1
milestone: m-4
dependencies:
  - TASK-43
documentation:
  - doc-16
ordinal: 44000
workflow_history:
  - at: '2026-12-25T01:33:27Z'
    status: To Do
  - at: '2026-12-25T01:35:24Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**What to build:** A caster succeeds at Protection 3. The chat card shows **Apply effect**. The ally's owner (or the
GM) targets the ally's token, clicks it, and a review dialog opens prefilled with that target and an explicit **Self**
choice. It shows the recipient, the recorded magnitude, the resulting changes (+3 AP), rules text and the proposed start
and deadline. Confirming gives the ally one applied effect "Protection" from that caster, and AP goes from 2 to 5.
Applying never rolls or charges MP. Editing or deleting the caster's spell afterwards changes neither the card nor what
it applies. A caster who doesn't own the ally sees the ally listed as needing its owner or the GM. Second slice of
chunk **App1**; see the spec (doc-16), sections "Historical cast snapshot", "Pure applied-effects module",
"Application workflow" and "Representative content", and user stories 7–18, 23–25.

When a rolled spell test succeeds (success or critical) and the spell has templates, the card's author writes a
structured **cast snapshot** into the message's system flags at creation: format version, source name, item identity,
item type and spell type, speaker actor and token (for Self), magnitude, test outcome and, per template, key, name,
icon, rules text, resolved changes, resolved duration. Apply effect reads only the snapshot; rendered HTML is never
parsed. The review dialog is an ApplicationV2 dialog in the light parchment theme and a thin caller of the pure module.
The applied effect is an actor-owned effect carrying the resolved changes, rules text, icon, source name and identity,
template key, card message id, application id and recorded duration with its confirmed start. This slice records and
shows the duration but writes no core duration fields, so applied effects don't expire yet (Clk1). Before writing code,
check in the v14 sources how message content visibility works for whispered and blind cards (read the v14 notes doc
first).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Successful rolled spell cards with templates store a cast snapshot in system flags and show Apply effect; failed and fumbled cards and spells without templates keep today's card.
- [x] #2 Apply effect is offered only to users who can read the card's content (whisper and blind respected).
- [x] #3 The dialog prefills the recipient from the user's targeted token and offers Self (the snapshot's speaker). Only a GM or the recipient actor's owner can confirm; other recipients are listed as needing their owner or a GM and can't be selected. Owning the caster or authoring the card grants nothing.
- [x] #4 The dialog shows recipient, recorded magnitude, resolved changes, rules text and proposed start and deadline; cancel changes nothing.
- [x] #5 Confirming creates one applied effect with the recorded values and source name; it survives edit, transfer and deletion of the originating spell. The card shows the recorded source name when the source is gone.
- [x] #6 Applying never rolls, never charges MP and never re-reads the live spell.
- [x] #7 Pre-v0.9 cards offer no Apply effect and are unchanged. A v0.9 card whose snapshot fails validation shows Apply effect disabled with an explanation and a pointer to the manual recipe.
- [x] #8 The SRD Protection spell ships with its template in the pack source (per-magnitude +1 AP, ten-minute world-time duration); the coverage inventory row for Protection is updated once the inventory exists. (No inventory yet: content 01 creates it.)
- [x] #9 Applied-effects module tests: snapshot validation (unknown version, missing fields); recipient resolution of one targeted token and of Self from a speaker token; permission (GM, recipient owner, caster-only user); proposed start and deadline for world-time and round durations.
- [x] #10 The Magic documentation page explains Apply effect, the review dialog and permissions, with the manual recipe for cards without a snapshot.
- [x] #11 Manual: the spec's App1 rows "Edit or delete the caster's spell; ally owner applies", "Caster clicks Apply effect", "Protection cast failed", "Pre-v0.9 spell card" and "Blind cast card" pass, on a character and an NPC recipient, linked and unlinked token, with reloads.
- [x] #12 `yarn test`, `yarn lint` and `yarn build` pass.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-12-25T01:35:24Z

---

### 2026-11-27: implementation notes

- v14 visibility: `ChatMessage#isContentVisible` (`client/documents/chat-message.mjs:70`) is false for a blind card's
  non-GM author and for whispered cards to non-recipients. The button is added in `renderChatMessageHTML` only when it
  is true (`chat-handlers/apply-effect-from-chat.js`), so the card's stored HTML holds no button and each client
  decides for itself.
- Snapshot in `flags.oq.castSnapshot`, written by `OQSpell#castSnapshot` through `postTestRoll`'s new `systemFlags`
  argument. Only enabled templates are recorded. Speaker: base actor UUID plus the speaker token's UUID (for Self).
- Pure additions to `utils/applied-effects.js`: `castSnapshot`, `validateSnapshot`, `recipientKey`,
  `recipientChoices`, `proposedTiming`, `appliedEffectData`. The dialog (`application/apply-effect-dialog.js`) is a
  thin caller; it re-checks `game.user.isGM || actor.isOwner` on the resolved actor before writing.
- Applied effect: `system.applied` (template key, source name/UUID/type, message id, application id, magnitude,
  duration, start). Core duration fields stay empty (Clk1). Source shown as "Protection, cast by <caster>".
- Round durations start in the viewed combat's current round and end at the start of round + amount; outside combat
  they have no deadline and the dialog warns. The declaration rule and the GM elapsed field are Clk1's.
- `test/test-spell-casting.js` spell stubs gain `effects: []`; new tests record the snapshot of a successful cast and
  nothing for a failed one or a disabled template.

---

created: 2026-12-25T01:35:24Z

---

### 2026-11-27: manual QA

Foundry 14.370, world `oq-dev`. GM client, plus player Edek in an isolated browser context. Caster "QA App1 PC"
(Protection with a hand-built template, +1 AP per magnitude, 10 minutes), ally "QA App1 Ally" (character, AP 2,
linked token), "QA App1 NPC" (NPC, unlinked token).

- Protection 3 succeeded (forced 10): MP 13 → 10, card shows Apply effect, snapshot +3 AP, 10 minutes.
- Edit or delete the caster's spell; ally owner applies: spell set to magnitude 1 and its template to +9; GM targeted
  the ally, dialog prefilled "QA App1 Ally (Targeted)" and offered "QA App1 PC (Self)", showed Armour points +3,
  10 minutes, start and end 10 minutes later. Confirm: ally AP 2 → 5, one effect "Protection", source "Protection,
  cast by QA App1 PC", caster MP still 10, no chat message. Spell deleted, reload: AP 5, card unchanged, the card still
  applies (Self, after releasing targets: Confirm disabled until a recipient is picked; PC AP 0 → 3).
- NPC on an unlinked token: token actor AP 0 → 3, one effect; base actor no effect, AP 0.
- Caster clicks Apply effect (Edek owns the PC only): ally listed "Needs its owner or a GM", radio disabled, Confirm
  disabled; a forced submit for the ally was refused with the notification and wrote nothing. After the GM gave Edek
  the ally, Edek applied from the same card: AP 5 → 8 (a second Protection: repeats are ticket 03, duplicates App2).
- Protection cast failed (80) and fumbled (99): no snapshot, no Apply effect.
- Pre-v0.9 spell card: no Apply effect, card unchanged.
- Blind cast card cast by Edek: Edek sees no Apply effect (`isContentVisible` false); the GM sees it.
- A card with snapshot version 99: Apply effect disabled with the explanation and the manual-recipe pointer.
- No console errors on either client.

Not checked in a running world: the SRD Protection template from the pack (needs `yarn build:packs` with the world
closed; `yarn check:packs` compiles it). Whispered (not blind) cards rely on the same `isContentVisible`.

---

created: 2026-12-25T01:35:24Z

---

### 2026-11-27: review fixes

- Self: the snapshot records the caster's own actor UUID (a token actor's names its token) instead of the base
  actor's, so a caster whose unlinked token is gone offers no Self rather than falling back to the base actor.
  Checked in the world with a card whose unlinked speaker token was deleted: no recipients.
- `validateSnapshot` also requires a finite amount for rounds and world time, and a known unit for world time.
  Confirm notifies when the snapshot is invalid instead of returning silently.
- The dialog builds token candidates in one place (`tokenCandidate`).
- Kept as designed: disabled templates are left out of new casts (documented on the Magic page), and an open dialog
  for a card is brought to the front rather than replaced, keeping its one confirmation id.

---
<!-- COMMENTS:END -->
