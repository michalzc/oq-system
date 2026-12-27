// Browser suite for `start-dev test` in oq-dev: creates a disposable actor with armour, applies Protection through
// the cast card's Apply effect button and dialog, checks the AP change, and removes the fixture even after a failure.
// The shared runner compares the world before and after, so a failed cleanup is reported with the leftover actor id.
import { castSnapshot } from '../../src/module/utils/applied-effects.js';

const WORLD = 'oq-dev';
const SYSTEM = 'oq';
const FIXTURE_NAME = 'QA apply effect';

const PROTECTION_SOURCE = {
  name: 'Protection',
  uuid: 'Compendium.oq.spells.Item.g6dVEuxsN0egrt3O',
  type: 'spell',
};

// The Protection spell's apply-to-recipient template from src/packs/spells/Protection_g6dVEuxsN0egrt3O.yml.
const PROTECTION_TEMPLATE = {
  _id: 'JQMDBtdJBZBhSZFV',
  name: 'Protection',
  img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
  description:
    '<p>For every point of the magnitude of this spell, the armour of the target gains one additional armour point.</p>',
  system: {
    role: 'applyToRecipient',
    sourceName: '',
    changes: [{ key: '', target: 'ap', type: 'add', value: 1, perMagnitude: true, phase: 'initial' }],
    templateDuration: { clock: 'worldTime', unit: 'minutes', base: 10, perMagnitude: 0 },
  },
};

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

function protectionSnapshot(actor, magnitude) {
  const item = { uuid: PROTECTION_SOURCE.uuid };
  return castSnapshot({
    source: PROTECTION_SOURCE,
    spellType: 'personal',
    speaker: { actorUuid: actor.uuid, tokenUuid: null },
    magnitude,
    outcome: 'success',
    templates: [{ template: PROTECTION_TEMPLATE, item }],
  });
}

function findApplyEffectButtonHook() {
  const entry = globalThis.Hooks.events?.renderChatMessageHTML?.find(
    (candidate) => candidate.fn?.name === 'addApplyEffectButton',
  );
  if (!entry) throw new Error('Add Apply effect chat hook is missing');
  return entry.fn;
}

export default async function applyEffect({ check, defer, until, section, note }) {
  assertSession(globalThis.game);
  let actor;

  async function removeFixture() {
    if (!actor || !globalThis.game.actors.has(actor.id)) return;
    const failure = (detail, cause) =>
      new Error(
        `Could not remove QA fixture actor ${actor.id} (${actor.name}): ${detail}. ` +
          `Delete actor ${actor.id} in ${WORLD} or retry cleanup.`,
        cause ? { cause } : undefined,
      );
    try {
      assertSession(globalThis.game);
      await actor.delete();
    } catch (error) {
      throw failure(error?.message ?? error, error);
    }
    if (globalThis.game.actors.has(actor.id)) throw failure('still present after delete');
  }

  async function closeDialog(id) {
    const app = globalThis.foundry.applications.instances.get(id);
    if (!app) return;
    await app.close();
    if (globalThis.foundry.applications.instances.has(id)) {
      throw new Error(`Apply effect dialog ${id} did not close`);
    }
  }

  function openProtectionCard(snapshot) {
    const hook = findApplyEffectButtonHook();
    const id = globalThis.foundry.utils.randomID();
    const dialogId = `ApplyEffectDialog-${id}`;
    defer(() => closeDialog(dialogId));
    const html = globalThis.document.createElement('div');
    html.innerHTML = '<div class="oq chat roll"></div>';
    hook({ id, alias: 'QA', isContentVisible: true, getFlag: () => snapshot }, html);
    const button = html.querySelector('button.apply-effect');
    if (!button) throw new Error('The cast card did not render an Apply effect button');
    if (button.disabled) throw new Error('The cast card rendered Apply effect disabled');
    button.click();
    return { id, dialogId };
  }

  await section('fixtures', async () => {
    assertSession(globalThis.game);
    actor = await globalThis.Actor.create({ name: FIXTURE_NAME, type: 'character' }, { renderSheet: false });
    if (!actor) throw new Error('The fixture actor was not created');
    defer(removeFixture);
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
    const snapshot = protectionSnapshot(actor, magnitude);
    const { id, dialogId } = openProtectionCard(snapshot);
    const form = await until(
      () => globalThis.document.getElementById(dialogId)?.querySelector('button[type=submit]')?.form,
      5000,
      'the Apply effect dialog',
    );
    const recipient = form.querySelector(`input[name=recipient][value="${actor.uuid}"]`);
    if (!recipient) throw new Error(`The Apply effect dialog did not offer recipient ${actor.uuid}`);
    recipient.click();
    const submit = form.querySelector('button[type=submit]');
    if (!submit) throw new Error('The Apply effect dialog has no confirmation button');
    await until(() => !submit.disabled, 5000, 'the Apply button to enable');
    assertSession(globalThis.game);
    submit.click();
    await until(
      () => !form.isConnected && !globalThis.foundry.applications.instances.has(dialogId),
      5000,
      'the Apply effect dialog to close',
    );
    const effect = actor.effects.find((candidate) => candidate.name === 'Protection');
    const receipt = effect ? actor.system.applicationReceipts?.[effect.id] : undefined;
    const apAfter = actor.system.attributes.ap.value;
    check(
      `Protection raises AP from ${apBefore} to ${apBefore + magnitude}`,
      apAfter === apBefore + magnitude,
      `AP is ${apAfter}, expected ${apBefore + magnitude}`,
    );
    check('Protection is stored on the recipient', Boolean(effect), 'no Protection effect on the actor');
    check(
      'the applied effect keeps its magnitude and card',
      effect?.system?.applied?.magnitude === magnitude && effect?.system?.applied?.messageId === id,
      JSON.stringify(effect?.system?.applied ?? null),
    );
    check(
      'the application receipt is stored',
      receipt?.messageId === id && receipt?.templateKey === snapshot.templates[0].key,
      JSON.stringify(receipt ?? null),
    );
    note('fixture', {
      actorId: actor.id,
      messageId: id,
      appliedEffectId: effect?.id ?? null,
      apBefore,
      apAfter,
    });
  });
}
