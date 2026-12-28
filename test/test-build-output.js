import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, open, readdir, readFile, readlink, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { BUILD_MANIFEST } from '../tools/vite-plugin-clean-output.mjs';
import { readLevelDB, runProcess, runTool } from './helpers/pack-tooling.js';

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
    "import '../styles/oq.less';\n\nexport const oq = 'oq-build-fixture';\nexport const loadHelper = () => import('./helper.js');\n",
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

function twoOutputConfig() {
  return [
    "import { defineConfig } from 'vite';",
    "import { cleanOutput } from './tools/vite-plugin-clean-output.mjs';",
    "import { systemMeta } from './tools/vite-plugin-system-meta.mjs';",
    '',
    'export default defineConfig({',
    "  publicDir: 'src/public',",
    '  plugins: [systemMeta(), cleanOutput()],',
    '  build: {',
    "    outDir: 'build/',",
    '    emptyOutDir: false,',
    '    minify: true,',
    '    sourcemap: true,',
    '    lib: {',
    "      name: 'oq-system',",
    "      entry: 'src/module/oq.js',",
    "      formats: ['es'],",
    "      fileName: () => 'module/oq.js',",
    "      cssFileName: 'styles/oq',",
    '    },',
    '    rolldownOptions: {',
    '      external: [/^\\/systems\\/oq\\//, /^\\/ui\\//, /^\\.\\.\\/assets\\//],',
    '      output: [',
    "        { dir: 'out-a', chunkFileNames: 'module/[name]-[hash].js', keepNames: true },",
    "        { dir: 'out-b', chunkFileNames: 'module/[name]-[hash].js', keepNames: true },",
    '      ],',
    '    },',
    '  },',
    '});',
    '',
  ].join('\n');
}

async function buildPacks(root) {
  const result = await runTool(join(root, 'tools', 'build-packs.mjs'), root);
  assert.equal(result.code, 0, result.stderr);
}

function runVite(root, args = []) {
  return runProcess(process.execPath, [VITE, 'build', ...args], { cwd: root });
}

async function buildCode(root, args = []) {
  const result = await runVite(root, args);
  assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
  return result;
}

async function helperChunks(root, output = 'build') {
  const names = await readdir(join(root, output, 'module'));
  return names.filter((name) => /^helper-.*\.js$/.test(name)).sort();
}

async function snapshot(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      files.push([name, `symlink:${await readlink(path)}`]);
    } else if (entry.isDirectory()) {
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

  it('Should remove stale generated and public output while preserving compiled packs and unrelated files in full and standalone builds', async function () {
    const root = await createFixture();
    const pack = join(root, 'build', 'packs', 'gear');
    await writeProjectFile(root, 'src/public/old/nested/file.txt', 'old\n');

    await buildPacks(root);
    await buildCode(root);

    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.ok((await stat(join(root, 'build', 'styles', 'oq.css'))).isFile());
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.ok((await stat(join(root, 'build', BUILD_MANIFEST))).isFile());
    assert.equal(await readFile(join(root, 'build', 'assets', 'remove-me.txt'), 'utf8'), 'remove me\n');
    assert.ok((await stat(join(root, 'build', 'old', 'nested', 'file.txt'))).isFile());
    const [firstChunk] = await helperChunks(root);
    assert.ok(firstChunk, 'expected a hashed helper chunk');

    await mkdir(join(root, 'build', 'user', 'nested'), { recursive: true });
    await writeFile(join(root, 'build', 'user', 'nested', 'note.txt'), 'keep');
    await writeFile(join(root, 'build', 'module', 'user-note.js'), 'keep');
    await writeFile(join(root, 'build', 'unrelated.txt'), 'keep');
    await rm(join(root, 'src', 'public', 'assets', 'remove-me.txt'));
    await rm(join(root, 'src', 'public', 'old'), { recursive: true, force: true });
    await writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper-v2';\n");

    await buildCode(root);

    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(root, 'build', 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'old')), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'module', firstChunk)), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'build', 'module', `${firstChunk}.map`)), { code: 'ENOENT' });
    const secondChunks = await helperChunks(root);
    assert.equal(secondChunks.length, 1);
    assert.notEqual(secondChunks[0], firstChunk);
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.ok((await stat(join(root, 'build', 'styles', 'oq.css'))).isFile());
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'templates', 'probe.hbs'))).isFile());
    assert.equal(await readFile(join(root, 'build', 'unrelated.txt'), 'utf8'), 'keep');
    assert.equal(await readFile(join(root, 'build', 'module', 'user-note.js'), 'utf8'), 'keep');
    assert.equal(await readFile(join(root, 'build', 'user', 'nested', 'note.txt'), 'utf8'), 'keep');
  });

  it('Should remove removed and stale output on watch rebuilds while preserving compiled packs and unrelated files', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);

    await watcher.waitForBuild();
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.equal(await readFile(join(root, 'build', 'assets', 'remove-me.txt'), 'utf8'), 'remove me\n');
    const [firstChunk] = await helperChunks(root);
    assert.ok(firstChunk, 'expected a hashed helper chunk');

    await writeFile(join(root, 'build', 'unrelated-watch.txt'), 'keep');
    await watcher.change(() =>
      writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper-watch';\n"),
    );

    await assert.rejects(stat(join(root, 'build', 'module', firstChunk)), { code: 'ENOENT' });
    const [secondChunk] = await helperChunks(root);
    assert.ok(secondChunk && secondChunk !== firstChunk);
    assert.ok((await stat(join(root, 'build', 'system.json'))).isFile());
    assert.ok((await stat(join(root, 'build', 'lang', 'en.json'))).isFile());
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.equal(await readFile(join(root, 'build', 'unrelated-watch.txt'), 'utf8'), 'keep');

    await watcher.change(() => rm(join(root, 'src', 'public', 'assets', 'remove-me.txt')));

    await assert.rejects(stat(join(root, 'build', 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.equal(await readFile(join(root, 'build', 'unrelated-watch.txt'), 'utf8'), 'keep');
  });

  it('Should clean only its output directory and leave the default build untouched', async function () {
    const root = await createFixture();
    await buildPacks(root);
    await buildCode(root);
    const defaultBuild = join(root, 'build');
    const defaultPack = join(defaultBuild, 'packs', 'gear');
    assert.equal((await readLevelDB(defaultPack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    const before = await snapshot(defaultBuild);

    const custom = join(root, 'custom');
    await mkdir(custom, { recursive: true });
    await cp(join(defaultBuild, 'packs'), join(custom, 'packs'), { recursive: true });
    await mkdir(join(custom, '.git'), { recursive: true });
    await writeFile(join(custom, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    await writeFile(join(custom, 'keep.txt'), 'keep');
    await mkdir(join(custom, 'user-dir'), { recursive: true });
    await writeFile(join(custom, 'user-dir', 'note.txt'), 'keep');
    await buildCode(root, ['--outDir', 'custom']);

    assert.equal((await readLevelDB(join(custom, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.equal(await readFile(join(custom, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/main\n');
    assert.equal(await readFile(join(custom, 'keep.txt'), 'utf8'), 'keep');
    assert.ok((await stat(join(custom, 'module', 'oq.js'))).isFile());
    const [customFirstChunk] = await helperChunks(root, 'custom');
    assert.ok(customFirstChunk);

    await rm(join(root, 'src', 'public', 'assets', 'remove-me.txt'));
    await writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper-custom';\n");
    await buildCode(root, ['--outDir', 'custom']);

    assert.equal((await readLevelDB(join(custom, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(custom, 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    await assert.rejects(stat(join(custom, 'module', customFirstChunk)), { code: 'ENOENT' });
    const [customSecondChunk] = await helperChunks(root, 'custom');
    assert.ok(customSecondChunk && customSecondChunk !== customFirstChunk);
    assert.equal(await readFile(join(custom, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/main\n');
    assert.equal(await readFile(join(custom, 'keep.txt'), 'utf8'), 'keep');
    assert.equal(await readFile(join(custom, 'user-dir', 'note.txt'), 'utf8'), 'keep');
    assert.ok((await stat(join(custom, 'module', 'oq.js'))).isFile());
    assert.deepEqual(await snapshot(defaultBuild), before);

    const programmatic = join(root, 'programmatic');
    await mkdir(programmatic, { recursive: true });
    await cp(join(defaultBuild, 'packs'), join(programmatic, 'packs'), { recursive: true });
    await writeFile(join(programmatic, 'keep.txt'), 'keep');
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
    let result = await runProcess(process.execPath, [join(root, 'run-build.mjs'), programmatic], { cwd: root });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    assert.equal((await readLevelDB(join(programmatic, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.equal(await readFile(join(programmatic, 'keep.txt'), 'utf8'), 'keep');
    assert.ok((await stat(join(programmatic, 'module', 'oq.js'))).isFile());
    const [programmaticFirstChunk] = await helperChunks(root, 'programmatic');
    assert.ok(programmaticFirstChunk);

    await writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper-programmatic';\n");
    result = await runProcess(process.execPath, [join(root, 'run-build.mjs'), programmatic], { cwd: root });
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);

    assert.equal((await readLevelDB(join(programmatic, 'packs', 'gear'), PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(programmatic, 'module', programmaticFirstChunk)), { code: 'ENOENT' });
    const [programmaticSecondChunk] = await helperChunks(root, 'programmatic');
    assert.ok(programmaticSecondChunk && programmaticSecondChunk !== programmaticFirstChunk);
    assert.equal(await readFile(join(programmatic, 'keep.txt'), 'utf8'), 'keep');
    assert.ok((await stat(join(programmatic, 'module', 'oq.js'))).isFile());
    assert.deepEqual(await snapshot(defaultBuild), before);
    assert.equal((await readLevelDB(defaultPack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should leave compiled packs intact when a build fails', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);
    await writeFile(join(root, 'build', 'unrelated.txt'), 'keep');

    await writeProjectFile(root, 'src/module/oq.js', "import '../styles/oq.less';\nexport const broken = ;\n");
    const result = await runVite(root);

    assert.notEqual(result.code, 0, 'expected the broken entry to fail the build');
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.equal(await readFile(join(root, 'build', 'unrelated.txt'), 'utf8'), 'keep');
  });

  it('Should not delete packs when --emptyOutDir is passed', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);
    await writeFile(join(root, 'build', 'unrelated.txt'), 'keep');
    await rm(join(root, 'src', 'public', 'assets', 'remove-me.txt'));

    await buildCode(root, ['--emptyOutDir']);

    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    await assert.rejects(stat(join(root, 'build', 'assets', 'remove-me.txt')), { code: 'ENOENT' });
    assert.equal(await readFile(join(root, 'build', 'unrelated.txt'), 'utf8'), 'keep');
    assert.ok((await stat(join(root, 'build', 'module', 'oq.js'))).isFile());
  });

  it('Should refuse unsafe output directories and symlink aliases without changing the checkout', async function () {
    const root = await createFixture();
    await buildPacks(root);
    await buildCode(root);
    await writeFile(join(root, 'checkout-marker.txt'), 'checkout');
    await symlink(join(root, 'src'), join(root, 'alias-src'), 'dir');
    await symlink('src/newdir', join(root, 'alias-dangling-src'));
    await symlink(join(root, 'build', 'packs'), join(root, 'alias-packs'), 'dir');
    await symlink(root, join(root, 'alias-root'), 'dir');
    const before = await snapshot(root);
    const cases = [
      ['--outDir', '.'],
      ['--outDir', 'build/packs'],
      ['--outDir', 'alias-src'],
      ['--outDir', 'alias-src/nested'],
      ['--outDir', 'alias-dangling-src'],
      ['--outDir', 'alias-packs'],
      ['--outDir', 'alias-root'],
    ];

    for (const args of cases) {
      const result = await runVite(root, args);

      assert.notEqual(result.code, 0, `${args.join(' ')} should be refused`);
      assert.match(result.stderr, /Refusing unsafe Vite output directory/);
      assert.deepEqual(await snapshot(root), before, args.join(' '));
    }
  });

  it('Should refuse manifests with unsafe paths without deleting files', async function () {
    const root = await createFixture();
    await buildPacks(root);
    await buildCode(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const outside = join(root, 'outside.txt');
    await writeFile(outside, 'outside');
    await mkdir(join(root, 'build', '.git'), { recursive: true });
    await writeFile(join(root, 'build', '.git', 'HEAD'), 'ref: refs/heads/main\n');
    const unsafePaths = [
      '../outside.txt',
      outside,
      'module/../../outside.txt',
      'packs/gear',
      '.git/HEAD',
      BUILD_MANIFEST,
    ];

    for (const path of unsafePaths) {
      await writeFile(join(root, 'build', BUILD_MANIFEST), JSON.stringify({ files: [path] }));
      const before = await snapshot(root);
      const result = await runVite(root);

      assert.notEqual(result.code, 0, `${path} should be refused`);
      assert.match(result.stderr, /manifest/i);
      assert.deepEqual(await snapshot(root), before, path);
      assert.equal(await readFile(outside, 'utf8'), 'outside');
      assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    }
  });

  it('Should build and clean multiple rolldown output directories without wiping either output', async function () {
    const root = await createFixture();
    await writeProjectFile(root, 'vite.config.js', twoOutputConfig());
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);

    const outputs = ['out-a', 'out-b'];
    for (const output of outputs) {
      for (const file of [
        'module/oq.js',
        'styles/oq.css',
        'system.json',
        'lang/en.json',
        'templates/probe.hbs',
        'assets/remove-me.txt',
        BUILD_MANIFEST,
      ]) {
        assert.ok((await stat(join(root, output, file))).isFile(), `${output}/${file}`);
      }
      const [chunk] = await helperChunks(root, output);
      assert.ok(chunk, `expected a hashed helper chunk in ${output}`);
    }
    const oldChunks = await Promise.all(outputs.map(async (output) => [output, (await helperChunks(root, output))[0]]));

    await rm(join(root, 'src', 'public', 'assets', 'remove-me.txt'));
    await writeProjectFile(root, 'src/module/helper.js', "export const helper = 'helper-multi';\n");
    await buildCode(root);

    for (const [output, oldChunk] of oldChunks) {
      await assert.rejects(stat(join(root, output, 'assets', 'remove-me.txt')), { code: 'ENOENT' });
      await assert.rejects(stat(join(root, output, 'module', oldChunk)), { code: 'ENOENT' });
      const [chunk] = await helperChunks(root, output);
      assert.ok(chunk && chunk !== oldChunk);
      assert.ok((await stat(join(root, output, 'module', 'oq.js'))).isFile());
      assert.ok((await stat(join(root, output, 'system.json'))).isFile());
      assert.ok((await stat(join(root, output, 'templates', 'probe.hbs'))).isFile());
    }
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });
});
