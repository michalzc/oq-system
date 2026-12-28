import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractPreloadPaths,
  namespaceDiagnostics,
  partialDiagnostics,
  systemIdDiagnostics,
  templateReferenceDiagnostics,
  verifySourceReferences,
} from '../tools/system-references.mjs';

describe('tools/system-references.mjs system id and namespaces', function () {
  it('Should accept a SYSTEM_ID literal matching the manifest id and ignore comments', function () {
    const diagnostics = systemIdDiagnostics({
      manifestId: 'oq',
      sources: [
        {
          path: 'src/module/consts/consts.js',
          text: `
            // const SYSTEM_ID = 'commented';
            /* export const SYSTEM_ID = 'also-commented'; */
            export const SYSTEM_ID = 'oq';
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, []);
  });

  it('Should report wrong, missing and non-literal SYSTEM_ID declarations', function () {
    assert.deepEqual(
      systemIdDiagnostics({
        manifestId: 'oq',
        sources: [{ path: 'src/module/fixture.js', text: "export const SYSTEM_ID = 'other';" }],
      }),
      ["src/module/fixture.js: SYSTEM_ID is 'other', expected 'oq'"],
    );
    assert.deepEqual(
      systemIdDiagnostics({
        manifestId: 'oq',
        sources: [{ path: 'src/module/fixture.js', text: 'export const SYSTEM_ID = getSystemId();' }],
      }),
      ["src/module/fixture.js: SYSTEM_ID must be a string literal 'oq'"],
    );
    assert.deepEqual(systemIdDiagnostics({ manifestId: 'oq', sources: [] }), [
      "no SYSTEM_ID declaration found (expected 'oq')",
    ]);
  });

  it('Should accept own namespace settings, read-only core access and sheet registrations', function () {
    const diagnostics = namespaceDiagnostics({
      manifestId: 'oq',
      sources: [
        {
          path: 'src/module/fixture.js',
          text: `
            game.settings.register(CONFIG.OQ.SYSTEM_ID, 'key', {});
            game.settings.get(CONFIG.OQ.SYSTEM_ID, 'key');
            game.settings.set(CONFIG.OQ.SYSTEM_ID, 'key', 1);
            game.settings.registerMenu(CONFIG.OQ.SYSTEM_ID, 'menu', {});
            game.settings.get('core', 'messageMode');
            game.settings.settings.get(\`core.\${key}\`);
            game.settings.settings.get(RulesConfigDialog.settingId);
            foundry.documents.collections.Actors.registerSheet(CONFIG.OQ.SYSTEM_ID, Sheet, {});
            foundry.documents.collections.Items.unregisterSheet(CONFIG.OQ.SYSTEM_ID, Sheet, {});
            foundry.applications.apps.DocumentSheetConfig.registerSheet(
              foundry.documents.ActiveEffect,
              CONFIG.OQ.SYSTEM_ID,
              Config,
            );
            const path = 'systems/oq/templates/probe.hbs';
          `,
        },
        {
          path: 'src/public/templates/probe.hbs',
          text: `
            {{! game.settings.register('other', 'key', {}) }}
            <!-- systems/other/templates/commented.hbs -->
            {{> systems/oq/templates/probe.hbs}}
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, []);
  });

  it('Should report wrong settings, setting key and sheet namespaces with file locations', function () {
    const diagnostics = namespaceDiagnostics({
      manifestId: 'oq',
      sources: [
        {
          path: 'src/module/fixture.js',
          text: `
            // game.settings.register('commented', 'key', {});
            /* const path = 'systems/commented/templates/foo.hbs'; */
            game.settings.register('other', 'key', {});
            game.settings.set('core', 'readonly', 1);
            game.settings.registerMenu('other', 'menu', {});
            game.settings.get('dice-so-nice', 'external');
            game.settings.settings.set('other.key', true);
            game.settings.settings.get('other.key');
            game.settings.settings.set('core.key', true);
            foundry.documents.collections.Actors.registerSheet('other', Sheet, {});
            foundry.applications.apps.DocumentSheetConfig.registerSheet(Doc, 'other', Sheet, {});
            foundry.documents.collections.Items.unregisterSheet('other', Sheet, {});
            const path = 'systems/other/templates/foo.hbs';
            const duplicate = 'systems/other/templates/bar.hbs';
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, [
      'src/module/fixture.js: refers to systems/other/, expected systems/oq/',
      "src/module/fixture.js: game.settings.register uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: game.settings.set uses namespace 'core', expected 'oq'",
      "src/module/fixture.js: game.settings.registerMenu uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: game.settings.get uses namespace 'dice-so-nice', expected 'oq'",
      "src/module/fixture.js: setting key uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: setting key uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: setting key uses namespace 'core', expected 'oq'",
      "src/module/fixture.js: sheet registration uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: sheet registration uses namespace 'other', expected 'oq'",
      "src/module/fixture.js: sheet registration uses namespace 'other', expected 'oq'",
    ]);
  });

  it('Should report malformed and unrecognized namespace expressions instead of skipping them', function () {
    const diagnostics = namespaceDiagnostics({
      manifestId: 'oq',
      sources: [
        {
          path: 'src/module/fixture.js',
          text: `
            game.settings.get();
            game.settings.register(namespaceVariable, 'key', {});
            game.settings.settings.get('nodotkey');
            game.settings.settings.get(unknownExpression);
            game.settings.settings.set(\`\${namespaceVariable}.key\`, true);
            foundry.documents.collections.Actors.registerSheet();
            foundry.applications.apps.DocumentSheetConfig.registerSheet(Doc);
            foundry.documents.collections.Items.registerSheet(scopeVariable, Sheet, {});
            foundry.documents.collections.Actors.registerSheet(
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, [
      'src/module/fixture.js: game.settings.get is missing a namespace argument',
      "src/module/fixture.js: game.settings.register uses an unrecognized namespace expression 'namespaceVariable'",
      "src/module/fixture.js: setting key 'nodotkey' does not include a namespace",
      "src/module/fixture.js: setting key expression 'unknownExpression' is not a recognized namespace expression",
      "src/module/fixture.js: setting key expression '`${namespaceVariable}.key`' is not a recognized namespace expression",
      'src/module/fixture.js: sheet registration is missing a namespace argument',
      'src/module/fixture.js: sheet registration is missing a namespace argument',
      "src/module/fixture.js: sheet registration uses an unrecognized namespace expression 'scopeVariable'",
      'src/module/fixture.js: sheet registration is missing a namespace argument',
    ]);
  });
});

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));

async function writeSourceFile(root, path, contents) {
  const full = join(root, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, contents);
}

async function createSourceFixture() {
  const root = await mkdtemp(join(tmpdir(), 'oq-system-refs-'));
  await writeSourceFile(
    root,
    'src/system.yaml',
    [
      'id: oq',
      'title: OQ Test System',
      'version: 0.1.0-SNAPSHOT',
      'esmodules:',
      '  - module/oq.js',
      'styles:',
      '  - styles/oq.css',
      'languages:',
      '  - lang: en',
      '    path: lang/en.json',
      'packs:',
      '  - name: gear',
      '    path: packs/gear',
      '    type: Item',
      '',
    ].join('\n'),
  );
  await writeSourceFile(root, 'src/module/consts/consts.js', "export const SYSTEM_ID = 'oq';\n");
  await writeSourceFile(root, 'src/module/oq.js', "export const template = 'systems/oq/templates/probe.hbs';\n");
  await writeSourceFile(
    root,
    'src/module/init/preload-templates.js',
    "const templatePaths = ['systems/oq/templates/probe.hbs'];\n",
  );
  await writeSourceFile(
    root,
    'src/module/consts/items-config.js',
    'export const ItemConfig = { itemSheetPartials: {} };\n',
  );
  await writeSourceFile(root, 'src/public/templates/probe.hbs', '<p>Probe</p>\n');
  await writeSourceFile(root, 'src/public/assets/keep.txt', 'keep\n');
  return root;
}

describe('tools/system-references.mjs repository checks', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function fixture() {
    const root = await createSourceFixture();
    roots.push(root);
    return root;
  }

  async function temporaryDirectory() {
    const root = await mkdtemp(join(tmpdir(), 'oq-system-refs-built-'));
    roots.push(root);
    return root;
  }

  it('Should pass the checked-in OpenQuest sources', async function () {
    assert.deepEqual(await verifySourceReferences({ root: REPO_ROOT }), []);
  });

  it('Should pass a valid source fixture and validate built template copies', async function () {
    const root = await fixture();
    assert.deepEqual(await verifySourceReferences({ root }), []);

    const builtDir = await temporaryDirectory();
    await cp(join(root, 'src/public'), builtDir, { recursive: true });
    assert.deepEqual(await verifySourceReferences({ root, builtDir }), []);

    await writeSourceFile(root, 'src/module/init/preload-templates.js', 'const templatePaths = [];\n');
    await rm(join(builtDir, 'templates/probe.hbs'));
    assert.deepEqual(await verifySourceReferences({ root, builtDir }), [
      'src/module/oq.js: template systems/oq/templates/probe.hbs names the missing file public/templates/probe.hbs',
      'src/public/templates/probe.hbs: template is missing from build output',
    ]);
  });

  it('Should report wrong namespaces, missing templates and malformed preloads from sources', async function () {
    const root = await fixture();
    await writeSourceFile(
      root,
      'src/module/oq.js',
      "export const template = 'systems/other/templates/probe.hbs';\ngame.settings.register('other', 'key', {});\n",
    );
    await writeSourceFile(
      root,
      'src/module/init/preload-templates.js',
      "const templatePaths = ['systems/oq/templates/missing.hbs', ...other];\n",
    );

    assert.deepEqual(await verifySourceReferences({ root }), [
      'src/module/oq.js: refers to systems/other/, expected systems/oq/',
      "src/module/oq.js: game.settings.register uses namespace 'other', expected 'oq'",
      'src/module/init/preload-templates.js: template systems/oq/templates/missing.hbs names the missing file public/templates/missing.hbs',
      "src/module/init/preload-templates.js: unsupported templatePaths entry '...other' (expected a string literal)",
      "src/module/init/preload-templates.js: preloaded template 'systems/oq/templates/missing.hbs' names the missing file public/templates/missing.hbs",
    ]);
  });

  it('Should report malformed manifests and missing module references', async function () {
    const root = await fixture();
    await writeSourceFile(root, 'src/system.yaml', "id: ''\n");
    assert.deepEqual(await verifySourceReferences({ root }), [
      'src/system.yaml: manifest id must be a nonempty string',
    ]);
    await writeSourceFile(root, 'src/system.yaml', 'id: [unterminated\n');
    assert.match((await verifySourceReferences({ root })).join('\n'), /src\/system\.yaml: invalid YAML/);
    await rm(join(root, 'src/system.yaml'));
    assert.deepEqual(await verifySourceReferences({ root }), ['src/system.yaml: missing manifest']);
    await writeSourceFile(root, 'src/system.yaml', '- one\n- two\n');
    assert.deepEqual(await verifySourceReferences({ root }), ['src/system.yaml: manifest must be a mapping']);
    await writeSourceFile(root, 'src/system.yaml', 'id: oq\n');
    assert.deepEqual(await verifySourceReferences({ root }), [
      'src/system.yaml: esmodules must be a nonempty list',
      'src/system.yaml: styles must be a nonempty list',
      'src/system.yaml: languages must be a nonempty list',
      'src/system.yaml: packs must be a nonempty list',
    ]);
  });

  it('Should report missing required preload source files', async function () {
    const root = await fixture();
    await rm(join(root, 'src/module/init/preload-templates.js'));
    await rm(join(root, 'src/module/consts/items-config.js'));
    assert.deepEqual(await verifySourceReferences({ root }), [
      'src/module/init/preload-templates.js: missing file',
      'src/module/consts/items-config.js: missing file',
    ]);
  });
});

describe('tools/system-references.mjs template references', function () {
  it('Should accept existing literal and interpolated template references and ignore comments', function () {
    const diagnostics = templateReferenceDiagnostics({
      templateFiles: ['actor/character-sheet.hbs', 'actor/hero-1.hbs', 'tooltip.hbs'],
      sources: [
        {
          path: 'src/module/fixture.js',
          text: `
            const sheet = 'systems/oq/templates/actor/character-sheet.hbs';
            const dynamic = \`systems/oq/templates/actor/hero-\${type}.hbs\`;
            // const commented = 'systems/oq/templates/actor/absent.hbs';
            /* const alsoCommented = 'systems/oq/templates/tooltip.hbs'; */
          `,
        },
        {
          path: 'src/public/templates/probe.hbs',
          text: `
            {{!-- 'systems/oq/templates/absent.hbs' --}}
            <!-- 'systems/oq/templates/also-absent.hbs' -->
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, []);
  });

  it('Should report missing and malformed template references', function () {
    const diagnostics = templateReferenceDiagnostics({
      templateFiles: ['actor/hero-1.hbs', 'tooltip.hbs'],
      sources: [
        {
          path: 'src/module/fixture.js',
          text: `
            const literal = 'systems/oq/templates/tooltip.hbs';
            const absent = 'systems/oq/templates/actor/absent.hbs';
            const dynamic = \`systems/oq/templates/actor/hero-\${type}.hbs\`;
            const missingDynamic = \`systems/oq/templates/actor/hero-\${type}.missing.hbs\`;
            const empty = 'systems/oq/templates/';
            const stringConcat = 'systems/oq/templates/actor/' + name;
          `,
        },
      ],
    });

    assert.deepEqual(diagnostics, [
      'src/module/fixture.js: template systems/oq/templates/actor/absent.hbs names the missing file public/templates/actor/absent.hbs',
      'src/module/fixture.js: template systems/oq/templates/actor/hero-${type}.missing.hbs names the missing file public/templates/actor/hero-${type}.missing.hbs',
      'src/module/fixture.js: template path systems/oq/templates/ is empty',
      'src/module/fixture.js: template systems/oq/templates/actor/ is concatenated and cannot be verified',
    ]);
  });
});

describe('tools/system-references.mjs preloads and partials', function () {
  it('Should extract template preload paths from templatePaths and itemSheetPartials', function () {
    const { preloads, problems } = extractPreloadPaths({
      preloadTemplates: {
        path: 'src/module/init/preload-templates.js',
        text: `
          export async function preloadTemplates() {
            const templatePaths = [
              'systems/oq/templates/actor/parts/notes.hbs',
              // 'systems/oq/templates/commented.hbs',
              "systems/oq/templates/chat/parts/damage-roll.hbs",
            ];
            return loadTemplates(templatePaths);
          }
        `,
      },
      itemsConfig: {
        path: 'src/module/consts/items-config.js',
        text: `
          export const ItemConfig = {
            itemSheetPartials: {
              skill: 'systems/oq/templates/item/parts/skill.hbs',
              'weapon': \`systems/oq/templates/item/parts/weapon.hbs\`,
            },
          };
        `,
      },
    });

    assert.deepEqual(problems, []);
    assert.deepEqual(preloads, [
      { source: 'src/module/init/preload-templates.js', value: 'systems/oq/templates/actor/parts/notes.hbs' },
      { source: 'src/module/init/preload-templates.js', value: 'systems/oq/templates/chat/parts/damage-roll.hbs' },
      { source: 'src/module/consts/items-config.js', value: 'systems/oq/templates/item/parts/skill.hbs' },
      { source: 'src/module/consts/items-config.js', value: 'systems/oq/templates/item/parts/weapon.hbs' },
    ]);
  });

  it('Should report malformed and unsupported preload declarations', function () {
    const { preloads, problems } = extractPreloadPaths({
      preloadTemplates: {
        path: 'src/module/init/preload-templates.js',
        text: `
          const templatePaths = [
            'systems/oq/templates/ok.hbs',
            ...otherPaths,
            42,
            \`systems/oq/templates/\${dynamic}.hbs\`,
            '',
          ];
        `,
      },
      itemsConfig: {
        path: 'src/module/consts/items-config.js',
        text: `
          export const ItemConfig = {
            itemSheetPartials: {
              skill: templatePath('skill'),
              ...otherPartials,
            },
          };
        `,
      },
    });

    assert.deepEqual(preloads, [
      { source: 'src/module/init/preload-templates.js', value: 'systems/oq/templates/ok.hbs' },
    ]);
    assert.deepEqual(problems, [
      "src/module/init/preload-templates.js: unsupported templatePaths entry '...otherPaths' (expected a string literal)",
      "src/module/init/preload-templates.js: unsupported templatePaths entry '42' (expected a string literal)",
      "src/module/init/preload-templates.js: unsupported templatePaths entry '`systems/oq/templates/${dynamic}.hbs`' (expected a string literal)",
      'src/module/init/preload-templates.js: templatePaths contains an empty path',
      'src/module/consts/items-config.js: itemSheetPartials.skill must be a template path string literal',
      "src/module/consts/items-config.js: unsupported itemSheetPartials entry '...otherPartials'",
    ]);

    const missing = extractPreloadPaths({
      preloadTemplates: { path: 'src/module/init/preload-templates.js', text: 'const templatePaths = loadPaths();' },
      itemsConfig: { path: 'src/module/consts/items-config.js', text: 'export const ItemConfig = {};' },
    });
    assert.deepEqual(missing.preloads, []);
    assert.deepEqual(missing.problems, [
      'src/module/init/preload-templates.js: templatePaths must be an array literal',
      'src/module/consts/items-config.js: missing itemSheetPartials object',
    ]);

    const wrongShapes = extractPreloadPaths({
      preloadTemplates: { path: 'src/module/init/preload-templates.js', text: 'const nothing = [];' },
      itemsConfig: { path: 'src/module/consts/items-config.js', text: 'const itemSheetPartials = [];' },
    });
    assert.deepEqual(wrongShapes.problems, [
      'src/module/init/preload-templates.js: missing templatePaths array',
      'src/module/consts/items-config.js: itemSheetPartials must be an object literal',
    ]);
  });

  it('Should validate template-local inline partials and preloaded full-path partials', function () {
    const diagnostics = partialDiagnostics({
      manifestId: 'oq',
      templates: [
        {
          path: 'src/public/templates/example.hbs',
          text: `
            {{#*inline "row"}}<li>{{name}}</li>{{/inline}}
            {{> row}}
            {{~> row}}
            {{> beforeDefinition}}
            {{> systems/oq/templates/partials/preloaded.hbs arg=true}}
            {{!-- {{> commentedOut}} --}}
            {{#if visible}}
              {{#*inline "scoped"}}<li>{{name}}</li>{{/inline}}
              {{> scoped}}
            {{/if}}
            {{#*inline "beforeDefinition"}}<li>{{name}}</li>{{/inline}}
          `,
        },
      ],
      preloads: [
        {
          source: 'src/module/init/preload-templates.js',
          value: 'systems/oq/templates/partials/preloaded.hbs',
        },
      ],
      publicFiles: ['templates/partials/preloaded.hbs'],
    });

    assert.deepEqual(diagnostics, []);
  });

  it('Should report unresolved partials and invalid preload paths with actionable diagnostics', function () {
    const diagnostics = partialDiagnostics({
      manifestId: 'oq',
      templates: [
        {
          path: 'src/public/templates/example.hbs',
          text: `
            {{#*inline "inlineOnly"}}{{/inline}}
            {{> inlineOnly}}
            {{> systems/oq/templates/partials/absent.hbs}}
            {{> systems/other/templates/partials/outside.hbs}}
            {{> systems/oq/templates/partials/missing.hbs}}
            {{> systems/oq/templates/partials/loaded.hbs}}
          `,
        },
        {
          path: 'src/public/templates/other.hbs',
          text: '{{> inlineOnly}}',
        },
      ],
      preloads: [
        {
          source: 'src/module/init/preload-templates.js',
          value: 'systems/other/templates/partials/outside.hbs',
        },
        {
          source: 'src/module/init/preload-templates.js',
          value: 'systems/oq/templates/partials/missing.hbs',
        },
        {
          source: 'src/module/init/preload-templates.js',
          value: 'systems/oq/templates/partials/loaded.hbs',
        },
        { source: 'src/module/init/preload-templates.js', value: 'not-a-system-path' },
      ],
      publicFiles: ['templates/partials/loaded.hbs'],
    });

    assert.deepEqual(diagnostics, [
      "src/module/init/preload-templates.js: preloaded template 'systems/other/templates/partials/outside.hbs' is outside systems/oq/",
      "src/module/init/preload-templates.js: preloaded template 'systems/oq/templates/partials/missing.hbs' names the missing file public/templates/partials/missing.hbs",
      "src/module/init/preload-templates.js: preloaded template 'not-a-system-path' is outside systems/oq/",
      "src/public/templates/example.hbs: included partial 'systems/oq/templates/partials/absent.hbs' is not defined inline in this template or preloaded",
      "src/public/templates/other.hbs: included partial 'inlineOnly' is not defined inline in this template or preloaded",
    ]);
  });

  it('Should report block-scoped inline partials and partials in HTML comments when unresolved', function () {
    const diagnostics = partialDiagnostics({
      manifestId: 'oq',
      templates: [
        {
          path: 'src/public/templates/scoped.hbs',
          text: `
            {{#if visible}}
              {{#*inline "scoped"}}<li>{{name}}</li>{{/inline}}
              {{> scoped}}
            {{/if}}
            {{> scoped}}
            <!-- {{> systems/oq/templates/partials/in-html-comment.hbs}} -->
            {{!-- {{> systems/oq/templates/partials/in-handlebars-comment.hbs}} --}}
          `,
        },
      ],
      preloads: [],
      publicFiles: [],
    });

    assert.deepEqual(diagnostics, [
      "src/public/templates/scoped.hbs: included partial 'scoped' is not defined inline in this template or preloaded",
      "src/public/templates/scoped.hbs: included partial 'systems/oq/templates/partials/in-html-comment.hbs' is not defined inline in this template or preloaded",
    ]);
  });

  it('Should report malformed Handlebars templates instead of silently skipping them', function () {
    const diagnostics = partialDiagnostics({
      manifestId: 'oq',
      templates: [{ path: 'src/public/templates/broken.hbs', text: '{{#if broken}}' }],
      preloads: [],
      publicFiles: [],
    });

    assert.equal(diagnostics.length, 1);
    assert.match(diagnostics[0], /^src\/public\/templates\/broken\.hbs: invalid Handlebars template: /);
  });
});
