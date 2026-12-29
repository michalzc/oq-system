import js from '@eslint/js';
import globals from 'globals';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import html from '@html-eslint/eslint-plugin';
import htmlParser from '@html-eslint/parser';
import comments from './tools/eslint-comments.mjs';
import handlebars from './tools/eslint-handlebars.mjs';

const jsFiles = ['**/*.{js,cjs,mjs}'];
const templateFiles = ['src/public/**/*.{hbs,handlebars,html}'];

// Foundry VTT v14 globals the system uses. Everything else is reached through the `foundry` namespace.
const foundryGlobals = Object.fromEntries(
  [
    'Actor',
    'CONFIG',
    'CONST',
    'ChatMessage',
    'Combat',
    'Handlebars',
    'Hooks',
    'Item',
    'Macro',
    'Roll',
    'canvas',
    'foundry',
    'fromUuid',
    'game',
    'ui',
  ].map((name) => [name, 'readonly']),
);

export default [
  // `**/.*` keeps ESLint 8's default of skipping dotfiles and dot-directories (local `.dev/`, `.direnv/`, ...).
  { ignores: ['dist/', 'build/', 'foundryvtt-data/', 'foundryvtt-api/', '**/.*'] },

  {
    files: jsFiles,
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.jquery, ...foundryGlobals },
    },
  },
  {
    files: ['*.{js,cjs,mjs}', 'tools/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['test/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.mocha } },
  },
  { files: jsFiles, ...prettierRecommended },

  // Prettier wraps code but leaves comments as they are, so only comments need a limit here. `code` cannot be left out.
  {
    files: jsFiles,
    rules: { 'max-len': ['error', { code: 1000, comments: 120, ignoreUrls: true }] },
  },

  {
    files: ['src/**/*.{js,mjs}', 'test/**/*.js', 'tools/**/*.{js,mjs}'],
    plugins: { comments },
    rules: { 'comments/no-ticket-ids': 'error' },
  },

  // Array and object defaults use factories (`initial: () => []`), the repository convention. Foundry 14.371 clones
  // such defaults in DataField#getInitialValue, but factories stay explicit and version-independent
  // (docs/foundry-v14-notes.md, Data model fields and migration).
  {
    files: ['src/module/dataModel/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Property[key.name='initial'] > :matches(ArrayExpression, ObjectExpression)",
          message: 'Use a factory for an array or object initial, e.g. `initial: () => []`.',
        },
      ],
    },
  },

  // Items are prepared inside the actor's preparation and may read only `actor.getDataForItems()` (CLAUDE.md, data
  // preparation order); the actor's `effectChanges` reaches them through it.
  {
    files: ['src/module/document/item/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='effectChanges'][object.property.name=/^(parent|actor)$/]",
          message: "Read the actor's effect changes through `getDataForItems().effectChanges`.",
        },
      ],
    },
  },

  // HTML ESLint checks the markup; the handlebars plugin parses the template expressions it treats as opaque text.
  {
    files: templateFiles,
    plugins: { '@html-eslint': html, handlebars },
    languageOptions: {
      parser: htmlParser,
      parserOptions: { templateEngineSyntax: htmlParser.TEMPLATE_ENGINE_SYNTAX.HANDLEBAR_EXTENDED },
    },
    rules: {
      'handlebars/valid-syntax': 'error',
      'handlebars/input-shows-named-field': 'error',
      '@html-eslint/no-duplicate-attrs': 'error',
      '@html-eslint/no-duplicate-id': 'error',
      '@html-eslint/require-closing-tags': 'error',
      '@html-eslint/require-img-alt': 'error',
      '@html-eslint/no-obsolete-tags': 'error',
      '@html-eslint/quotes': ['error', 'double'],
    },
  },
];
