import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// Core's ActiveEffectConfig#_onChangeForm takes every select named `*.type` for one of its own change rows and throws
// on it, so the change is never saved. See "Active Effects" in docs/foundry-v14-notes.md.
const TEMPLATES = new URL('../src/public/templates/effect/', import.meta.url);
const SELECT_NAMED_TYPE = /<select\b[^>]*\bname="[^"]*\.type"/g;

describe('Effect editor templates', function () {
  it('name no select `*.type`, which core takes for its own change rows', function () {
    const templates = readdirSync(TEMPLATES).filter((name) => name.endsWith('.hbs'));
    assert.ok(templates.length > 0);
    for (const name of templates) {
      const selects = readFileSync(new URL(name, TEMPLATES), 'utf8').match(SELECT_NAMED_TYPE) ?? [];
      assert.deepEqual(selects, [], `${name}: rename these selects (see docs/foundry-v14-notes.md, Active Effects)`);
    }
  });
});
