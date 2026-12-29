import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTool } from './helpers/pack-tooling.js';
import { snapshotDirectory, writeProjectFile } from './helpers/project-fixtures.js';

const BUILD_DOCS = fileURLToPath(new URL('../tools/build-docs.mjs', import.meta.url));

describe('tools/build-docs.mjs', function () {
  let root;

  beforeEach(async function () {
    root = await mkdtemp(join(tmpdir(), 'oq-build-docs-'));
    await writeProjectFile(
      root,
      'docs/packs/manual/guide/journal.yml',
      '_id: docsTestJournal1\nname: Guide\npages:\n  - _id: docsTestPage0001\n    name: Start\n    file: Start.html\n',
    );
    await writeProjectFile(root, 'docs/packs/manual/guide/Start.html', '<p>New text</p>\n');
    await writeProjectFile(root, 'src/packs/manual/Guide_docsTestJournal1.yml', 'name: Previous\n');
  });

  afterEach(async function () {
    await rm(root, { recursive: true, force: true });
  });

  for (const args of [['--help'], ['--chekc'], ['--check', 'manual']]) {
    it(`Should refuse ${args.join(' ')} and write nothing`, async function () {
      const before = await snapshotDirectory(root);
      const result = await runTool(BUILD_DOCS, root, { args });

      assert.notEqual(result.code, 0);
      assert.match(result.stderr, /unknown argument '(--help|--chekc|manual)'; expected --check, --wrap or none/);
      assert.deepEqual(await snapshotDirectory(root), before);
    });
  }

  it('Should write the sources without arguments, which --check then accepts', async function () {
    const stale = await runTool(BUILD_DOCS, root, { args: ['--check'] });
    assert.notEqual(stale.code, 0);
    const written = await runTool(BUILD_DOCS, root);
    assert.equal(written.code, 0, written.stderr);
    const current = await runTool(BUILD_DOCS, root, { args: ['--check'] });
    assert.equal(current.code, 0, current.stderr);
  });
});
