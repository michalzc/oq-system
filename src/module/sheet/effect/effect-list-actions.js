/**
 * Action handlers of the effects lists on actor and item sheets, called with the sheet as `this`; the condition sources
 * view, which has the same `document` and `isEditable`, calls them too. Each row carries `data-effect-id`, naming an
 * effect of the sheet's document or, with `data-item-id`, of that item of the sheet's actor.
 */

/**
 * The effect of the list row holding the element.
 * @param {foundry.applications.api.DocumentSheetV2} sheet
 * @param {HTMLElement} element
 * @returns {ActiveEffect|undefined}
 */
export function effectFromElement(sheet, element) {
  const { effectId, itemId } = element.closest('[data-effect-id]')?.dataset ?? {};
  const bearer = itemId ? sheet.document.items.get(itemId) : sheet.document;
  return effectId ? bearer?.effects.get(effectId) : undefined;
}

export function editEffect(event, target) {
  event.preventDefault();
  // Viewers get the effect editor in read-only mode.
  effectFromElement(this, target)?.sheet.render(true);
}

export async function deleteEffect(event, target) {
  event.preventDefault();
  if (!this.isEditable) return;
  await effectFromElement(this, target)?.delete();
}

export async function deleteEffectAfterConfirmation(event, target) {
  event.preventDefault();
  if (!this.isEditable) return;
  // Someone else may end the effect, or take the right to, while the confirmation is open.
  const callback = () => (this.isEditable ? effectFromElement(this, target)?.delete() : undefined);
  await effectFromElement(this, target)?.deleteDialog({ yes: { callback } });
}

export async function toggleEffect(event, target) {
  event.preventDefault();
  if (!this.isEditable) return;
  const effect = effectFromElement(this, target);
  if (effect) await effect.update({ disabled: !effect.disabled });
}
