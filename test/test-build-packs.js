import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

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

  async function runBuild(root, args = [], env = {}) {
    const child = spawn(process.execPath, [BUILD_PACKS, ...args], {
      cwd: root,
      env: { ...process.env, PATH: join(root, 'empty-bin'), ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    const [code] = await once(child, 'exit');
    return { code, stdout, stderr };
  }

  async function fakeCli(root, result) {
    const bin = join(root, 'bin');
    await mkdir(bin, { recursive: true });
    const log = join(root, 'cli-calls.log');
    const code = { idle: 0, missing: 0, 'in-use': 1, unavailable: 3 }[result.status];
    const script = `#!${process.execPath}
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n');
console.log(${JSON.stringify(JSON.stringify(result))});
process.exit(${code});
`;
    await writeFile(join(bin, 'foundry-packs-in-use'), script, { mode: 0o755 });
    return { path: bin, log };
  }

  async function closedPack(root, name, sentinel = 'Original') {
    const destination = join(root, 'build', 'packs', name);
    const database = new ClassicLevel(destination);
    await database.open();
    await database.put('sentinel', sentinel);
    await database.close();
    return destination;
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
    const previous = await closedPack(root, 'gear', 'Previous');
    const stale = await closedPack(root, 'stale', 'Stale');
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
    const pack = await closedPack(root, 'gear', 'Original');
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

  it('Should refuse before mutation when shared diagnostics name open packs', async function () {
    const root = await temporaryProject();
    const buildFile = join(root, 'build', 'system.json');
    await mkdir(join(root, 'build', 'packs', 'gear'), { recursive: true });
    await writeFile(buildFile, 'generated');
    const { path, log } = await fakeCli(root, { status: 'in-use', packs: ['gear'] });

    const result = await runBuild(root, [], { PATH: path });

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Foundry has gear open in build[/\\]packs/);
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    const calls = (await readFile(log, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.deepEqual(calls, [['--json', join('build', 'packs')]]);
    assert.ok((await stat(join(root, 'build', 'packs', 'gear'))).isDirectory());
  });

  it('Should refuse before mutation when shared inspection is unavailable', async function () {
    const root = await temporaryProject();
    const buildFile = join(root, 'build', 'system.json');
    await mkdir(join(root, 'build', 'packs', 'gear'), { recursive: true });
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
  });

  it('Should leave live output untouched during isolated pack verification', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(root, 'gear', 'Live');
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
