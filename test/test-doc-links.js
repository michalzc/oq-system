import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDocumentation, findDocumentationFiles, headingSlug, parseLinkTarget } from '../tools/doc-links.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

describe('tools/doc-links.mjs documentation references', function () {
  it('Should validate the repository documentation links, anchors and Foundry references', function () {
    assert.deepEqual(checkDocumentation(ROOT), []);
  });

  it('Should find Markdown documentation outside skipped directories', function () {
    const files = findDocumentationFiles(ROOT);
    assert.ok(files.includes('README.md'));
    assert.ok(files.includes('docs/foundry-v14-notes.md'));
    assert.ok(files.includes('.agents/skills/dev-world-qa/SKILL.md'));
    assert.ok(!files.some((file) => /^(?:backlog|build|node_modules)\//.test(file)));
  });

  it('Should parse link titles and heading slugs', function () {
    assert.equal(parseLinkTarget('assets/logo.png "Mage with OpenQuest"'), 'assets/logo.png');
    assert.equal(parseLinkTarget('<path with spaces.md>'), 'path with spaces.md');
    assert.equal(headingSlug('Tokens: bars and HUD'), 'tokens-bars-and-hud');
    assert.equal(headingSlug('`DataField#getInitialValue`'), 'datafieldgetinitialvalue');
  });

  it('Should report missing targets, anchors and Foundry source references', function () {
    const root = mkdtempSync(join(tmpdir(), 'oq-doc-links-'));
    try {
      mkdirSync(join(root, 'docs'), { recursive: true });
      mkdirSync(join(root, 'foundryvtt-api', 'common', 'data'), { recursive: true });
      writeFileSync(join(root, 'foundryvtt-api', 'common', 'data', 'fields.mjs'), 'line one\nline two\nline three\n');
      writeFileSync(join(root, 'docs', 'target.md'), '# Target heading\n');
      writeFileSync(join(root, 'docs', 'image.png'), 'image');
      writeFileSync(
        join(root, 'docs', 'guide.md'),
        [
          '# Guide',
          '',
          '[good](target.md#target-heading) [same](#guide) [external](https://example.com)',
          '![image](image.png "Title") [dev only](../foundry-dev-docs/notes.md)',
          '[missing file](missing.md) [missing anchor](target.md#missing-anchor) [same missing](#nope)',
          '`common/data/fields.mjs:1-2` `common/data/fields.mjs:4` `common/missing.mjs:1`',
          '',
          '```md',
          '[ignored](missing-in-code.md)',
          '```',
          '',
        ].join('\n'),
      );

      assert.deepEqual(checkDocumentation(root), [
        'docs/guide.md: missing.md: missing link target',
        "docs/guide.md: target.md#missing-anchor: missing heading anchor '#missing-anchor'",
        "docs/guide.md: #nope: missing heading anchor '#nope'",
        'docs/guide.md: common/data/fields.mjs:4: lines outside common/data/fields.mjs (3 lines)',
        'docs/guide.md: common/missing.mjs:1: missing Foundry source common/missing.mjs',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('Should report lines over 120 columns that could be wrapped', function () {
    const root = mkdtempSync(join(tmpdir(), 'oq-doc-links-'));
    try {
      const long = `${'word '.repeat(24)}tail`;
      const unbreakable = 'x'.repeat(130);
      writeFileSync(
        join(root, 'guide.md'),
        [
          `# ${long}`,
          'word '.repeat(24).trim(),
          long,
          `- ${long}`,
          `- ${unbreakable}`,
          `| ${long} |`,
          '```sh',
          long,
          '```',
          '<!-- BACKLOG.MD GUIDELINES START -->',
          long,
          '<!-- BACKLOG.MD GUIDELINES END -->',
          `  1. ${long}`,
        ].join('\n'),
      );
      assert.deepEqual(checkDocumentation(root), [
        'guide.md:3: longer than 120 columns; wrap it',
        'guide.md:4: longer than 120 columns; wrap it',
        'guide.md:13: longer than 120 columns; wrap it',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('Should skip dev-shell-only links and Foundry references when the symlinks are absent', function () {
    const root = mkdtempSync(join(tmpdir(), 'oq-doc-links-'));
    try {
      mkdirSync(join(root, 'docs'), { recursive: true });
      writeFileSync(
        join(root, 'docs', 'guide.md'),
        '[dev only](../foundry-dev-docs/notes.md) `common/data/fields.mjs:1`\n',
      );
      assert.deepEqual(checkDocumentation(root), []);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
