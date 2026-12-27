// Browser suite for `start-dev test` in oq-dev: creates a disposable actor with armour, applies Protection through
// the cast card's Apply effect button and dialog, checks the AP change, and removes the fixture even after a failure.
// Its fixture id is kept in the QA fixture record until deletion succeeds, so a failed cleanup can be retried after a
// reload with tools/qa-fixtures-remove.js. The shared runner compares the world before and after.
import { castSnapshot } from '../../src/module/utils/applied-effects.js';

const WORLD = 'oq-dev';
const SYSTEM = 'oq';
const FIXTURE_NAME = 'QA apply effect';
const FIXTURES_KEY = `oq-qa-fixtures:${WORLD}:${SYSTEM}`;

function assertSession(game) {
  if (
    !game?.ready ||
    game.release?.generation !== 14 ||
    game.world?.id !== WORLD ||
    game.system?.id !== SYSTEM ||
    game.user?.isGM !== true
  ) {
    throw new Error('Requires a ready Foundry 14 GM in oq-dev using the oq system');
  }
}

function fixtureStorage() {
  const storage = globalThis.localStorage;
  if (
    typeof storage?.getItem !== 'function' ||
    typeof storage.setItem !== 'function' ||
    typeof storage.removeItem !== 'function'
  ) {
    throw new Error('localStorage is unavailable; the QA fixture record cannot be saved for recovery');
  }
  return storage;
}

function assertNoFixtures(storage) {
  if (storage.getItem(FIXTURES_KEY) !== null) {
    throw new Error(
      `Fixtures exist already in localStorage['${FIXTURES_KEY}']: reload and run tools/qa-fixtures-remove.js first`,
    );
  }
}

function fixtureRecord(actorId) {
  return {
    version: 1,
    world: WORLD,
    system: SYSTEM,
    previousScene: null,
    previousCombat: null,
    actors: [actorId],
    tokens: {},
  };
}

async function protectionSnapshot(game, actor, magnitude) {
  const pack = game.packs?.get('oq.oq-system-spells');
  if (!pack) throw new Error('The spell compendium oq.oq-system-spells is missing');
  const entries = [...(pack.index?.values?.() ?? [])].filter(
    (entry) => entry?.name === 'Protection' && entry.type === 'spell',
  );
  if (entries.length !== 1) throw new Error(`Expected one Protection spell in the compendium, found ${entries.length}`);
  const spell = await pack.getDocument(entries[0]._id);
  if (!spell) throw new Error('The Protection spell could not be loaded');
  const template = spell.effects?.find((effect) => effect.system?.role === 'applyToRecipient');
  if (!template) throw new Error('Protection has no apply-to-recipient effect template');
  const snapshot = castSnapshot({
    source: { name: spell.name, uuid: spell.uuid, type: spell.type },
    spellType: spell.system?.type,
    speaker: { actorUuid: actor.uuid, tokenUuid: null },
    magnitude,
    outcome: 'success',
    templates: [{ template: typeof template.toObject === 'function' ? template.toObject() : template, item: spell }],
  });
  if (!snapshot) throw new Error('Protection produced no cast snapshot');
  return snapshot;
}

function findApplyEffectButtonHook() {
  const entry = globalThis.Hooks.events?.renderChatMessageHTML?.find(
    (candidate) => candidate.fn?.name === 'addApplyEffectButton',
  );
  if (!entry) throw new Error('Add Apply effect chat hook is missing');
  return entry.fn;
}

function findDialog(messageId) {
  return [...globalThis.foundry.applications.instances.values()].find((app) => app.message?.id === messageId);
}

export default async function applyEffect({ check, defer, until, section, note }) {
  assertSession(globalThis.game);
  const storage = fixtureStorage();
  assertNoFixtures(storage);
  let actor;
  let recorded = false;

  async function removeFixture() {
    if (!actor) return;
    const failure = (detail, cause) =>
      new Error(
        `Could not remove QA fixture actor ${actor.id} (${actor.name}): ${detail}. ` +
          `The fixture record is kept in localStorage['${FIXTURES_KEY}']; ` +
          'reload and run tools/qa-fixtures-remove.js to retry.',
        cause ? { cause } : undefined,
      );
    try {
      assertSession(globalThis.game);
      if (typeof globalThis.game.actors?.has !== 'function') throw new Error('the actor collection is unavailable');
      await actor.delete();
      if (typeof globalThis.game.actors?.has !== 'function') {
        throw new Error('the actor collection is unavailable after delete');
      }
      if (globalThis.game.actors.has(actor.id)) throw new Error('it is still present after delete');
    } catch (error) {
      throw failure(error?.message ?? error, error);
    }
    if (!recorded) return;
    try {
      assertSession(globalThis.game);
      fixtureStorage().removeItem(FIXTURES_KEY);
    } catch (error) {
      throw new Error(
        `Removed QA fixture actor ${actor.id} but could not clear localStorage['${FIXTURES_KEY}']: ` +
          `${error?.message ?? error}. Reload and run tools/qa-fixtures-remove.js to clear the record.`,
        { cause: error },
      );
    }
  }

  async function closeDialog(messageId) {
    const app = findDialog(messageId);
    if (!app) return;
    await app.close();
    if (findDialog(messageId)) throw new Error(`Apply effect dialog for card ${messageId} did not close`);
  }

  function openProtectionCard(snapshot) {
    const hook = findApplyEffectButtonHook();
    const id = globalThis.foundry.utils.randomID();
    defer(() => closeDialog(id));
    const html = globalThis.document.createElement('div');
    html.innerHTML = '<div class="oq chat roll"></div>';
    hook({ id, alias: 'QA', isContentVisible: true, getFlag: () => snapshot }, html);
    const button = html.querySelector('button.apply-effect');
    if (!button) throw new Error('The cast card did not render an Apply effect button');
    if (button.disabled) throw new Error('The cast card rendered Apply effect disabled');
    button.click();
    return id;
  }

  await section('fixtures', async () => {
    assertSession(globalThis.game);
    assertNoFixtures(storage);
    actor = await globalThis.Actor.create({ name: FIXTURE_NAME, type: 'character' }, { renderSheet: false });
    if (!actor) throw new Error('The fixture actor was not created');
    defer(removeFixture);
    note('fixture', { actorId: actor.id });
    assertSession(globalThis.game);
    assertNoFixtures(storage);
    storage.setItem(FIXTURES_KEY, JSON.stringify(fixtureRecord(actor.id)));
    recorded = true;
    assertSession(globalThis.game);
    const [armour] = await actor.createEmbeddedDocuments('Item', [
      { name: 'Leather', type: 'armour', system: { ap: 2, state: 'worn' } },
    ]);
    if (!armour) throw new Error('The armour fixture was not created');
    check(
      'fixture armour gives at least 2 AP',
      actor.system.attributes.ap.value >= 2,
      `AP is ${actor.system.attributes.ap.value}`,
    );
  });

  await section('apply effect', async () => {
    const magnitude = 2;
    const apBefore = actor.system.attributes.ap.value;
    const snapshot = await protectionSnapshot(globalThis.game, actor, magnitude);
    const messageId = openProtectionCard(snapshot);
    const app = await until(() => findDialog(messageId), 5000, 'the Apply effect dialog');
    const form = await until(
      () => globalThis.document.getElementById(app.id)?.querySelector('button[type=submit]')?.form,
      5000,
      'the Apply effect form',
    );
    const recipient = form.querySelector(`input[name=recipient][value="${actor.uuid}"]`);
    if (!recipient) throw new Error(`The Apply effect dialog did not offer recipient ${actor.uuid}`);
    recipient.click();
    const submit = form.querySelector('button[type=submit]');
    if (!submit) throw new Error('The Apply effect dialog has no confirmation button');
    await until(() => !submit.disabled, 5000, 'the Apply button to enable');
    assertSession(globalThis.game);
    submit.click();
    await until(() => !form.isConnected && !findDialog(messageId), 5000, 'the Apply effect dialog to close');
    const effect = actor.effects.find((candidate) => candidate.name === 'Protection');
    const stored = actor.toObject();
    const storedEffect = stored.effects?.find((entry) => (entry._id ?? entry.id) === effect?.id);
    const storedReceipt = stored.system?.applicationReceipts?.[effect?.id];
    const apAfter = actor.system.attributes.ap.value;
    check(
      `Protection raises AP from ${apBefore} to ${apBefore + magnitude}`,
      apAfter === apBefore + magnitude,
      `AP is ${apAfter}, expected ${apBefore + magnitude}`,
    );
    check('Protection is stored on the recipient', Boolean(effect), 'no Protection effect on the actor');
    check(
      'the stored effect keeps its magnitude and card',
      storedEffect?.system?.applied?.magnitude === magnitude && storedEffect?.system?.applied?.messageId === messageId,
      JSON.stringify(storedEffect?.system?.applied ?? null),
    );
    check(
      'the stored application receipt matches the card',
      storedReceipt?.messageId === messageId && storedReceipt?.templateKey === snapshot.templates[0].key,
      JSON.stringify(storedReceipt ?? null),
    );
    note('fixture', {
      actorId: actor.id,
      messageId,
      appliedEffectId: effect?.id ?? null,
      apBefore,
      apAfter,
    });
  });
}
