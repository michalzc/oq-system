// Cast cards for the browser suites: a card with a given cast snapshot, never posted to chat, and the Apply effect
// dialog its button opens.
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
 * @param {{defer: (cleanup: () => unknown) => void}} context
 * @returns the functions of one suite run; `openCard` closes its dialog at the end of the suite if it is still open
 */
export function castCards({ defer }) {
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

  return { openCard, findDialog, dialogForm };
}
