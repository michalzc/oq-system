// Cast cards for the browser suites: a card with a given cast snapshot, never posted to chat, and the Apply effect
// dialog its button opens.
import { assertSession } from './fixture-actors.mjs';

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

/**
 * @param {{defer: (cleanup: () => unknown) => void, until: Function}} context
 * @returns the functions of one suite run; `openCard` closes its dialog at the end of the suite if it is still open
 */
export function castCards({ defer, until }) {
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

  /** Confirms the open dialog of a card with one template for the recipient, by its key, and waits until it closes. */
  async function applyTo(messageId, recipientKey) {
    const form = await until(() => dialogForm(messageId), 5000, 'the Apply effect form');
    const recipient = form.querySelector(`input[name=recipient][value="${recipientKey}"]`);
    if (!recipient) throw new Error(`The Apply effect dialog did not offer recipient ${recipientKey}`);
    recipient.click();
    const submit = form.querySelector('button[type=submit]');
    await until(() => !submit.disabled, 5000, 'the Apply button to enable');
    assertSession();
    submit.click();
    await until(() => !form.isConnected && !findDialog(messageId), 5000, 'the Apply effect dialog to close');
  }

  return { openCard, findDialog, dialogForm, applyTo };
}
