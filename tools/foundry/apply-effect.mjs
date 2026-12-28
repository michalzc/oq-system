// Browser suite for `start-dev test` in oq-dev: creates a disposable actor with armour, applies Protection and a
// chosen Fear alternative through cast cards' Apply effect buttons and dialogs, checks their effects, deterministic
// ids and receipts, and removes the fixture even after a failure.
// Its actor id is recorded in the QA fixture record before creation, kept until deletion succeeds, and can be retried
// after a reload with tools/qa-fixtures-remove.js. The shared runner compares the world before and after.
import { appliedEffectId, castSnapshot } from '../../src/module/utils/applied-effects.js';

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

function readFixtureRecord(storage) {
  const raw = storage.getItem(FIXTURES_KEY);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

async function spellSnapshot(game, actor, name, magnitude) {
  const pack = game.packs?.get('oq.oq-system-spells');
  if (!pack) throw new Error('The spell compendium oq.oq-system-spells is missing');
  const entries = [...(pack.index?.values?.() ?? [])].filter((entry) => entry?.name === name && entry.type === 'spell');
  if (entries.length !== 1) throw new Error(`Expected one ${name} spell in the compendium, found ${entries.length}`);
  const spell = await pack.getDocument(entries[0]._id);
  if (!spell) throw new Error(`The ${name} spell could not be loaded`);
  const templates = [...(spell.effects ?? [])].filter((effect) => effect.system?.role === 'applyToRecipient');
  if (!templates.length) throw new Error(`${name} has no apply-to-recipient effect template`);
  const snapshot = castSnapshot({
    source: { name: spell.name, uuid: spell.uuid, type: spell.type },
    spellType: spell.system?.type,
    speaker: { actorUuid: actor.uuid, tokenUuid: null },
    magnitude,
    outcome: 'success',
    templates: templates.map((template) => ({
      template: typeof template.toObject === 'function' ? template.toObject() : template,
      item: spell,
    })),
  });
  if (!snapshot) throw new Error(`${name} produced no cast snapshot`);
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
  return [...globalThis.foundry.applications.instances.values()].find(
    (app) => app.constructor?.name === 'ApplyEffectDialog' && app.message?.id === messageId,
  );
}

export default async function applyEffect({ check, defer, until, section, note }) {
  assertSession(globalThis.game);
  const storage = fixtureStorage();
  assertNoFixtures(storage);
  let actor;
  let activeId = null;
  let recorded = false;

  async function removeFixture() {
    if (!actor && !activeId) return;
    const id = actor?.id ?? activeId;
    const name = actor?.name ?? FIXTURE_NAME;
    const recoveryHint = () => {
      try {
        const stored = readFixtureRecord(fixtureStorage());
        if (Array.isArray(stored?.actors) && stored.actors.includes(id)) {
          return (
            `The fixture record is kept in localStorage['${FIXTURES_KEY}']; ` +
            'reload and run tools/qa-fixtures-remove.js to retry.'
          );
        }
      } catch {
        // Fall back to manual recovery below.
      }
      return `No fixture record was saved; delete actor ${id} in ${WORLD} manually.`;
    };
    const failure = (detail, cause) =>
      new Error(
        `Could not remove QA fixture actor ${id} (${name}): ${detail}. ${recoveryHint()}`,
        cause ? { cause } : undefined,
      );
    try {
      assertSession(globalThis.game);
      const collection = globalThis.game.actors;
      if (typeof collection?.has !== 'function') throw new Error('the actor collection is unavailable');
      let target = actor;
      if (!target && typeof collection.get !== 'function') {
        throw new Error('the actor collection cannot be read');
      }
      target ??= collection.get?.(id) ?? null;
      if (target) {
        const deleted = await target.delete();
        if (!deleted) throw new Error('Foundry refused to delete it');
        const current = globalThis.game.actors;
        if (typeof current?.has !== 'function') {
          throw new Error('the actor collection is unavailable after delete');
        }
        if (current.has(id)) throw new Error('it is still present after delete');
      }
    } catch (error) {
      throw failure(error?.message ?? error, error);
    }
    if (!recorded) return;
    try {
      assertSession(globalThis.game);
      const currentStorage = fixtureStorage();
      const stored = readFixtureRecord(currentStorage);
      if (stored === null) return;
      if (
        !stored ||
        stored.version !== 1 ||
        stored.world !== WORLD ||
        stored.system !== SYSTEM ||
        !Array.isArray(stored.actors) ||
        !stored.actors.includes(id)
      ) {
        throw new Error(`the record no longer lists actor ${id}`);
      }
      const remaining = stored.actors.filter((actorId) => actorId !== id);
      if (remaining.length) {
        currentStorage.setItem(FIXTURES_KEY, JSON.stringify({ ...stored, actors: remaining }));
      } else {
        currentStorage.removeItem(FIXTURES_KEY);
      }
    } catch (error) {
      throw new Error(
        `Removed QA fixture actor ${id} (${name}) but could not clear its record in localStorage['${FIXTURES_KEY}']: ` +
          `${error?.message ?? error}. The record was left unchanged for manual recovery.`,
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

  function openCard(snapshot) {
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

  function dialogForm(messageId) {
    return globalThis.document.getElementById(`ApplyEffectDialog-${messageId}`)?.querySelector('button[type=submit]')
      ?.form;
  }

  await section('fixtures', async () => {
    defer(removeFixture);
    activeId = globalThis.foundry.utils.randomID();
    assertSession(globalThis.game);
    assertNoFixtures(storage);
    storage.setItem(FIXTURES_KEY, JSON.stringify(fixtureRecord(activeId)));
    recorded = true;
    note('fixture', { actorId: activeId });
    actor = await globalThis.Actor.create(
      { _id: activeId, name: FIXTURE_NAME, type: 'character' },
      { renderSheet: false, keepId: true },
    );
    if (!actor) throw new Error('The fixture actor was not created');
    if (actor.id !== activeId) {
      assertSession(globalThis.game);
      activeId = actor.id;
      storage.setItem(FIXTURES_KEY, JSON.stringify(fixtureRecord(activeId)));
      note('fixture', { actorId: activeId });
    }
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
    const snapshot = await spellSnapshot(globalThis.game, actor, 'Protection', magnitude);
    const messageId = openCard(snapshot);
    await until(() => findDialog(messageId), 5000, 'the Apply effect dialog');
    const form = await until(() => dialogForm(messageId), 5000, 'the Apply effect form');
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

  await section('alternative templates', async () => {
    const magnitude = 1;
    const snapshot = await spellSnapshot(globalThis.game, actor, 'Fear', magnitude);
    check(
      'Fear offers several alternative templates',
      snapshot.templates.length > 1,
      `Fear produced ${snapshot.templates.length} template(s)`,
    );
    const messageId = openCard(snapshot);
    let form = await until(() => dialogForm(messageId), 5000, 'the Fear Apply effect form');
    const recipient = form.querySelector(`input[name=recipient][value="${actor.uuid}"]`);
    if (!recipient) throw new Error(`The Fear Apply effect dialog did not offer recipient ${actor.uuid}`);
    recipient.click();
    form = await until(() => dialogForm(messageId), 5000, 'the Fear Apply effect form after recipient choice');
    const inputs = snapshot.templates.map((_, index) => form.querySelector(`input[name="template.${index}"]`));
    check(
      'Fear alternatives render one checkbox per template',
      inputs.every(Boolean) && inputs.length === snapshot.templates.length,
      `${inputs.filter(Boolean).length} of ${snapshot.templates.length} checkboxes`,
    );
    check(
      'Fear alternatives start with none selected',
      inputs.every((input) => !input?.checked),
      JSON.stringify(inputs.map((input) => input?.checked)),
    );
    const submit = form.querySelector('button[type=submit]');
    if (!submit) throw new Error('The Fear Apply effect dialog has no confirmation button');
    check(
      'Confirm stays disabled until an alternative is selected',
      Boolean(submit.disabled),
      'Confirm was enabled with no alternative ticked',
    );
    const chosenIndex = snapshot.templates.findIndex((entry) => entry.name === 'Fear: Shaken');
    if (chosenIndex < 0) throw new Error('Fear has no Fear: Shaken template');
    const chosen = snapshot.templates[chosenIndex];
    const checkbox = form.querySelector(`input[name="template.${chosenIndex}"]`);
    if (!checkbox) throw new Error(`The Fear Apply effect dialog has no checkbox for template ${chosenIndex}`);
    checkbox.click();
    form = await until(
      () => {
        const current = dialogForm(messageId);
        const chosenInput = current?.querySelector(`input[name="template.${chosenIndex}"]`);
        const currentSubmit = current?.querySelector('button[type=submit]');
        return chosenInput?.checked && currentSubmit && !currentSubmit.disabled ? current : null;
      },
      5000,
      'the chosen Fear alternative to enable Confirm',
    );
    const enabledSubmit = form.querySelector('button[type=submit]');
    assertSession(globalThis.game);
    // Two synchronous clicks must still write one effect.
    enabledSubmit.click();
    enabledSubmit.click();
    await until(() => !form.isConnected && !findDialog(messageId), 5000, 'the Fear Apply effect dialog to close');
    const fearEffects = [...actor.effects].filter((candidate) => candidate.name.startsWith('Fear:'));
    const effect = fearEffects.find((candidate) => candidate.name === chosen.name);
    const stored = actor.toObject();
    const storedEffect = stored.effects?.find((entry) => (entry._id ?? entry.id) === effect?.id);
    const storedReceipt = stored.system?.applicationReceipts?.[effect?.id];
    const applied = effect?.system?.applied ?? storedEffect?.system?.applied;
    const expectedId = applied ? appliedEffectId(applied.applicationId, actor.uuid, chosen.key) : undefined;
    check(
      'Only the chosen Fear alternative is applied',
      fearEffects.length === 1 && effect?.name === chosen.name,
      JSON.stringify(fearEffects.map((candidate) => candidate.name)),
    );
    check(
      'the alternative effect keeps its magnitude and card',
      storedEffect?.system?.applied?.magnitude === magnitude && storedEffect?.system?.applied?.messageId === messageId,
      JSON.stringify(storedEffect?.system?.applied ?? null),
    );
    check(
      'the alternative effect has its deterministic id',
      effect?.id === expectedId,
      `effect id ${effect?.id}, expected ${expectedId}`,
    );
    check(
      'the alternative receipt matches the chosen template',
      storedReceipt?.messageId === messageId && storedReceipt?.templateKey === chosen.key,
      JSON.stringify(storedReceipt ?? null),
    );
    note('alternative', {
      messageId,
      appliedEffectId: effect?.id ?? null,
      templateKey: chosen.key,
    });
  });
}
