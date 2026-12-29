import assert from 'node:assert/strict';
import { isTooLong, MAX_LINE, wrapHtml } from '../tools/wrap-html.mjs';

const words = (count, word = 'word') => Array(count).fill(word).join(' ');
const normalised = (html) => html.replace(/\s+/g, ' ');

describe('wrap-html.mjs', function () {
  it('wraps a too long paragraph with a hanging indent and keeps its text', function () {
    const html = `<h3>Title</h3>\n<p>${words(60)}</p>\n<p>Next.</p>`;
    const lines = wrapHtml(html).split('\n');

    assert.ok(lines.every((line) => line.length <= MAX_LINE));
    assert.equal(lines[0], '<h3>Title</h3>');
    assert.ok(lines[1].startsWith('<p>word'));
    assert.ok(lines[2].startsWith('    word'));
    assert.equal(lines.at(-1), '<p>Next.</p>');
    assert.equal(normalised(lines.join('\n')), normalised(html));
  });

  it('reflows the rest of the paragraph at its own indent, and nothing before or after it', function () {
    const html = [
      '<ul>',
      '    <li>Short',
      `        ${words(30)}`,
      '        tail</li>',
      '    <li>Other',
      '        item</li>',
    ];
    const lines = wrapHtml(html.join('\n')).split('\n');

    assert.deepEqual(lines.slice(0, 2), html.slice(0, 2));
    assert.equal(lines[2], `        ${words(22)}`);
    assert.equal(lines[3], `        ${words(8)} tail</li>`);
    assert.deepEqual(lines.slice(4), html.slice(4));
  });

  it('leaves pages within the width, table cells and preformatted text alone', function () {
    const long = words(40);
    for (const html of [
      `<p>Short\n  by hand.</p>`,
      `<tr>\n    <td>${long}</td>\n    <th class="x">${long}</th>\n</tr>`,
      `<pre>\n${long}\n</pre>`,
    ]) {
      assert.equal(wrapHtml(html), html);
    }
    assert.equal(isTooLong(`    <td>${long}</td>`), false);
  });

  it('never breaks inside a tag or a content link', function () {
    const link = '@UUID[Compendium.oq.spells.Item.abc]{Personal Magic Casting}';
    const tag = '<strong class="one two three">bold</strong>';
    const html = `<p>${Array(12).fill(`${link} ${tag}`).join(', ')}</p>`;
    const wrapped = wrapHtml(html);

    assert.ok(wrapped.includes('\n'));
    for (const line of wrapped.split('\n')) {
      assert.equal(line.split('@UUID').length, line.split('Casting}').length, line);
      assert.equal(line.split('<').length, line.split('>').length, line);
    }
    assert.equal(wrapHtml(wrapped), wrapped);
  });
});
