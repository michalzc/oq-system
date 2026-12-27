import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { ClassicLevel } from 'classic-level';
import { destroyGeneratedPacks, inspectPacks, packsInUse } from '../tools/pack-locks.mjs';

const CLEAN = fileURLToPath(new URL('../tools/clean.mjs', import.meta.url));

describe('tools/clean.mjs', function () {
  const roots = [];

  async function temporaryProject() {
    const root = await mkdtemp(join(tmpdir(), 'oq-clean-'));
    roots.push(root);
    return root;
  }

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function runClean(root, env = {}) {
    const child = spawn(process.execPath, [CLEAN], {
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

  async function closedPack(root, name, base = join(root, 'build', 'packs')) {
    const destination = join(base, name);
    const database = new ClassicLevel(destination);
    await database.open();
    await database.put('sentinel', 'Original');
    await database.close();
    return destination;
  }

  async function assertCleaned(root) {
    const result = await runClean(root);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, '');
    for (const directory of ['build', 'dist']) {
      await assert.rejects(stat(join(root, directory)), { code: 'ENOENT' });
    }
  }

  async function readSentinel(destination) {
    const database = new ClassicLevel(destination, { createIfMissing: false });
    try {
      await database.open();
      return await database.get('sentinel');
    } finally {
      await database.close();
    }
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

  it('Should refuse every removal when a later pack is locked through a symlink', async function () {
    const root = await temporaryProject();
    await mkdir(join(root, 'build'), { recursive: true });
    await mkdir(join(root, 'dist'), { recursive: true });
    const buildFile = join(root, 'build', 'system.json');
    const distFile = join(root, 'dist', 'bundle.js');
    await writeFile(buildFile, 'generated');
    await writeFile(distFile, 'generated');

    const unlocked = await closedPack(root, 'aaa-unlocked');
    const siblingMarker = join(unlocked, 'sibling-marker');
    await writeFile(siblingMarker, 'Original');
    const locked = await closedPack(root, 'zzz-locked');
    const alias = join(root, 'foundry-pack');
    await symlink(locked, alias, 'dir');

    const held = new ClassicLevel(alias);
    try {
      await held.open();
      const result = await runClean(root);

      assert.equal(result.code, 1, result.stderr);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Foundry has zzz-locked open in build[/\\]packs/);
      assert.match(result.stderr, /Nothing was removed/);
      assert.match(result.stderr, /Return the world to Setup/);
      assert.match(result.stderr, /yarn clean/);
      assert.match(result.stderr, /Do not use `?start-dev restart-world`?/);
      assert.match(result.stderr, /reopens the packs/);
      assert.equal(await readFile(buildFile, 'utf8'), 'generated');
      assert.equal(await readFile(distFile, 'utf8'), 'generated');
      assert.equal(await readFile(siblingMarker, 'utf8'), 'Original');
      assert.equal(await held.get('sentinel'), 'Original');
    } finally {
      await held.close();
    }
    assert.equal(await readSentinel(unlocked), 'Original');
  });

  it('Should refuse every removal when a legacy dist pack is locked', async function () {
    const root = await temporaryProject();
    const buildFile = join(root, 'build', 'system.json');
    await mkdir(join(root, 'build'), { recursive: true });
    await writeFile(buildFile, 'generated');
    const locked = await closedPack(root, 'legacy', join(root, 'dist', 'packs'));

    const held = new ClassicLevel(locked);
    try {
      await held.open();
      const result = await runClean(root);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, /legacy/);
      assert.match(result.stderr, /dist[/\\]packs/);
      assert.match(result.stderr, /Nothing was removed/);
      assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    } finally {
      await held.close();
    }
  });

  it('Should clean closed packs from the current CLI with stale LOCK files, damaged packs and no source', async function () {
    const root = await temporaryProject();
    const source = join(root, 'src', 'packs', 'gear');
    await mkdir(source, { recursive: true });
    await writeFile(
      join(source, 'item.yaml'),
      "_id: packTestItem0001\n_key: '!items!packTestItem0001'\nname: Test Item\ntype: gear\n",
    );
    const gear = join(root, 'build', 'packs', 'gear');
    await compilePack(source, gear, { yaml: true, recursive: true, log: false });
    assert.ok((await stat(join(gear, 'LOCK'))).isFile());

    const database = new ClassicLevel(gear, { valueEncoding: 'json' });
    try {
      await database.open();
      assert.equal((await database.get('!items!packTestItem0001')).name, 'Test Item');
    } finally {
      await database.close();
    }
    assert.ok((await stat(join(gear, 'LOCK'))).isFile());

    const stale = join(root, 'build', 'packs', 'stale');
    await mkdir(stale, { recursive: true });
    await writeFile(join(stale, 'LOCK'), '');
    const damaged = await closedPack(root, 'damaged');
    await writeFile(join(damaged, 'CURRENT'), 'damaged');
    const incomplete = await closedPack(root, 'incomplete');
    await rm(join(incomplete, 'CURRENT'));

    await mkdir(join(root, 'dist'), { recursive: true });
    await writeFile(join(root, 'dist', 'old.js'), 'old');
    await assertCleaned(root);
    await assertCleaned(root);
  });

  it('Should cleanup repeatedly when output directories are missing', async function () {
    const root = await temporaryProject();
    await assertCleaned(root);

    await mkdir(join(root, 'build'), { recursive: true });
    await mkdir(join(root, 'dist'), { recursive: true });
    await writeFile(join(root, 'build', 'system.json'), 'generated');
    await writeFile(join(root, 'dist', 'bundle.js'), 'generated');
    await assertCleaned(root);
    await assertCleaned(root);
  });

  it('Should recheck pack locks when deleting after the preflight', async function () {
    const root = await temporaryProject();
    const pack = await closedPack(root, 'gear');
    const packsDir = join(root, 'build', 'packs');
    assert.deepEqual(await packsInUse(packsDir), []);

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      await assert.rejects(destroyGeneratedPacks(join(root, 'build')), (error) => error.code === 'LEVEL_LOCKED');
      assert.equal(await held.get('sentinel'), 'Original');
    } finally {
      await held.close();
    }
  });

  it('Should refuse inspection when /proc is unavailable instead of treating packs as idle', async function () {
    const root = await temporaryProject();
    await closedPack(root, 'gear');
    await assert.rejects(
      packsInUse(join(root, 'build', 'packs'), join(root, 'no-proc')),
      /Cannot check for open packs without \/proc/,
    );
  });

  it('Should refuse every removal using shared diagnostics that name open packs', async function () {
    const root = await temporaryProject();
    await mkdir(join(root, 'build', 'packs', 'gear'), { recursive: true });
    await mkdir(join(root, 'dist', 'packs', 'spells'), { recursive: true });
    const buildFile = join(root, 'build', 'system.json');
    const distFile = join(root, 'dist', 'bundle.js');
    await writeFile(buildFile, 'generated');
    await writeFile(distFile, 'generated');
    const { path, log } = await fakeCli(root, { status: 'in-use', packs: ['gear'] });

    const result = await runClean(root, { PATH: path });

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Foundry has gear open in build[/\\]packs/);
    assert.match(result.stderr, /Nothing was removed/);
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
    assert.equal(await readFile(distFile, 'utf8'), 'generated');
    const calls = (await readFile(log, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.deepEqual(calls, [
      ['--json', join('dist', 'packs')],
      ['--json', join('build', 'packs')],
    ]);
  });

  it('Should refuse every removal when shared inspection is unavailable', async function () {
    const root = await temporaryProject();
    await mkdir(join(root, 'build', 'packs', 'gear'), { recursive: true });
    const buildFile = join(root, 'build', 'system.json');
    await writeFile(buildFile, 'generated');
    const { path } = await fakeCli(root, {
      status: 'unavailable',
      reason: 'Cannot see the host processes from inside a container or sandbox.',
    });

    const result = await runClean(root, { PATH: path });

    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Cannot check for open packs in build[/\\]packs/);
    assert.match(result.stderr, /Cannot see the host processes from inside a container or sandbox/);
    assert.match(result.stderr, /Nothing was removed/);
    assert.match(result.stderr, /Return the world to Setup/);
    assert.equal(await readFile(buildFile, 'utf8'), 'generated');
  });

  it('Should refuse a held pack behind a symlinked entry through the local fallback', async function () {
    const root = await temporaryProject();
    const target = await closedPack(root, 'gear', join(root, 'external'));
    await mkdir(join(root, 'build', 'packs'), { recursive: true });
    await symlink(target, join(root, 'build', 'packs', 'linked'), 'dir');

    const held = new ClassicLevel(target);
    try {
      await held.open();
      const result = await runClean(root);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, /Foundry has linked open in build[/\\]packs/);
      assert.equal(await held.get('sentinel'), 'Original');
    } finally {
      await held.close();
    }
  });

  it('Should report unavailable when the shared CLI is missing and local /proc is unavailable', async function () {
    const root = await temporaryProject();
    await closedPack(root, 'gear');

    const result = await inspectPacks(join(root, 'build', 'packs'), {
      command: join(root, 'missing-bin', 'foundry-packs-in-use'),
      proc: join(root, 'no-proc'),
    });

    assert.equal(result.status, 'unavailable');
    assert.match(result.reason, /Cannot check for open packs without \/proc/);
  });

  it('Should unlink a symlinked build directory without deleting its target', async function () {
    const root = await temporaryProject();
    const target = await closedPack(root, 'gear', join(root, 'external', 'packs'));
    await symlink(join(root, 'external'), join(root, 'build'), 'dir');

    await assertCleaned(root);
    assert.equal(await readSentinel(target), 'Original');
  });

  it('Should unlink a symlinked dist directory without deleting its target', async function () {
    const root = await temporaryProject();
    const target = await closedPack(root, 'gear', join(root, 'external', 'packs'));
    await symlink(join(root, 'external'), join(root, 'dist'), 'dir');

    await assertCleaned(root);
    assert.equal(await readSentinel(target), 'Original');
  });

  it('Should unlink a symlinked packs directory without deleting its target', async function () {
    const root = await temporaryProject();
    const target = await closedPack(root, 'gear', join(root, 'external', 'packs'));
    await mkdir(join(root, 'build'), { recursive: true });
    await symlink(join(root, 'external', 'packs'), join(root, 'build', 'packs'), 'dir');

    await assertCleaned(root);
    assert.equal(await readSentinel(target), 'Original');
  });

  it('Should unlink a symlinked pack entry without deleting its target', async function () {
    const root = await temporaryProject();
    const target = await closedPack(root, 'gear', join(root, 'external'));
    await mkdir(join(root, 'build', 'packs'), { recursive: true });
    await writeFile(join(root, 'build', 'system.json'), 'generated');
    await symlink(target, join(root, 'build', 'packs', 'linked'), 'dir');

    await assertCleaned(root);
    assert.equal(await readSentinel(target), 'Original');
  });
});
