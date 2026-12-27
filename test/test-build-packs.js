import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { cliCalls, closedPack, fakeCli, readSentinel, runTool } from './helpers/pack-tooling.js';

const BUILD_PACKS = fileURLToPath(new URL('../tools/build-packs.mjs', import.meta.url));
const ITEM_KEY = '!items!packTestItem0001';

describe('tools/build-packs.mjs', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function temporaryProject() {
    const root = await mkdtemp(join(tmpdir(), 'oq-build-packs-'));
    roots.push(root);
    const source = join(root, 'src', 'packs', 'gear');
    await mkdir(source, { recursive: true });
    await writeFile(
      join(source, 'item.yaml'),
      `_id: packTestItem0001\n_key: '${ITEM_KEY}'\nname: Test Item\ntype: gear\n`,
    );
    return root;
  }

  function runBuild(root, args = [], env = {}) {
    return runTool(BUILD_PACKS, root, { args, env });
  }

  async function readItem(destination) {
    const database = new ClassicLevel(destination, { valueEncoding: 'json' });
    try {
      await database.open();
      return await database.get(ITEM_KEY);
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
