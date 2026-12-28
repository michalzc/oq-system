// Wraps journal page HTML (docs/packs/) at a maximum width. Only a line that is too long is wrapped, together with the
// rest of its paragraph, so other hand-made line breaks stay. Table cells stay on one line, however long.
export const MAX_LINE = 120;

const INDENT = 4;
const BLOCK_TAGS =
  'address|article|blockquote|dd|div|dl|dt|figure|h[1-6]|hr|li|ol|p|section|table|tbody|td|tfoot|th|thead|tr|ul';
const BLOCK_START = new RegExp(`^\\s*</?(${BLOCK_TAGS})\\b`);
const BLOCK_END = new RegExp(`</?(${BLOCK_TAGS})\\b[^>]*>\\s*$`);
const CELL_LINE = /^\s*<t[dh]\b/;
// Text between spaces, where a tag or a content link with a label counts as one unbreakable piece.
const WORD = /(?:<[^>]*>|@\w+\[[^\]]*\](?:\{[^}]*\})?|[^\s<@]|[<@])+/g;

const width = (line) => [...line].length;
const indentOf = (line) => line.length - line.trimStart().length;

/** Whether a line breaks the width; table cells never do. */
export function isTooLong(line) {
  return width(line) > MAX_LINE && !CELL_LINE.test(line);
}

/** The end (exclusive) of the paragraph that the line at `start` belongs to. */
function paragraphEnd(lines, start) {
  let end = start + 1;
  while (end < lines.length && lines[end].trim() && !BLOCK_START.test(lines[end]) && !BLOCK_END.test(lines[end - 1])) {
    end++;
  }
  return end;
}

function wrapParagraph(paragraph) {
  const [first, second] = paragraph;
  const hanging = indentOf(first) + (BLOCK_START.test(first) ? INDENT : 0);
  const indent = ' '.repeat(second === undefined ? hanging : indentOf(second));
  const wrapped = [];
  let line = ' '.repeat(indentOf(first));
  let empty = true;
  for (const word of paragraph.join(' ').match(WORD)) {
    if (!empty && width(line) + 1 + width(word) > MAX_LINE) {
      wrapped.push(line);
      line = indent;
      empty = true;
    }
    line += empty ? word : ` ${word}`;
    empty = false;
  }
  return [...wrapped, line];
}

/**
 * The page with every too long line wrapped. Preformatted text is left alone, and so is a single word too long to fit.
 * @param {string} html
 * @returns {string}
 */
export function wrapHtml(html) {
  const lines = html.split('\n');
  const result = [];
  let preformatted = false;
  for (let index = 0; index < lines.length; ) {
    const line = lines[index];
    if (/<pre\b/.test(line)) preformatted = true;
    if (!preformatted && isTooLong(line)) {
      const end = paragraphEnd(lines, index);
      result.push(...wrapParagraph(lines.slice(index, end)));
      index = end;
      continue;
    }
    if (/<\/pre>/.test(line)) preformatted = false;
    result.push(line);
    index++;
  }
  return result.join('\n');
}
