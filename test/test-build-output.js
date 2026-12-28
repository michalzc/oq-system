import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, open, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { runTool } from './helpers/pack-tooling.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PACK_ITEM_KEY = '!items!packTestItem0001';
const PACK_ITEM_NAME = 'Source Pack Item';
const cleanups = [];

async function writeProjectFile(root, name, content) {
  const path = join(root, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

async function copyProjectFiles(root) {
  for (const name of ['vite.config.js', 'package.json']) {
    await cp(join(ROOT, name), join(root, name));
  }
  for (const name of [
    'build-packs.mjs',
    'pack-locks.mjs',
    'pack-sources.mjs',
    'vite-plugin-system-meta.mjs',
    'vite-plugin-clean-output.mjs',
  ]) {
    await mkdir(join(root, 'tools'), { recursive: true });
    await cp(join(ROOT, 'tools', name), join(root, 'tools', name));
  }
  await symlink(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
}

async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), 'oq-build-output-'));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  await copyProjectFiles(root);
  await writeProjectFile(
    root,
    'src/system.yaml',
    [
      'id: oq',
      'title: OQ Test System',
      'description: Build output fixture',
      'version: 0.0.0',
      'compatibility:',
      '  minimum: 14',
      '  verified: 14',
      'esmodules:',
      '  - module/oq.js',
      'styles:',
      '  - styles/oq.css',
      'packs:',
      '  - name: gear',
      '    path: packs/gear',
      '    type: Item',
      '',
    ].join('\n'),
  );
  await writeProjectFile(root, 'src/lang/en.yaml', 'OQ:\n  Test: Test\n');
  await writeProjectFile(root, 'src/styles/oq.less', '@color: #123456;\n.oq-test {\n  color: @color;\n}\n');
  await writeProjectFile(
    root,
    'src/module/oq.js',
    "import './helper.js';\nimport '../styles/oq.less';\n\nexport const oq = 'oq-build-fixture';\n",
  );
  await writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper';\n");
  await writeProjectFile(root, 'src/public/templates/probe.hbs', '<p>Probe</p>\n');
  await writeProjectFile(root, 'src/public/assets/remove-me.txt', 'remove me\n');
  await writeProjectFile(
    root,
    'src/packs/gear/item.yaml',
    `_id: packTestItem0001\n_key: '${PACK_ITEM_KEY}'\nname: ${PACK_ITEM_NAME}\ntype: gear\n`,
  );
  return root;
}

async function buildPacks(root) {
  const result = await runTool(join(root, 'tools', 'build-packs.mjs'), root);
  assert.equal(result.code, 0, result.stderr);
}

function runProcess(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env },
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
    child.once('error', reject);
    child.once('exit', (code) => resolve({ code, stdout, stderr }));
  });
}

function runVite(root, args = []) {
  return runProcess(process.execPath, [VITE, 'build', ...args], root);
}

async function buildCode(root, args = []) {
  const result = await runVite(root, args);
  assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
  return result;
}

async function readPackItem(destination, key) {
  const database = new ClassicLevel(destination, { createIfMissing: false, valueEncoding: 'json' });
  try {
    await database.open();
    return await database.get(key);
  } finally {
    await database.close();
  }
}

async function snapshot(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await snapshot(path, name)));
    } else {
      files.push([name, await readFile(path)]);
    }
  }
  return files.sort(([left], [right]) => left.localeCompare(right));
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const killTimer = setTimeout(() => child.kill('SIGKILL'), 2000);
  await exited;
  clearTimeout(killTimer);
}

async function startWatcher(root) {
  const logPath = join(root, 'watch.log');
  const log = await open(logPath, 'w');
  const child = spawn(process.execPath, [VITE, 'build', '--watch'], {
    cwd: root,
    env: { ...process.env },
    // File-backed output also captures logs while the native watcher is idle.
    stdio: ['ignore', log.fd, log.fd],
  });
  cleanups.push(async () => {
    await stopChild(child);
    await log.close();
  });
  let output = '';
  async function readOutput() {
    output = await readFile(logPath, 'utf8');
    return output;
  }
  const buildCount = () => [...output.matchAll(/built in /g)].length;
  async function waitForBuild(previous = 0) {
    const deadline = Date.now() + 15000;
    while (buildCount() <= previous && child.exitCode === null && child.signalCode === null && Date.now() < deadline) {
      await delay(50);
      await readOutput();
    }
    assert.ok(buildCount() > previous, `Watch build did not finish:\n${await readOutput()}`);
    // Allow the watcher to settle before making the next independent change.
    await delay(200);
    await readOutput();
  }
  async function change(action) {
    const previous = buildCount();
    await action();
    await waitForBuild(previous);
  }
  return { change, waitForBuild };
}

describe('Vite output cleanup build', function () {
  this.timeout(60000);

  afterEach(async function () {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it('Should remove stale generated and public output while preserving compiled packs in full and standalone builds', async function () {
    const root = await createFixture();
    const pack = join(root, 'build', 'packs', 'gear');

    await buildPacks(root);
    await buildCode(root);

    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.ok((await stat(join(root, 'build', 'styles', 'oq.css'))).isFile());
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.equal(await readFile(join(root, 'build', 'assets', 'remove-me.txt'), 'utf8'), 'remove me\n');

    await rm(join(root, 'src', 'public', 'assets', 'remove-me.txt'));
    await mkdir(join(root, 'build', 'old', 'nested'), { recursive: true });
    await writeFile(join(root, 'build', 'stale-generated.txt'), 'stale');
    await writeFile(join(root, 'build', 'module', 'stale-chunk-abc123.js'), 'stale');
    await writeFile(join(root, 'build', 'old', 'nested', 'file.txt'), 'stale');

    await buildCode(root);

    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(root, 'build', 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'stale-generated.txt')), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'module', 'stale-chunk-abc123.js')), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'old')), { code: 'ENOENT' });
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.ok((await stat(join(root, 'build', 'styles', 'oq.css'))).isFile());
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'templates', 'probe.hbs'))).isFile());
  });

  it('Should remove removed and stale output on watch rebuilds while preserving compiled packs', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);

    await watcher.waitForBuild();
    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.equal(await readFile(join(root, 'build', 'assets', 'remove-me.txt'), 'utf8'), 'remove me\n');

    await writeFile(join(root, 'build', 'stale-watch.txt'), 'stale');
    const probe = join(root, 'src', 'public', 'templates', 'probe.hbs');
    await watcher.change(() => writeFile(probe, '<p>Changed</p>\n'));

    assert.equal(await readFile(join(root, 'build', 'templates', 'probe.hbs'), 'utf8'), '<p>Changed</p>\n');
    await assert.rejects(stat(join(root, 'build', 'stale-watch.txt')), { code: 'ENOENT' });
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);

    await watcher.change(() => rm(join(root, 'src', 'public', 'assets', 'remove-me.txt')));
    await assert.rejects(stat(join(root, 'build', 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should clean only its output directory and leave the default build untouched', async function () {
    const root = await createFixture();
    await buildPacks(root);
    await buildCode(root);
    const defaultBuild = join(root, 'build');
    const defaultPack = join(defaultBuild, 'packs', 'gear');
    assert.equal((await readPackItem(defaultPack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);

    const custom = join(root, 'custom');
    await cp(defaultBuild, custom, { recursive: true });
    await mkdir(join(custom, 'old', 'nested'), { recursive: true });
    await mkdir(join(custom, '.git'), { recursive: true });
    await writeFile(join(custom, 'stale.txt'), 'stale');
    await writeFile(join(custom, 'old', 'nested', 'file.txt'), 'stale');
    await writeFile(join(custom, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    await writeFile(join(defaultBuild, 'guard.txt'), 'keep');
    const before = await snapshot(defaultBuild);

    await buildCode(root, ['--outDir', 'custom']);

    assert.equal((await readPackItem(join(custom, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(custom, 'stale.txt')), { code: 'ENOENT' });
    await assert.rejects(stat(join(custom, 'old')), { code: 'ENOENT' });
    assert.equal(await readFile(join(custom, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/main\n');
    assert.ok((await stat(join(custom, 'module', 'oq.js'))).isFile());
    assert.deepEqual(await snapshot(defaultBuild), before);

    const programmatic = join(root, 'programmatic');
    await cp(defaultBuild, programmatic, { recursive: true });
    await writeFile(join(programmatic, 'stale-programmatic.txt'), 'stale');
    await writeProjectFile(
      root,
      'run-build.mjs',
      [
        "import { build } from 'vite';",
        '',
        'await build({',
        '  root: process.cwd(),',
        "  configFile: 'vite.config.js',",
        "  logLevel: 'silent',",
        '  build: { rolldownOptions: { output: { dir: process.argv[2] } } },',
        '});',
        '',
      ].join('\n'),
    );
    const result = await runProcess(process.execPath, [join(root, 'run-build.mjs'), programmatic], root);
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);

    assert.equal((await readPackItem(join(programmatic, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(programmatic, 'stale-programmatic.txt')), { code: 'ENOENT' });
    assert.ok((await stat(join(programmatic, 'module', 'oq.js'))).isFile());
    assert.deepEqual(await snapshot(defaultBuild), before);
    assert.equal((await readPackItem(defaultPack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should leave compiled packs intact when a build fails', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);

    await writeProjectFile(root, 'src/module/oq.js', "import '../styles/oq.less';\nexport const broken = ;\n");
    const result = await runVite(root);

    assert.notEqual(result.code, 0, 'expected the broken entry to fail the build');
    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should not delete packs when --emptyOutDir is passed', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);
    await writeFile(join(root, 'build', 'stale-empty-flag.txt'), 'stale');

    await buildCode(root, ['--emptyOutDir']);

    assert.equal((await readPackItem(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(root, 'build', 'stale-empty-flag.txt')), { code: 'ENOENT' });
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
  });
});
