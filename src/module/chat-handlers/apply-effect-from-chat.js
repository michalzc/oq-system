import { ApplyEffectDialog } from '../application/apply-effect-dialog.js';
import { validateSnapshot } from '../utils/applied-effects.js';

/**
 * Adds Apply effect to a card holding a cast snapshot, for users who can read its content: whispered and blind cards
 * offer it only to those they reveal their content to. A card whose snapshot fails validation shows it disabled, with a
 * pointer to the manual recipe. Cards without a snapshot (failed casts, spells without templates, cards from before
 * v0.9) are left as they are.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function addApplyEffectButton(message, html) {
  const snapshot = message.getFlag(CONFIG.OQ.SYSTEM_ID, CONFIG.OQ.ChatConfig.MessageFlags.castSnapshot);
  if (snapshot === undefined || !message.isContentVisible) return;
  const card = html.querySelector('.oq.chat.roll');
  if (!card) return;

  const { valid } = validateSnapshot(snapshot);
  const container = document.createElement('div');
  container.className = 'apply-effect-button';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'apply-effect';
  button.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> ${game.i18n.localize('OQ.Apply.ApplyEffect')}`;
  container.append(button);
  if (valid) {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      ApplyEffectDialog.open(message);
    });
  } else {
    button.disabled = true;
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = game.i18n.localize('OQ.Apply.InvalidSnapshot');
    container.append(hint);
  }
  card.append(container);
}
