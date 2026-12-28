import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { validatePackSources } from '../tools/pack-sources.mjs';
import { cliCalls, closedPack, fakeCli, readSentinel, runTool } from './helpers/pack-tooling.js';

const BUILD_PACKS = fileURLToPath(new URL('../tools/build-packs.mjs', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const ITEM_KEY = '!items!packTestItem0001';

describe('tools/build-packs.mjs', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function writeManifest(root, packs = [{ path: 'packs/gear', type: 'Item' }]) {
    const lines = ['packs:'];
    for (const pack of packs) {
      lines.push(`  - name: ${pack.name ?? pack.path}`, `    path: ${pack.path}`, `    type: ${pack.type}`);
    }
    await writeFile(join(root, 'src', 'system.yaml'), `${lines.join('\n')}\n`);
  }

  async function temporaryProject() {
    const root = await mkdtemp(join(tmpdir(), 'oq-build-packs-'));
    roots.push(root);
    const source = join(root, 'src', 'packs', 'gear');
    await mkdir(source, { recursive: true });
    await writeManifest(root);
    await writeFile(
      join(source, 'item.yaml'),
      `_id: packTestItem0001\n_key: '${ITEM_KEY}'\nname: Test Item\ntype: gear\n`,
    );
    return root;
  }

  function runBuild(root, args = [], env = {}) {
    return runTool(BUILD_PACKS, root, { args, env });
  }

  async function readItem(destination, key = ITEM_KEY) {
    const database = new ClassicLevel(destination, { valueEncoding: 'json' });
    try {
      await database.open();
      return await database.get(key);
    } finally {
      await database.close();
    }
  }

  it('Should rebuild an idle pack and remove stale output with the local fallback', async function () {
    const root = await temporaryProject();
    const previous = await closedPack(join(root, 'build', 'packs', 'gear'), 'Previous');
    const stale = await closedPack(join(root, 'build', 'packs', 'stale'), 'Stale');
    const marker = join(root, 'build', 'marker.txt');
    await writeFile(marker, 'live');

    const result = await runBuild(root);

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
    assert.match(result.stdout, /Compiling src[/\\]packs[/\\]gear -> build[/\\]packs[/\\]gear/);
    assert.equal((await readItem(previous)).name, 'Test Item');
    await assert.rejects(stat(stale), { code: 'ENOENT' });
    assert.equal(await readFile(marker, 'utf8'), 'live');
  });

  it('Should refuse an open pack through the local fallback when the shared CLI is missing', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'));
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      const result = await runBuild(root);

      assert.equal(result.code, 1, result.stderr);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Foundry has gear open in build[/\\]packs/);
      assert.match(result.stderr, /yarn check:packs/);
      assert.equal(await held.get('sentinel'), 'Original');
      assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    } finally {
      await held.close();
    }
  });

  it('Should refuse an active nested pack through the local fallback', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'sub', 'gear'), 'Nested');

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      const result = await runBuild(root);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, /Foundry has sub[/\\]gear open in build[/\\]packs/);
      assert.equal(await held.get('sentinel'), 'Nested');
    } finally {
      await held.close();
    }
  });

  it('Should refuse an active pack whose LOCK was deleted through the local fallback', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Deleted Lock');

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      await rm(join(pack, 'LOCK'));
      const result = await runBuild(root);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, /Foundry has gear open in build[/\\]packs/);
      assert.equal(await held.get('sentinel'), 'Deleted Lock');
    } finally {
      await held.close();
    }
  });

  it('Should refuse before mutation when shared diagnostics name open packs', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Pack Original');
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    const { path, log } = await fakeCli(root, { status: 'in-use', packs: ['gear'] });

    const result = await runBuild(root, [], { PATH: path });

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Foundry has gear open in build[/\\]packs/);
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    assert.equal(await readSentinel(pack), 'Pack Original');
    assert.deepEqual(await cliCalls(log), [['--json', join('build', 'packs')]]);
  });

  it('Should refuse before mutation when shared inspection is unavailable', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Pack Original');
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    const { path } = await fakeCli(root, {
      status: 'unavailable',
      reason: 'Cannot see the host processes from inside a container or sandbox.',
    });

    const result = await runBuild(root, [], { PATH: path });

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Cannot check for open packs in build[/\\]packs/);
    assert.match(result.stderr, /Cannot see the host processes from inside a container or sandbox/);
    assert.match(result.stderr, /Nothing was removed/);
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    assert.equal(await readSentinel(pack), 'Pack Original');
  });

  it('Should fall back to local checks when shared diagnostics are malformed or contradictory', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Contradictory');
    const cases = [
      { result: { status: 'idle', packs: [] }, exit: 3 },
      { result: { status: 'idle', packs: ['gear'] }, exit: 0 },
      { result: { status: 'in-use', packs: [] }, exit: 1 },
      { result: { status: 'unavailable', reason: 'no /proc' }, exit: 0 },
      { result: null, exit: 3, output: '{"status":"unavailable"}' },
      { result: null, exit: 0, output: 'not json' },
    ];

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      for (const { result, exit, output } of cases) {
        await rm(join(root, 'bin'), { recursive: true, force: true });
        const { path } = await fakeCli(root, result, { exit, output });
        const run = await runBuild(root, [], { PATH: path });

        assert.equal(run.code, 1, run.stderr);
        assert.match(run.stderr, /Foundry has gear open in build[/\\]packs/);
        assert.equal(await held.get('sentinel'), 'Contradictory');
      }
    } finally {
      await held.close();
    }
  });

  it('Should reject a source without _key before changing existing output', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Existing');
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    await writeFile(join(root, 'src', 'packs', 'gear', 'item.yaml'), `_id: packTestItem0001\nname: Omitted\n`);

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: missing _key/);
    assert.equal(await readSentinel(pack), 'Existing');
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
  });

  it('Should compile valid folders and nested YAML documents', async function () {
    const root = await temporaryProject();
    const source = join(root, 'src', 'packs', 'gear');
    await writeFile(
      join(source, 'folder.yaml'),
      `_id: folderTest000001\n_key: '!folders!folderTest000001'\nname: Gear Folder\ntype: Item\n`,
    );
    await mkdir(join(source, 'nested'), { recursive: true });
    await writeFile(
      join(source, 'nested', 'nested.yaml'),
      `_id: nestedTestItem0001\n_key: '!items!nestedTestItem0001'\nname: Nested Item\ntype: gear\n`,
    );

    const result = await runBuild(root);

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
    const destination = join(root, 'build', 'packs', 'gear');
    assert.equal((await readItem(destination)).name, 'Test Item');
    assert.equal((await readItem(destination, '!items!nestedTestItem0001')).name, 'Nested Item');
    assert.equal((await readItem(destination, '!folders!folderTest000001')).name, 'Gear Folder');
  });

  it('Should validate nested YAML files recursively', async function () {
    const root = await temporaryProject();
    const nested = join(root, 'src', 'packs', 'gear', 'nested');
    await mkdir(nested, { recursive: true });
    await writeFile(join(nested, 'broken.yaml'), `_id: brokenTest000001\nname: Missing Key\n`);

    const result = await runBuild(root, ['--check']);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/packs\/gear\/nested\/broken\.yaml: missing _key/);
  });

  it('Should reject a malformed _key with its source location', async function () {
    const root = await temporaryProject();
    await writeFile(
      join(root, 'src', 'packs', 'gear', 'item.yaml'),
      `_id: packTestItem0001\n_key: 'items!packTestItem0001'\nname: Test Item\n`,
    );

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: malformed _key/);
  });

  it('Should reject a document missing _id with its source location', async function () {
    const root = await temporaryProject();
    await writeFile(join(root, 'src', 'packs', 'gear', 'item.yaml'), `_key: '${ITEM_KEY}'\nname: Test Item\n`);

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: missing _id/);
  });

  it('Should reject a _key whose document id differs from _id', async function () {
    const root = await temporaryProject();
    await writeFile(
      join(root, 'src', 'packs', 'gear', 'item.yaml'),
      `_id: packTestItem0001\n_key: '!items!otherItem000001'\nname: Test Item\n`,
    );

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: _key .* does not match _id/);
  });

  it('Should reject a _key collection that does not match the pack type', async function () {
    const root = await temporaryProject();
    await writeFile(
      join(root, 'src', 'packs', 'gear', 'item.yaml'),
      `_id: packTestItem0001\n_key: '!journal!packTestItem0001'\nname: Test Item\n`,
    );

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(
      result.stderr,
      /src\/packs\/gear\/item\.yaml: _key .* has collection 'journal'; expected 'items' or 'folders'/,
    );
  });

  it('Should reject a manifest pack path without a source directory', async function () {
    const root = await temporaryProject();
    await rm(join(root, 'src', 'packs', 'gear'), { recursive: true, force: true });

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/system\.yaml: packs\/gear has no source directory/);
  });

  it('Should reject a source directory the manifest does not declare', async function () {
    const root = await temporaryProject();
    const extra = join(root, 'src', 'packs', 'extra');
    await mkdir(extra, { recursive: true });
    await writeFile(
      join(extra, 'item.yaml'),
      `_id: extraTestItem0001\n_key: '!items!extraTestItem0001'\nname: Extra Item\n`,
    );

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /src\/packs\/extra: not declared in src\/system\.yaml/);
  });

  it('Should reject invalid YAML and non-mapping YAML documents with their source location', async function () {
    const root = await temporaryProject();
    const file = join(root, 'src', 'packs', 'gear', 'item.yaml');
    const cases = [
      ['_id: [unterminated\n', /src\/packs\/gear\/item\.yaml: invalid YAML: .*\(line 2, column \d+\)/],
      ['', /src\/packs\/gear\/item\.yaml: invalid YAML: expected a document mapping/],
      ['- one\n- two\n', /src\/packs\/gear\/item\.yaml: invalid YAML: expected a document mapping/],
    ];
    for (const [source, expected] of cases) {
      await writeFile(file, source);
      const result = await runBuild(root, ['--check']);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, expected);
    }
  });

  it('Should reject duplicate _key values across a pack and its nested files', async function () {
    const root = await temporaryProject();
    const nested = join(root, 'src', 'packs', 'gear', 'nested');
    await mkdir(nested, { recursive: true });
    await writeFile(join(nested, 'copy.yaml'), `_id: packTestItem0001\n_key: '${ITEM_KEY}'\nname: Duplicate Item\n`);

    const result = await runBuild(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(
      result.stderr,
      /src\/packs\/gear\/nested\/copy\.yaml: duplicate _key '!items!packTestItem0001' \(already in src\/packs\/gear\/item\.yaml\)/,
    );
  });

  it('Should reject malformed sources in check mode without touching output', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Live');
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    await writeFile(join(root, 'src', 'packs', 'gear', 'item.yaml'), `_id: packTestItem0001\nname: Omitted\n`);

    const result = await runBuild(root, ['--check']);

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: missing _key/);
    assert.equal(await readSentinel(pack), 'Live');
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
  });

  it('Should accept and compile the checked-in OpenQuest pack sources', async function () {
    const { problems } = await validatePackSources(REPO_ROOT);
    assert.deepEqual(problems, []);

    const result = await runTool(BUILD_PACKS, REPO_ROOT, { args: ['--check'] });

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
    assert.match(result.stdout, /All 5 packs compile\./);
  });

  it('Should leave live output untouched during isolated pack verification', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(join(root, 'build', 'packs', 'gear'), 'Live');
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    const { path, log } = await fakeCli(root, { status: 'unavailable', reason: 'must not be queried' });

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      const result = await runBuild(root, ['--check'], { PATH: path });

      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stderr, '');
      assert.match(result.stdout, /All 1 packs compile\./);
      assert.equal(await held.get('sentinel'), 'Live');
      assert.equal(await readFile(buildFile, 'utf8'), 'generated');
      await assert.rejects(stat(log), { code: 'ENOENT' });
    } finally {
      await held.close();
    }
  });
});
