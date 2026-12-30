import { randomInt } from 'node:crypto';
import { readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import yaml from 'js-yaml';
import { readFlags } from './cli-flags.mjs';
import { isTooLong, MAX_LINE, wrapHtml } from './wrap-html.mjs';

// Generates journal pack sources from HTML documentation. Run manually and commit the output:
// docs/packs/<pack>/<journal>/journal.yml + *.html -> src/packs/<pack>/<Name>_<id>.yml
// With --check, writes nothing and exits 1 when the committed sources differ from what would be generated. Sources
// are compared as parsed YAML, so formatting alone (Prettier in the pre-commit hook) is not a difference.
// With --wrap, first wraps the page lines that are too long (`wrap-html.mjs`).
const flags = readFlags('build-docs', ['--check', '--wrap']);
const CHECK = flags.has('--check');
const WRAP = !CHECK && flags.has('--wrap');
const DOCS_PACKS = join('docs', 'packs');
const SRC_PACKS = join('src', 'packs');
const JOURNAL_META = 'journal.yml';

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const ID_PATTERN = /^[a-zA-Z0-9]{16}$/;
const PAGE_SORT_STEP = 100000;

const randomId = () => Array.from({ length: 16 }, () => ID_CHARS[randomInt(ID_CHARS.length)]).join('');
// Same rule the Foundry CLI uses for extracted file names.
const safeFilename = (name) => name.replace(/[^a-zA-Z0-9А-я]/g, '_');
const subdirs = async (path) =>
  (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

const errors = [];
/** The pages --wrap changes, by path, written once everything is valid. */
const wrappedPages = new Map();

function checkId(entry, label, metaPath, seenIds) {
  if (entry._id === undefined) {
    errors.push(`${metaPath}: ${label} has no _id, e.g. _id: ${randomId()}`);
  } else if (!ID_PATTERN.test(entry._id)) {
    errors.push(`${metaPath}: ${label} has invalid _id "${entry._id}", e.g. _id: ${randomId()}`);
  } else if (seenIds.has(entry._id)) {
    errors.push(`${metaPath}: ${label} reuses _id ${entry._id}`);
  } else {
    seenIds.add(entry._id);
  }
}

async function loadPage(page, index, journalDir, metaPath, seenIds) {
  const label = `page ${page.name ? `"${page.name}"` : `#${index + 1}`}`;
  checkId(page, label, metaPath, seenIds);
  if (!page.name) errors.push(`${metaPath}: ${label} has no name`);
  if (!page.file) errors.push(`${metaPath}: ${label} has no file`);
  const level = page.level ?? 1;
  if (![1, 2, 3].includes(level)) errors.push(`${metaPath}: ${label} has invalid level ${level}, expected 1-3`);

  let content = '';
  if (page.file) {
    try {
      const path = join(journalDir, page.file);
      const stored = await readFile(path, 'utf8');
      const source = WRAP ? wrapHtml(stored) : stored;
      if (source !== stored) wrappedPages.set(path, source);
      source.split('\n').forEach((line, lineIndex) => {
        if (!isTooLong(line)) return;
        const remedy = WRAP ? 'shorten it by hand' : 'run `yarn build:docs --wrap`';
        errors.push(`${path}:${lineIndex + 1}: longer than ${MAX_LINE} columns; ${remedy}`);
      });
      content = source.trim();
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      errors.push(`${metaPath}: ${label} file ${page.file} does not exist`);
    }
  }

  return {
    _id: page._id,
    name: page.name,
    type: 'text',
    sort: (index + 1) * PAGE_SORT_STEP,
    title: { show: page.showTitle ?? true, level },
    text: { content, format: 1 },
  };
}

async function loadJournal(journalDir, seenIds) {
  const metaPath = join(journalDir, JOURNAL_META);
  const meta = yaml.load(await readFile(metaPath, 'utf8'));
  checkId(meta, 'journal', metaPath, seenIds);
  if (!meta.name) errors.push(`${metaPath}: journal has no name`);
  if (!Array.isArray(meta.pages) || meta.pages.length === 0) errors.push(`${metaPath}: journal has no pages`);

  const pages = await Promise.all(
    (meta.pages ?? []).map((page, index) => loadPage(page, index, journalDir, metaPath, seenIds)),
  );

  return {
    _id: meta._id,
    name: meta.name,
    folder: null,
    sort: meta.sort ?? 0,
    flags: {},
    ownership: { default: 0 },
    pages: pages.map((page) => ({ ...page, _key: `!journal.pages!${meta._id}.${page._id}` })),
    _key: `!journal!${meta._id}`,
  };
}

async function loadPack(pack) {
  const packDir = join(DOCS_PACKS, pack);
  const seenIds = new Set();
  const journals = [];
  for (const journal of await subdirs(packDir)) {
    const journalDir = join(packDir, journal);
    if (!(await readdir(journalDir)).includes(JOURNAL_META)) continue;
    journals.push(await loadJournal(journalDir, seenIds));
  }
  return { pack, journals };
}

const packs = await Promise.all((await subdirs(DOCS_PACKS)).map(loadPack));

// Validate everything before touching the generated sources.
if (errors.length) {
  errors.forEach((error) => console.error(error));
  process.exit(1);
}

const outputs = packs.map(({ pack, journals }) => ({
  destPack: join(SRC_PACKS, pack),
  files: new Map(journals.map((journal) => [`${safeFilename(journal.name)}_${journal._id}.yml`, journal])),
}));

if (CHECK) {
  const stale = [];
  for (const { destPack, files } of outputs) {
    let existing = [];
    try {
      existing = (await readdir(destPack)).filter((name) => name.endsWith('.yml'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    for (const [name, journal] of files) {
      const path = join(destPack, name);
      if (!existing.includes(name)) stale.push(`${path} is missing`);
      else if (!isDeepStrictEqual(yaml.load(await readFile(path, 'utf8')), journal))
        stale.push(`${path} is out of date`);
    }
    for (const name of existing.filter((name) => !files.has(name))) {
      stale.push(`${join(destPack, name)} has no source in ${DOCS_PACKS}`);
    }
  }
  if (stale.length) {
    stale.forEach((line) => console.error(line));
    console.error('Run `yarn build:docs` and commit the regenerated sources.');
    process.exit(1);
  }
  console.log('Journal pack sources are up to date.');
  process.exit(0);
}

for (const [path, source] of wrappedPages) {
  console.log(`Wrapping ${path}`);
  await writeFile(path, source);
}

for (const { destPack, files } of outputs) {
  await rm(destPack, { recursive: true, force: true });
  await mkdir(destPack, { recursive: true });
  for (const [name, journal] of files) {
    const dest = join(destPack, name);
    console.log(`Writing ${dest}`);
    await writeFile(dest, yaml.dump(journal, { lineWidth: -1 }));
  }
}
