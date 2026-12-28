import assert from 'node:assert/strict';
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';
import { releaseMetadataDiagnostics, verifyManifest, verifyReleaseMetadata } from '../tools/verify-build.mjs';
import { closedPack, fakeCli, runProcess } from './helpers/pack-tooling.js';
import { snapshotDirectory, writeProjectFile } from './helpers/project-fixtures.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

describe('tools/verify-build.mjs manifest verification', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function output() {
    const root = await mkdtemp(join(tmpdir(), 'oq-verify-manifest-'));
    roots.push(root);
    return root;
  }

  async function touch(root, path, contents = '') {
    const full = join(root, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, contents);
  }

  it('Should verify declared manifest files and pack directories', async function () {
    const root = await output();
    await touch(root, 'module/example.js');
    await touch(root, 'scripts/extra.js');
    await touch(root, 'styles/example.css');
    await touch(root, 'lang/en.json', '{}\n');
    await mkdir(join(root, 'packs/example'), { recursive: true });
    await mkdir(join(root, 'packs/default-name'), { recursive: true });
    const manifest = {
      id: 'example',
      esmodules: ['module/example.js', 'https://cdn.example/module.js'],
      scripts: ['scripts/extra.js'],
      styles: ['styles/example.css', { src: 'styles/example.css' }],
      languages: [{ lang: 'en', path: 'lang/en.json' }],
      packs: [{ name: 'example', path: 'packs/example' }, { name: 'default-name' }],
    };
    await writeFile(join(root, 'system.json'), JSON.stringify(manifest));

    assert.deepEqual(await verifyManifest(root, 'system.json'), [
      'scripts/extra.js',
      'module/example.js',
      'styles/example.css',
      'styles/example.css',
      'lang/en.json',
      'packs/example',
      'packs/default-name',
    ]);
  });

  it('Should verify package-local image assets and ignore remote URLs', async function () {
    const root = await output();
    await touch(root, 'module/example.js');
    await touch(root, 'styles/example.css');
    await touch(root, 'lang/en.json', '{}\n');
    await touch(root, 'assets/banner.png');
    await touch(root, 'assets/background.png');
    await touch(root, 'assets/media.png');
    await mkdir(join(root, 'packs/example'), { recursive: true });
    const manifest = {
      id: 'example',
      esmodules: ['module/example.js'],
      styles: ['styles/example.css'],
      languages: [{ lang: 'en', path: 'lang/en.json' }],
      background: 'systems/example/assets/background.png',
      packs: [{ name: 'example', path: 'packs/example', banner: 'systems/example/assets/banner.png' }],
      media: [{ url: 'https://example.com/banner.png', thumbnail: 'assets/media.png' }],
    };
    await writeFile(join(root, 'system.json'), JSON.stringify(manifest));

    assert.deepEqual(await verifyManifest(root), [
      'module/example.js',
      'styles/example.css',
      'lang/en.json',
      'packs/example',
      'assets/banner.png',
      'assets/background.png',
      'assets/media.png',
    ]);
  });

  it('Should verify module quickstart images and reject the wrong package namespace', async function () {
    const root = await output();
    await touch(root, 'assets/background.png');
    await touch(root, 'assets/cover.png');
    const manifest = {
      id: 'example',
      type: 'module',
      quickstart: {
        world: {
          background: 'modules/example/assets/background.png',
          cover: 'modules/example/assets/cover.png',
        },
      },
    };
    await writeFile(join(root, 'module.json'), JSON.stringify(manifest));

    assert.deepEqual(await verifyManifest(root, 'module.json'), ['assets/background.png', 'assets/cover.png']);
    await rm(join(root, 'assets/cover.png'));
    await assert.rejects(
      verifyManifest(root, 'module.json'),
      /quickstart\.world\.cover \(modules\/example\/assets\/cover\.png\) is missing/,
    );
    await writeFile(
      join(root, 'system.json'),
      JSON.stringify({ id: 'example', background: 'modules/example/assets/background.png' }),
    );
    await assert.rejects(
      verifyManifest(root),
      /background: references modules\/example\/ \(expected systems\/example\/\)/,
    );
  });

  it('Should report missing and escaping manifest paths', async function () {
    const root = await output();
    await touch(root, 'live/module.js');
    await touch(root, 'module/example.js');
    const manifest = {
      id: 'test',
      esmodules: ['module/example.js', '../live/module.js', '/module/example.js'],
      styles: ['styles/missing.css'],
      languages: [{ path: 'lang/missing.json' }],
      packs: [{ name: 'missing', path: 'packs/missing', banner: 'systems/test/assets/missing-banner.png' }],
      background: 'systems/test/assets/missing-background.png',
    };
    await writeFile(join(root, 'system.json'), JSON.stringify(manifest));

    await assert.rejects(verifyManifest(root, 'system.json'), (error) => {
      assert.match(error.message, /esmodules\[1\].*outside the output directory/);
      assert.match(error.message, /esmodules\[2\].*outside the output directory/);
      assert.match(error.message, /styles\/missing\.css.*missing/);
      assert.match(error.message, /lang\/missing\.json.*missing/);
      assert.match(error.message, /packs\[0\]\.path.*packs\/missing.*missing/);
      assert.match(error.message, /packs\[0\]\.banner.*systems\/test\/assets\/missing-banner\.png.*missing/);
      assert.match(error.message, /background.*systems\/test\/assets\/missing-background\.png.*missing/);
      return true;
    });
  });

  it('Should reject symlinks that resolve outside the output directory', async function () {
    const root = await output();
    const outside = await output();
    await touch(outside, 'module/example.js');
    await symlink(join(outside, 'module'), join(root, 'module'), 'dir');
    await writeFile(join(root, 'system.json'), JSON.stringify({ esmodules: ['module/example.js'] }));

    await assert.rejects(
      verifyManifest(root),
      /esmodules\[0\] \(module\/example\.js\) points outside the output directory/,
    );
  });

  it('Should reject a manifest symlink outside the output directory', async function () {
    const root = await output();
    const outside = await output();
    await touch(outside, 'system.json', JSON.stringify({ esmodules: [] }));
    await symlink(join(outside, 'system.json'), join(root, 'system.json'));

    await assert.rejects(verifyManifest(root), /built manifest system\.json points outside the output directory/);
  });

  it('Should require readable manifests and the right output types', async function () {
    const root = await output();
    await assert.rejects(verifyManifest(root), /cannot read built manifest system\.json/);
    await writeFile(join(root, 'system.json'), '{');
    await assert.rejects(verifyManifest(root), /cannot read built manifest system\.json/);
    await writeFile(join(root, 'system.json'), 'null');
    await assert.rejects(verifyManifest(root), /is not a JSON object/);
    await touch(root, 'module/example.js');
    await mkdir(join(root, 'packs/example'), { recursive: true });
    await writeFile(
      join(root, 'system.json'),
      JSON.stringify({
        esmodules: ['packs/example'],
        packs: [{ name: 'example', path: 'module/example.js' }],
        languages: [{ path: '' }],
      }),
    );

    await assert.rejects(verifyManifest(root), (error) => {
      assert.match(error.message, /esmodules\[0\].*not a file/);
      assert.match(error.message, /packs\[0\].*not a directory/);
      assert.match(error.message, /languages\[0\]\.path: must be a nonempty string/);
      return true;
    });
    await writeFile(join(root, 'module.json'), JSON.stringify({ esmodules: ['module/example.js'] }));
    assert.deepEqual(await verifyManifest(root, 'module.json'), ['module/example.js']);
  });

  it('Should reject malformed manifest field shapes instead of silently skipping them', async function () {
    const root = await output();
    const manifest = {
      esmodules: 'module/example.js',
      scripts: [42],
      styles: [null, { src: '' }, { href: 'styles/other.css' }],
      languages: ['lang/en.json', { path: 7 }],
      packs: [null, 'packs/example', { name: 'empty-path', path: '' }],
      media: ['https://example.com/image.png', { url: 1, thumbnail: {} }, { thumbnail: 'assets/media.png' }],
      quickstart: { world: { background: 3, cover: [] } },
      background: {},
    };
    await writeFile(join(root, 'system.json'), JSON.stringify(manifest));

    await assert.rejects(verifyManifest(root), (error) => {
      assert.match(error.message, /esmodules: must be a list/);
      assert.match(error.message, /scripts\[0\]: must be a nonempty string/);
      assert.match(error.message, /styles\[0\]: must be a nonempty string/);
      assert.match(error.message, /styles\[1\]\.src: must be a nonempty string/);
      assert.match(error.message, /styles\[2\]\.src: must be a nonempty string/);
      assert.match(error.message, /languages\[0\]\.path: must be a nonempty string/);
      assert.match(error.message, /languages\[1\]\.path: must be a nonempty string/);
      assert.match(error.message, /packs\[0\]\.path: must be a nonempty string/);
      assert.match(error.message, /packs\[1\]\.path: must be a nonempty string/);
      assert.match(error.message, /packs\[2\]\.path: must be a nonempty string/);
      assert.match(error.message, /media\[0\]\.url: must be a nonempty string/);
      assert.match(error.message, /media\[1\]\.url: must be a nonempty string/);
      assert.match(error.message, /media\[1\]\.thumbnail: must be a nonempty string/);
      assert.match(error.message, /media\[2\]\.url: must be a nonempty string/);
      assert.match(error.message, /quickstart\.world\.background: must be a nonempty string/);
      assert.match(error.message, /quickstart\.world\.cover: must be a nonempty string/);
      assert.match(error.message, /background: must be a nonempty string/);
      return true;
    });
  });

  it('Should reject non-object manifest documents and malformed top-level sections', async function () {
    const root = await output();
    await writeFile(join(root, 'system.json'), '[]');
    await assert.rejects(verifyManifest(root), /is not a JSON object/);
    await writeFile(join(root, 'system.json'), JSON.stringify({ type: 'widget' }));
    await assert.rejects(verifyManifest(root), /type: must be 'system' or 'module'/);
    await writeFile(join(root, 'system.json'), JSON.stringify({ quickstart: { world: 'invalid' } }));
    await assert.rejects(verifyManifest(root), /quickstart\.world: must be a mapping/);
    await touch(root, 'module/example.js');
    await touch(root, 'lang/en.json', '{}\n');
    await mkdir(join(root, 'packs/example'), { recursive: true });
    await writeFile(
      join(root, 'system.json'),
      JSON.stringify({
        id: 'example',
        esmodules: ['module/example.js'],
        styles: ['module/example.js'],
        languages: [{ lang: 'en', path: 'lang/en.json' }],
        packs: [{ name: 'example', path: 'packs/example' }],
        quickstart: { world: { background: null } },
      }),
    );
    assert.deepEqual(await verifyManifest(root), [
      'module/example.js',
      'module/example.js',
      'lang/en.json',
      'packs/example',
    ]);
  });
});

describe('tools/verify-build.mjs release metadata', function () {
  const releaseManifest = {
    version: '1.2.3',
    url: 'https://github.com/michalzc/oq-system',
    manifest: 'https://github.com/michalzc/oq-system/releases/latest/download/system.json',
    download: 'https://github.com/michalzc/oq-system/releases/download/v1.2.3/system.zip',
  };

  it('Should accept matching manifest versions with or without a leading v tag prefix', function () {
    assert.deepEqual(releaseMetadataDiagnostics(releaseManifest, 'v1.2.3'), []);
    assert.deepEqual(releaseMetadataDiagnostics(releaseManifest, '1.2.3'), []);
    assert.doesNotThrow(() => verifyReleaseMetadata(releaseManifest, 'v1.2.3'));
  });

  it('Should reject a manifest version that does not match the release tag', function () {
    const manifest = { ...releaseManifest, version: '0.1.0-SNAPSHOT' };
    assert.deepEqual(releaseMetadataDiagnostics(manifest, 'v1.2.3'), [
      "manifest version '0.1.0-SNAPSHOT' does not match release tag 'v1.2.3' (expected '1.2.3')",
    ]);
    assert.throws(
      () => verifyReleaseMetadata(manifest, 'v1.2.3'),
      /release metadata is invalid:\n\s+manifest version '0\.1\.0-SNAPSHOT' does not match release tag 'v1\.2\.3' \(expected '1\.2\.3'\)/,
    );
  });

  it('Should reject missing, empty, placeholder and malformed release versions', function () {
    const cases = [
      [{ ...releaseManifest, version: undefined }, /manifest version must be a nonempty string/],
      [{ ...releaseManifest, version: '' }, /manifest version must be a nonempty string/],
      [{ ...releaseManifest, version: 123 }, /manifest version must be a nonempty string/],
    ];
    for (const [manifest, expected] of cases) {
      const diagnostics = releaseMetadataDiagnostics(manifest, 'v1.2.3');
      assert.equal(diagnostics.length, 1);
      assert.match(diagnostics[0], expected);
    }
  });

  it('Should reject missing, empty, placeholder and non-URL release fields', function () {
    const manifest = { ...releaseManifest, url: undefined, manifest: '   ', download: 'tbd' };
    assert.deepEqual(releaseMetadataDiagnostics(manifest, 'v1.2.3'), [
      'release metadata url is missing',
      'release metadata manifest is empty',
      "release metadata download is a placeholder ('tbd')",
    ]);

    const malformed = { ...releaseManifest, url: 'not-a-url', manifest: 5, download: 'ftp://example.com/system.zip' };
    assert.deepEqual(releaseMetadataDiagnostics(malformed, 'v1.2.3'), [
      "release metadata url 'not-a-url' is not a valid URL",
      'release metadata manifest must be a nonempty string',
      "release metadata download 'ftp://example.com/system.zip' must be an http(s) URL",
    ]);
    assert.throws(
      () => verifyReleaseMetadata(malformed, 'v1.2.3'),
      /release metadata is invalid:[\s\S]*release metadata url 'not-a-url' is not a valid URL/,
    );
  });

  it('Should reject empty release tags and non-object manifests', function () {
    assert.deepEqual(releaseMetadataDiagnostics(releaseManifest, '   '), ['release tag must be a nonempty string']);
    assert.deepEqual(releaseMetadataDiagnostics(null, 'v1.2.3'), ['manifest must be a JSON object']);
    assert.deepEqual(releaseMetadataDiagnostics([], 'v1.2.3'), ['manifest must be a JSON object']);
  });
});

const FAKE_VITE = [
  "import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';",
  "import { dirname, join } from 'node:path';",
  "import yaml from 'js-yaml';",
  '',
  "const outIndex = process.argv.indexOf('--outDir');",
  'if (outIndex === -1 || !process.argv[outIndex + 1]) {',
  "  console.error('missing --outDir');",
  '  process.exit(2);',
  '}',
  'const outDir = process.argv[outIndex + 1];',
  'let control = {};',
  'try {',
  "  control = JSON.parse(await readFile('.fake-build.json', 'utf8'));",
  '} catch (error) {',
  "  if (error.code !== 'ENOENT') throw error;",
  '}',
  'if (control.stdout) process.stdout.write(control.stdout);',
  'if (control.stderr) process.stderr.write(control.stderr);',
  'if (control.exitCode) process.exit(control.exitCode);',
  'const defaultFiles = {',
  "  'module/oq.js': 'export const oq = true;\\n',",
  "  'styles/oq.css': '.oq {}\\n',",
  "  'lang/en.json': '{}\\n',",
  "  'templates/probe.hbs': '<p>Probe</p>\\n',",
  "  'assets/keep.txt': 'keep\\n',",
  '};',
  'const files = { ...defaultFiles, ...(control.files ?? {}) };',
  'await mkdir(outDir, { recursive: true });',
  'if (control.linkPacks) await symlink(control.linkPacks, join(outDir, "packs"), "dir");',
  "let manifest = yaml.load(await readFile('src/system.yaml', 'utf8'));",
  'if (control.manifest !== undefined) manifest = control.manifest;',
  'else if (control.manifestPatch) manifest = { ...manifest, ...control.manifestPatch };',
  'if (manifest && control.removeManifestFields) {',
  '  for (const field of control.removeManifestFields) delete manifest[field];',
  '}',
  "const output = { ...files, 'system.json': JSON.stringify(manifest, null, 2) + '\\n' };",
  'for (const [name, contents] of Object.entries(output)) {',
  '  const target = join(outDir, name);',
  '  await mkdir(dirname(target), { recursive: true });',
  '  await writeFile(target, contents);',
  '}',
  'if (control.lockDir) {',
  "  const locked = join(outDir, 'locked');",
  '  await mkdir(locked, { recursive: true });',
  "  await writeFile(join(locked, 'file'), 'locked');",
  '  await chmod(locked, 0o500);',
  '}',
  '',
].join('\n');

const FAKE_COMPILE = [
  "import { mkdir, readdir, writeFile } from 'node:fs/promises';",
  "import { join } from 'node:path';",
  '',
  'export async function compilePack(source, destination, options = {}) {',
  "  if (process.env.FAKE_COMPILE_FAIL === '1') throw new Error('pack compilation failed');",
  '  const names = await readdir(source);',
  '  await mkdir(destination, { recursive: true });',
  "  await writeFile(join(destination, 'CURRENT'), 'MANIFEST-' + names.length + '\\n');",
  '  if (!options.yaml || !options.recursive) throw new Error("expected yaml recursive compile options");',
  '}',
  '',
].join('\n');

const FAKE_COLLECTION_MAP = [
  'export const TYPE_COLLECTION_MAP = {',
  "  Actor: 'actors',",
  "  Adventure: 'adventures',",
  "  Cards: 'cards',",
  "  ChatMessage: 'messages',",
  "  Combat: 'combats',",
  "  FogExploration: 'fog',",
  "  Folder: 'folders',",
  "  Item: 'items',",
  "  JournalEntry: 'journal',",
  "  Macro: 'macros',",
  "  Playlist: 'playlists',",
  "  RollTable: 'tables',",
  "  Scene: 'scenes',",
  "  Setting: 'settings',",
  "  User: 'users',",
  '};',
  '',
].join('\n');

const FIXTURE_MANIFEST = [
  'id: oq',
  'title: OQ Test System',
  'version: 0.1.0-SNAPSHOT',
  'url: https://github.com/michalzc/oq-system',
  'manifest: tbd',
  'download: tbd',
  'esmodules:',
  '  - module/oq.js',
  'styles:',
  '  - styles/oq.css',
  'languages:',
  '  - lang: en',
  '    name: English',
  '    path: lang/en.json',
  'packs:',
  '  - name: gear',
  '    path: packs/gear',
  '    type: Item',
  '    system: oq',
  '',
].join('\n');

const RELEASE_MANIFEST = FIXTURE_MANIFEST.replace('version: 0.1.0-SNAPSHOT', 'version: 1.2.3')
  .replace('manifest: tbd', 'manifest: https://github.com/michalzc/oq-system/releases/latest/download/system.json')
  .replace('download: tbd', 'download: https://github.com/michalzc/oq-system/releases/download/v1.2.3/system.zip');

describe('tools/verify-build.mjs command line', function () {
  this.timeout(60000);
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function createFixture() {
    const root = await mkdtemp(join(tmpdir(), 'oq-verify-build-cli-'));
    roots.push(root);
    await mkdir(join(root, 'tools'), { recursive: true });
    for (const name of ['verify-build.mjs', 'pack-sources.mjs', 'system-references.mjs', 'compile-packs.mjs']) {
      await cp(join(ROOT, 'tools', name), join(root, 'tools', name));
    }
    await writeProjectFile(root, 'package.json', JSON.stringify({ type: 'module' }, null, 2));
    await mkdir(join(root, 'temp'), { recursive: true });
    await mkdir(join(root, 'empty-bin'), { recursive: true });

    await mkdir(join(root, 'node_modules'), { recursive: true });
    await symlink(join(ROOT, 'node_modules', 'js-yaml'), join(root, 'node_modules', 'js-yaml'), 'dir');
    await symlink(join(ROOT, 'node_modules', 'handlebars'), join(root, 'node_modules', 'handlebars'), 'dir');
    await symlink(join(ROOT, 'node_modules', 'espree'), join(root, 'node_modules', 'espree'), 'dir');
    await writeProjectFile(
      root,
      'node_modules/vite/package.json',
      JSON.stringify({ name: 'vite', version: '0.0.0-fake', type: 'module', bin: { vite: 'bin/vite.js' } }),
    );
    await writeProjectFile(root, 'node_modules/vite/bin/vite.js', FAKE_VITE);
    const cli = 'node_modules/@foundryvtt/foundryvtt-cli';
    await writeProjectFile(
      root,
      `${cli}/package.json`,
      JSON.stringify({
        name: '@foundryvtt/foundryvtt-cli',
        version: '0.0.0-fake',
        type: 'module',
        exports: { '.': './index.mjs', './lib/package.mjs': './lib/package.mjs' },
      }),
    );
    await writeProjectFile(root, `${cli}/index.mjs`, FAKE_COMPILE);
    await writeProjectFile(root, `${cli}/lib/package.mjs`, FAKE_COLLECTION_MAP);

    await writeProjectFile(root, 'src/system.yaml', FIXTURE_MANIFEST);
    await writeProjectFile(root, 'src/module/consts/consts.js', "export const SYSTEM_ID = 'oq';\n");
    await writeProjectFile(root, 'src/module/oq.js', "export const template = 'systems/oq/templates/probe.hbs';\n");
    await writeProjectFile(
      root,
      'src/module/init/preload-templates.js',
      `
        export async function preloadTemplates() {
          const templatePaths = ['systems/oq/templates/probe.hbs'];
          return foundry.applications.handlebars.loadTemplates(
            _.concat(templatePaths, _.values(CONFIG.OQ.ItemConfig.itemSheetPartials)),
          );
        }
      `,
    );
    await writeProjectFile(
      root,
      'src/module/consts/items-config.js',
      'export const ItemConfig = { itemSheetPartials: {} };\n',
    );
    await writeProjectFile(root, 'src/public/templates/probe.hbs', '<p>Probe</p>\n');
    await writeProjectFile(root, 'src/public/assets/keep.txt', 'keep\n');
    await writeProjectFile(root, 'src/lang/en.yaml', 'OQ:\n  Test: Test\n');
    await writeProjectFile(
      root,
      'src/packs/gear/item.yaml',
      "_id: packTestItem0001\n_key: '!items!packTestItem0001'\nname: Test Item\ntype: gear\n",
    );

    for (const [name, contents] of Object.entries({
      'build/module/oq.js': 'live module\n',
      'build/styles/oq.css': 'live style\n',
      'build/lang/en.json': '{"live":true}\n',
      'build/system.json': '{"id":"live"}\n',
      'build/packs/gear/CURRENT': 'live pack\n',
    })) {
      await writeProjectFile(root, name, contents);
    }
    return root;
  }

  function runCli(root, args = [], env = {}) {
    return runProcess(process.execPath, [join(root, 'tools', 'verify-build.mjs'), ...args], {
      cwd: root,
      env: { TMPDIR: join(root, 'temp'), PATH: join(root, 'empty-bin'), RELEASE_TAG: '', ...env },
    });
  }

  async function assertCleanAndUnchanged(root, before) {
    assert.deepEqual(await readdir(join(root, 'temp')), []);
    assert.deepEqual(await snapshotDirectory(join(root, 'build')), before);
  }

  it('Should pass a local isolated build without changing live output', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
    assert.match(result.stdout, /verify-build: verified 4 manifest path\(s\) in system\.json/);
    assert.match(result.stdout, /verify-build: ok/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should leave open live packs and lock diagnostics untouched', async function () {
    const root = await createFixture();
    await rm(join(root, 'build', 'packs', 'gear'), { recursive: true, force: true });
    await closedPack(join(root, 'build', 'packs', 'gear'), 'Live');
    const { path, log } = await fakeCli(root, { status: 'unavailable', reason: 'must not be queried' });

    const held = new ClassicLevel(join(root, 'build', 'packs', 'gear'));
    await held.open();
    try {
      const result = await runCli(root, [], { PATH: path });

      assert.equal(result.code, 0, result.stderr);
      assert.equal(await held.get('sentinel'), 'Live');
      assert.equal(await readFile(join(root, 'build', 'system.json'), 'utf8'), '{"id":"live"}\n');
      await assert.rejects(stat(log), { code: 'ENOENT' });
      assert.deepEqual(await readdir(join(root, 'temp')), []);
    } finally {
      await held.close();
    }
  });

  it('Should clean up and preserve live output when the code build fails', async function () {
    const root = await createFixture();
    await writeProjectFile(root, '.fake-build.json', JSON.stringify({ exitCode: 2, stderr: 'fake vite failed\n' }));
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /verify-build: code build failed with exit code 2/);
    assert.match(result.stderr, /fake vite failed/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject invalid pack sources before building and clean up', async function () {
    const root = await createFixture();
    await writeProjectFile(root, 'src/packs/gear/item.yaml', '_id: packTestItem0001\nname: Missing Key\n');
    await writeProjectFile(root, '.fake-build.json', JSON.stringify({ exitCode: 2, stderr: 'should not run\n' }));
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /pack sources are invalid/);
    assert.match(result.stderr, /src\/packs\/gear\/item\.yaml: missing _key/);
    assert.doesNotMatch(result.stderr, /code build failed/);
    assert.doesNotMatch(result.stdout, /verify-build: code build/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should clean up and preserve live output when compiling packs fails', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root, [], { FAKE_COMPILE_FAIL: '1' });

    assert.equal(result.code, 1);
    assert.match(result.stderr, /packs build failed for gear: pack compilation failed/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should clean up and preserve live output when a manifest path is missing', async function () {
    const root = await createFixture();
    await writeProjectFile(
      root,
      'src/system.yaml',
      FIXTURE_MANIFEST.replace(
        '    path: lang/en.json',
        '    path: lang/en.json\n  - lang: fr\n    name: French\n    path: lang/missing.json',
      ),
    );
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /languages\[1\]\.path \(lang\/missing\.json\) is missing/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject a symlinked packs destination without touching live packs', async function () {
    const root = await createFixture();
    await writeProjectFile(root, '.fake-build.json', JSON.stringify({ linkPacks: join(root, 'build', 'packs') }));
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /packs build destination is a symlink/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should clean up and preserve live output when source references are invalid', async function () {
    const root = await createFixture();
    await writeProjectFile(root, 'src/module/oq.js', "export const template = 'systems/other/templates/probe.hbs';\n");
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /system references are invalid/);
    assert.match(result.stderr, /src\/module\/oq\.js: refers to systems\/other\/, expected systems\/oq\//);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should accept release metadata matching a tag via --tag', async function () {
    const root = await createFixture();
    await writeProjectFile(root, 'src/system.yaml', RELEASE_MANIFEST);
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root, ['--tag', 'v1.2.3']);

    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /verify-build: release metadata matches v1\.2\.3/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject a release version mismatching RELEASE_TAG and clean up', async function () {
    const root = await createFixture();
    await writeProjectFile(root, 'src/system.yaml', RELEASE_MANIFEST);
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root, [], { RELEASE_TAG: 'v1.2.4' });

    assert.equal(result.code, 1);
    assert.match(
      result.stderr,
      /manifest version '1\.2\.3' does not match release tag 'v1\.2\.4' \(expected '1\.2\.4'\)/,
    );
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject missing release URLs and clean up', async function () {
    const root = await createFixture();
    await writeProjectFile(
      root,
      'src/system.yaml',
      RELEASE_MANIFEST.replace(/^url:.*\n/m, '')
        .replace(/^manifest:.*\n/m, '')
        .replace(/^download:.*\n/m, ''),
    );
    const before = await snapshotDirectory(join(root, 'build'));

    const result = await runCli(root, ['--tag', 'v1.2.3']);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /release metadata url is missing/);
    assert.match(result.stderr, /release metadata manifest is missing/);
    assert.match(result.stderr, /release metadata download is missing/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject invalid built manifests with useful diagnostics and clean up', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));
    const cases = [
      [
        { manifest: {} },
        /id: must be a nonempty string[\s\S]*esmodules: must be a nonempty list[\s\S]*styles: must be a nonempty list[\s\S]*languages: must be a nonempty list[\s\S]*packs: must be a nonempty list/,
      ],
      [{ manifestPatch: { id: 'wrong' } }, /id: built manifest id 'wrong' does not match source manifest id 'oq'/],
      [{ removeManifestFields: ['esmodules'] }, /esmodules: must be a nonempty list/],
      [
        {
          manifestPatch: {
            packs: [{ name: 'gear', path: 'packs/gear', type: 'Item', system: 'wrong' }],
          },
        },
        /packs\[0\]\.system: is 'wrong', expected 'oq'/,
      ],
      [
        {
          manifestPatch: {
            packFolders: [{ name: 'Folder', packs: ['missing-pack'] }],
          },
        },
        /packFolders\[0\]\.packs\[0\]: references unknown pack 'missing-pack'/,
      ],
      [
        {
          manifestPatch: {
            packs: [
              { name: 'gear', path: 'packs/gear', type: 'Item', system: 'oq' },
              { name: 'gear', path: 'packs/gear', type: 'Item', system: 'oq' },
            ],
          },
        },
        /duplicate pack name 'gear'/,
      ],
    ];
    for (const [control, expected] of cases) {
      await writeProjectFile(root, '.fake-build.json', JSON.stringify(control));
      const result = await runCli(root);
      assert.equal(result.code, 1, `${JSON.stringify(control)}: ${result.stderr}`);
      assert.match(result.stderr, expected);
      await assertCleanAndUnchanged(root, before);
    }
  });

  it('Should reject malformed remote URLs in the built manifest', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));
    await writeProjectFile(
      root,
      '.fake-build.json',
      JSON.stringify({
        manifestPatch: {
          esmodules: ['https://', 'C:\\bad.js', 'lang:en.json', 'https://cdn.example/module.js'],
        },
      }),
    );

    const result = await runCli(root);

    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /esmodules\[0\]: must be a valid http\(s\) URL or a local path/);
    assert.match(result.stderr, /esmodules\[1\]: must be a valid http\(s\) URL or a local path/);
    assert.match(result.stderr, /esmodules\[2\]: must be a valid http\(s\) URL or a local path/);
    assert.doesNotMatch(result.stderr, /esmodules\[3\]/);
    await assertCleanAndUnchanged(root, before);
  });

  it('Should reject invalid language JSON in the built output', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));
    const cases = [
      ['undefined\n', /languages\[0\]\.path \(lang\/en\.json\) is not valid JSON/],
      ['[]\n', /languages\[0\]\.path \(lang\/en\.json\) must be a JSON object/],
      ['"text"\n', /languages\[0\]\.path \(lang\/en\.json\) must be a JSON object/],
    ];
    for (const [contents, expected] of cases) {
      await writeProjectFile(root, '.fake-build.json', JSON.stringify({ files: { 'lang/en.json': contents } }));
      const result = await runCli(root);
      assert.equal(result.code, 1, `${JSON.stringify(contents)}: ${result.stderr}`);
      assert.match(result.stderr, expected);
      await assertCleanAndUnchanged(root, before);
    }
  });

  it('Should not report success when temporary output cleanup fails', async function () {
    const root = await createFixture();
    await writeProjectFile(root, '.fake-build.json', JSON.stringify({ lockDir: true }));
    try {
      const result = await runCli(root);

      assert.equal(result.code, 1, result.stderr);
      assert.match(result.stderr, /verify-build: could not remove temporary output/);
      assert.doesNotMatch(result.stdout, /verify-build: ok/);
    } finally {
      for (const name of await readdir(join(root, 'temp'))) {
        await chmod(join(root, 'temp', name, 'locked'), 0o700).catch(() => {});
      }
    }
  });

  it('Should reject malformed command line arguments without creating output', async function () {
    const root = await createFixture();
    const before = await snapshotDirectory(join(root, 'build'));

    const missing = await runCli(root, ['--tag']);
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /--tag requires a value/);

    const unknown = await runCli(root, ['--unknown']);
    assert.equal(unknown.code, 1);
    assert.match(unknown.stderr, /unknown argument '--unknown'/);
    await assertCleanAndUnchanged(root, before);
  });
});
