import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { linkReferences } from '../tools/worktree-setup.mjs';

describe('tools/worktree-setup.mjs', function () {
  let root, main, worktree;

  beforeEach(function () {
    root = mkdtempSync(path.join(tmpdir(), 'oq-worktree-setup-'));
    main = path.join(root, 'main');
    worktree = path.join(root, 'worktree');
    for (const directory of [main, worktree, path.join(root, 'store')]) mkdirSync(directory);
    writeFileSync(path.join(root, 'store', 'client.mjs'), 'source');
    symlinkSync(path.join(root, 'store'), path.join(main, 'foundryvtt-api'));
  });

  afterEach(function () {
    rmSync(root, { recursive: true, force: true });
  });

  it('links through the main checkout and names what is missing there', function () {
    assert.deepEqual(linkReferences(main, worktree), {
      linked: ['foundryvtt-api'],
      missing: ['foundryvtt-api.md', 'foundry-dev-docs'],
    });
    assert.equal(readlinkSync(path.join(worktree, 'foundryvtt-api')), path.join(main, 'foundryvtt-api'));
    assert.equal(readFileSync(path.join(worktree, 'foundryvtt-api', 'client.mjs'), 'utf8'), 'source');
  });

  it('leaves an existing entry alone, a broken link included', function () {
    symlinkSync(path.join(root, 'gone'), path.join(worktree, 'foundryvtt-api'));
    assert.deepEqual(linkReferences(main, worktree).linked, []);
    assert.equal(readlinkSync(path.join(worktree, 'foundryvtt-api')), path.join(root, 'gone'));
  });
});
