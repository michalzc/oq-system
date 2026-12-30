// Stale-output cleanup and Vite watch mode: new, renamed, deleted and atomically replaced assets, templates, catalogs,
// metadata and code, and recovery after failed builds.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, open, readdir, readFile, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { BUILD_MANIFEST } from '../tools/vite-plugin-clean-output.mjs';
import { runCodeBuild } from '../tools/verify-build.mjs';
import { readLevelDB, runProcess, runTool } from './helpers/pack-tooling.js';
import { atomicWrite, snapshotDirectory as snapshot, writeProjectFile } from './helpers/project-fixtures.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PACK_ITEM_KEY = '!items!packTestItem0001';
const PACK_ITEM_NAME = 'Source Pack Item';
const cleanups = [];

async function readBuiltJson(root, name) {
  return JSON.parse(await readFile(join(root, 'build', name), 'utf8'));
}

async function copyProjectFiles(root) {
  for (const name of ['vite.config.js', 'package.json']) {
    await cp(join(ROOT, name), join(root, name));
  }
  for (const name of [
    'build-packs.mjs',
    'cli-flags.mjs',
    'compile-packs.mjs',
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
  const failureCount = () => [...output.matchAll(/Build failed with /g)].length;
  const alive = () => child.exitCode === null && child.signalCode === null;
  async function waitFor(predicate, message, timeout = 15000) {
    const deadline = Date.now() + timeout;
    await readOutput();
    while (!predicate() && alive() && Date.now() < deadline) {
      await delay(50);
      await readOutput();
    }
    assert.ok(predicate(), `${message}:\n${await readOutput()}`);
    // Allow the watcher to settle before making the next independent change.
    await delay(200);
    await readOutput();
  }
  async function waitForBuild(previous = 0) {
    await waitFor(() => buildCount() > previous, 'Watch build did not finish');
  }
  async function change(action) {
    const previous = buildCount();
    await action();
    await waitForBuild(previous);
  }
  async function fail(action) {
    const previousBuild = buildCount();
    const previousFailure = failureCount();
    await action();
    await waitFor(() => failureCount() > previousFailure, 'Watch build did not fail');
    assert.equal(buildCount(), previousBuild, `Failed watch build unexpectedly succeeded:\n${await readOutput()}`);
    assert.ok(alive(), `Watcher exited after a failed build:\n${await readOutput()}`);
  }
  return { change, waitForBuild, fail, alive };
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

  it('Should let verify:build build into its own directory while a watcher runs', async function () {
    const root = await createFixture();
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();
    const before = await snapshot(join(root, 'build'));
    const outDir = await mkdtemp(join(tmpdir(), 'oq-verify-watch-'));
    cleanups.push(() => rm(outDir, { recursive: true, force: true }));

    runCodeBuild(root, outDir);

    assert.ok((await stat(join(outDir, 'module', 'oq.js'))).isFile());
    assert.deepEqual(await snapshot(join(root, 'build')), before);
    assert.ok(watcher.alive());
  });

  it('Should watch YAML catalogs for creation, edit, rename, deletion and atomic replacement', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const langDir = join(root, 'src', 'lang');
    const builtLangDir = join(root, 'build', 'lang');
    assert.deepEqual(await readBuiltJson(root, 'lang/en.json'), { OQ: { Test: 'Test' } });

    await watcher.change(() => writeProjectFile(root, 'src/lang/new.yaml', 'OQ:\n  New: Created\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/new.json'), { OQ: { New: 'Created' } });

    await watcher.change(() => writeProjectFile(root, 'src/lang/new.yaml', 'OQ:\n  New: Edited\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/new.json'), { OQ: { New: 'Edited' } });

    await watcher.change(() => rename(join(langDir, 'new.yaml'), join(langDir, 'renamed.yaml')));
    assert.deepEqual(await readBuiltJson(root, 'lang/renamed.json'), { OQ: { New: 'Edited' } });
    await assert.rejects(stat(join(builtLangDir, 'new.json')), { code: 'ENOENT' });

    await watcher.change(() => rm(join(langDir, 'renamed.yaml')));
    await assert.rejects(stat(join(builtLangDir, 'renamed.json')), { code: 'ENOENT' });
    assert.deepEqual(await readdir(builtLangDir), ['en.json']);

    await watcher.change(() => atomicWrite(join(langDir, 'en.yaml'), 'OQ:\n  Test: Atomic replacement\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/en.json'), { OQ: { Test: 'Atomic replacement' } });

    const systemPath = join(root, 'src', 'system.yaml');
    const systemSource = await readFile(systemPath, 'utf8');
    await watcher.change(() => atomicWrite(systemPath, systemSource.replace('version: 0.0.0', 'version: 1.2.3')));
    const manifest = await readBuiltJson(root, 'system.json');
    assert.equal(manifest.version, '1.2.3');
    assert.equal(manifest.id, 'oq');

    await watcher.change(() => writeProjectFile(root, 'src/lang/en.yaml', 'OQ:\n  Test: After replacement\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/en.json'), { OQ: { Test: 'After replacement' } });
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should watch nested public assets and templates for creation, edit, rename and deletion', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const cases = [
      ['src/public/templates/new/nested/partial.hbs', 'templates/new/nested/partial.hbs', '<p>New partial</p>\n'],
      [
        'src/public/assets/new/nested/icon.svg',
        'assets/new/nested/icon.svg',
        '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
      ],
    ];
    for (const [sourceName, builtName, initial] of cases) {
      await mkdir(join(root, dirname(sourceName)), { recursive: true });
      // Vite 8.4.2's native watcher needs a turn to start watching newly created directories;
      // creating the file in the same tick races with that registration.
      await delay(150);
      await watcher.change(() => writeFile(join(root, sourceName), initial));
      assert.equal(await readFile(join(root, 'build', builtName), 'utf8'), initial);

      const edited = `${initial}<!-- edited -->\n`;
      await watcher.change(() => writeProjectFile(root, sourceName, edited));
      assert.equal(await readFile(join(root, 'build', builtName), 'utf8'), edited);

      const renamedSource = sourceName.replace('/nested/', '/nested/renamed-');
      const renamedBuilt = builtName.replace('/nested/', '/nested/renamed-');
      await watcher.change(() => rename(join(root, sourceName), join(root, renamedSource)));
      assert.equal(await readFile(join(root, 'build', renamedBuilt), 'utf8'), edited);
      await assert.rejects(stat(join(root, 'build', builtName)), { code: 'ENOENT' });

      await watcher.change(() => rm(join(root, renamedSource)));
      await assert.rejects(stat(join(root, 'build', renamedBuilt)), { code: 'ENOENT' });
    }
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should rebuild after atomic replacement of nested public assets and templates with a follow-up edit', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const cases = [
      ['src/public/templates/nested/partial.hbs', 'templates/nested/partial.hbs', '<p>Nested partial</p>\n'],
      ['src/public/assets/nested/icon.svg', 'assets/nested/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>\n'],
    ];
    for (const [sourceName, builtName, initial] of cases) {
      await mkdir(join(root, dirname(sourceName)), { recursive: true });
      await delay(150);
      await watcher.change(() => writeFile(join(root, sourceName), initial));
      assert.equal(await readFile(join(root, 'build', builtName), 'utf8'), initial);

      const replaced = `${initial}<!-- atomic replacement -->\n`;
      await watcher.change(() => atomicWrite(join(root, sourceName), replaced));
      assert.equal(await readFile(join(root, 'build', builtName), 'utf8'), replaced);

      const followUp = `${initial}<!-- follow-up edit -->\n`;
      await watcher.change(() => writeProjectFile(root, sourceName, followUp));
      assert.equal(await readFile(join(root, 'build', builtName), 'utf8'), followUp);
      assert.deepEqual(await readdir(join(root, 'build', dirname(builtName))), [builtName.split('/').at(-1)]);
    }
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should rebuild after atomic replacement of the code entry and a follow-up edit', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const entry = join(root, 'src', 'module', 'oq.js');
    const original = await readFile(entry, 'utf8');
    const replacedMarker = 'watch-entry-replaced-marker';
    await watcher.change(() => atomicWrite(entry, `${original}\nexport const watchMarker = '${replacedMarker}';\n`));
    assert.ok((await readFile(join(root, 'build', 'module', 'oq.js'), 'utf8')).includes(replacedMarker));

    const followUpMarker = 'watch-entry-follow-up-marker';
    await watcher.change(() => writeFile(entry, `${original}\nexport const watchMarker = '${followUpMarker}';\n`));
    const built = await readFile(join(root, 'build', 'module', 'oq.js'), 'utf8');
    assert.ok(built.includes(followUpMarker));
    assert.ok(!built.includes(replacedMarker));
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should preserve live output and recover after failed watch builds', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const liveBefore = await snapshot(join(root, 'build'));
    const badCatalog = join(root, 'src', 'lang', 'bad.yaml');
    await watcher.fail(() => writeFile(badCatalog, 'broken: [unclosed\n'));
    assert.deepEqual(await snapshot(join(root, 'build')), liveBefore);
    await assert.rejects(stat(join(root, 'build', 'lang', 'bad.json')), { code: 'ENOENT' });
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(() => writeFile(badCatalog, 'fixed: true\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/bad.json'), { fixed: true });

    await watcher.change(() => writeFile(join(root, 'src', 'lang', 'after.yaml'), 'name: After recovery\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/after.json'), { name: 'After recovery' });

    const entry = join(root, 'src', 'module', 'oq.js');
    const originalEntry = await readFile(entry, 'utf8');
    const beforeSyntax = await snapshot(join(root, 'build'));
    await watcher.fail(() => writeFile(entry, 'export const broken = ;\n'));
    assert.deepEqual(await snapshot(join(root, 'build')), beforeSyntax);
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(() => writeFile(entry, originalEntry));
    assert.ok((await readFile(join(root, 'build', 'module', 'oq.js'), 'utf8')).includes('oq-build-fixture'));
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should preserve live output and recover when metadata YAML is not a mapping', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();

    const liveBefore = await snapshot(join(root, 'build'));
    const emptyCatalog = join(root, 'src', 'lang', 'empty.yaml');
    await watcher.fail(() => writeFile(emptyCatalog, '  \n\n'));
    assert.deepEqual(await snapshot(join(root, 'build')), liveBefore);
    await assert.rejects(stat(join(root, 'build', 'lang', 'empty.json')), { code: 'ENOENT' });
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(() => writeFile(emptyCatalog, 'OQ:\n  Recovered: true\n'));
    assert.deepEqual(await readBuiltJson(root, 'lang/empty.json'), { OQ: { Recovered: true } });

    const systemPath = join(root, 'src', 'system.yaml');
    const systemSource = await readFile(systemPath, 'utf8');
    const beforeSequence = await snapshot(join(root, 'build'));
    await watcher.fail(() => writeFile(systemPath, '- not\n- a mapping\n'));
    assert.deepEqual(await snapshot(join(root, 'build')), beforeSequence);
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(() => writeFile(systemPath, systemSource));
    assert.equal((await readBuiltJson(root, 'system.json')).id, 'oq');
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
  });

  it('Should preserve live output and recover when a public path is protected or a public symlink is broken', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    const watcher = await startWatcher(root);
    await watcher.waitForBuild();
    await writeFile(join(root, 'build', 'unrelated.txt'), 'keep');

    const liveBefore = await snapshot(join(root, 'build'));
    const protectedPublic = join(root, 'src', 'public', 'packs');
    await watcher.fail(() => writeProjectFile(root, 'src/public/packs', 'hijacked public file\n'));
    assert.deepEqual(await snapshot(join(root, 'build')), liveBefore);
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(async () => {
      await rm(protectedPublic);
      await writeProjectFile(root, 'src/public/assets/after-protected.txt', 'after protected\n');
    });
    assert.equal(await readFile(join(root, 'build', 'assets', 'after-protected.txt'), 'utf8'), 'after protected\n');
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);

    const afterProtected = await snapshot(join(root, 'build'));
    const brokenLink = join(root, 'src', 'public', 'assets', 'broken-link.txt');
    await watcher.fail(() => symlink('missing-target.txt', brokenLink));
    assert.deepEqual(await snapshot(join(root, 'build')), afterProtected);
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
    assert.ok(watcher.alive());

    await watcher.change(async () => {
      await rm(brokenLink);
      await writeProjectFile(root, 'src/public/assets/recovered.txt', 'recovered\n');
    });
    assert.equal(await readFile(join(root, 'build', 'assets', 'recovered.txt'), 'utf8'), 'recovered\n');
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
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

  it('Should leave compiled packs and live output untouched when public preflight fails', async function () {
    const root = await createFixture();
    await buildPacks(root);
    const pack = join(root, 'build', 'packs', 'gear');
    await buildCode(root);
    const before = await snapshot(join(root, 'build'));

    await writeProjectFile(root, 'src/public/packs/gear/CURRENT', 'not a pack\n');
    let result = await runVite(root);
    assert.notEqual(result.code, 0, 'expected the protected public path to fail the build');
    assert.match(result.stderr, /Refusing to copy public path 'packs/);
    assert.deepEqual(await snapshot(join(root, 'build')), before);

    await rm(join(root, 'src', 'public', 'packs'), { recursive: true, force: true });
    await symlink('missing-target.txt', join(root, 'src', 'public', 'assets', 'broken.txt'));
    result = await runVite(root);
    assert.notEqual(result.code, 0, 'expected the broken public symlink to fail the build');
    assert.match(result.stderr, /broken or unreadable symlink/);
    assert.deepEqual(await snapshot(join(root, 'build')), before);

    await rm(join(root, 'src', 'public', 'assets', 'broken.txt'));
    await buildCode(root);
    assert.equal((await readLevelDB(pack, PACK_ITEM_KEY)).name, PACK_ITEM_NAME);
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
