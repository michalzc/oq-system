/**
 * The buttons not wholly inside both the screen and their window, which clips what does not fit.
 * @param {HTMLElement} element  The element of the window
 * @param {Iterable<HTMLButtonElement>} [buttons]
 * @returns {string} what is cut off and where; empty when every button is visible
 */
export function cutOffButtons(element, buttons = element.querySelectorAll('.form-footer button')) {
  const frame = element.getBoundingClientRect();
  const top = Math.max(frame.top, 0);
  const bottom = Math.min(frame.bottom, globalThis.innerHeight);
  return [...buttons]
    .map((button) => ({ name: button.dataset.action ?? button.type, rect: button.getBoundingClientRect() }))
    .filter(({ rect }) => !rect.height || rect.top < top || rect.bottom > bottom)
    .map(({ name, rect }) => `${name} at ${rect.top}-${rect.bottom} of ${top}-${bottom}`)
    .join('; ');
}
