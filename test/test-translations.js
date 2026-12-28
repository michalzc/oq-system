import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { SKILL_SELECTORS } from '../src/module/utils/effect-contributions.js';

const SOURCE = new URL('../src/', import.meta.url);
const en = yaml.load(readFileSync(new URL('lang/en.yaml', SOURCE), 'utf8'));
const translation = (key) => key.split('.').reduce((node, part) => node?.[part], en);

/**
 * A whole quoted key, which may name a group the code completes elsewhere, or a quoted prefix that a template
 * completes, which ends with a dot.
 */
const QUOTED_KEY = /(['"`])(OQ\.[\w.-]+)\1/g;
/** The start of a key completed in a template string, up to its last dot. */
const KEY_PREFIX = /`(OQ\.(?:[\w-]+\.)*)[\w-]*\$\{/g;

/** The keys and key prefixes a source text names that the translations do not have. */
function missingKeys(text) {
  const keys = [...text.matchAll(QUOTED_KEY)].map((match) => match[2]);
  const prefixes = [...text.matchAll(KEY_PREFIX)].map((match) => match[1]);
  return [...keys, ...prefixes].filter((key) => translation(key.replace(/\.$/, '')) === undefined);
}

const sourceFiles = ['module/', 'public/templates/'].flatMap((directory) =>
  readdirSync(new URL(directory, SOURCE), { recursive: true })
    .map((file) => `${directory}${file}`)
    .filter((file) => /\.(js|hbs)$/.test(file)),
);

describe('Translations', function () {
  it('Should have an English text for every key the code and templates name', function () {
    assert.ok(sourceFiles.length > 50, 'the sources should be found');
    const missing = sourceFiles.flatMap((file) =>
      missingKeys(readFileSync(new URL(file, SOURCE), 'utf8')).map((key) => `src/${file}: ${key}`),
    );
    assert.deepEqual(missing, []);
  });

  it('Should notice a missing key and a missing prefix', function () {
    const text = "x('OQ.Effects.Nope'); x(`OQ.Nope.${y}`); x('OQ.Effects.States.'); x('OQ.Effects.Changes')";
    assert.deepEqual(missingKeys(text), ['OQ.Effects.Nope', 'OQ.Nope.']);
  });

  it('Should have every text of the skill test selectors', function () {
    const keys = Object.values(SKILL_SELECTORS).flatMap(({ label, valueLabel, choose, missing, options = [] }) => [
      label,
      ...[valueLabel, choose, missing].filter(Boolean),
      ...options.map((option) => option.label),
    ]);
    assert.deepEqual(
      keys.filter((key) => typeof translation(key) !== 'string'),
      [],
    );
  });
});
