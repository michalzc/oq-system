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

/**
 * The elements whose text is squeezed into a column about one letter wide. It wraps instead of overflowing, so no
 * comparison of scroll and offset sizes finds it.
 * @param {HTMLElement} element
 * @returns {string} the squeezed texts and their widths; empty when there are none
 */
export function squeezedText(element) {
  return [...element.querySelectorAll('*')]
    .map((child) => ({
      text: [...child.childNodes]
        .filter(({ nodeType }) => nodeType === globalThis.Node.TEXT_NODE)
        .map(({ data }) => data.trim())
        .join(''),
      rect: child.getBoundingClientRect(),
      fontSize: parseFloat(globalThis.getComputedStyle(child).fontSize),
    }))
    .filter(({ text, rect, fontSize }) => text.length > 2 && rect.height > 0 && rect.width < 1.5 * fontSize)
    .map(({ text, rect }) => `"${text.slice(0, 40)}" is ${Math.round(rect.width)} px wide`)
    .join('; ');
}
