import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { TYPE_COLLECTION_MAP } from '@foundryvtt/foundryvtt-cli/lib/package.mjs';
import yaml from 'js-yaml';

const SRC = 'src';
const PACKS = 'packs';
const MANIFEST = 'src/system.yaml';
const KEY_PATTERN = /^!([^!]+)!([^!]+)$/;
const PACK_PATH_PATTERN = /^packs\/([^/\\]+)$/;

// Mirrors HIERARCHY in @foundryvtt/foundryvtt-cli@1.0.4 lib/package.mjs, which is not exported by the CLI.
const HIERARCHY = {
  actors: {
    items: [],
    effects: [],
  },
  cards: {
    cards: [],
  },
  combats: {
    combatants: [],
  },
  delta: {
    items: [],
    effects: [],
  },
  items: {
    effects: [],
  },
  journal: {
    pages: [],
    categories: [],
  },
  playlists: {
    sounds: [],
  },
  regions: {
    behaviors: [],
  },
  tables: {
    results: [],
  },
  tokens: {
    delta: {},
  },
  scenes: {
    drawings: [],
    tokens: [],
    lights: [],
    notes: [],
    regions: [],
    sounds: [],
    templates: [],
    tiles: [],
    walls: [],
  },
};

const collectionFor = (type) => (Object.hasOwn(TYPE_COLLECTION_MAP, type) ? TYPE_COLLECTION_MAP[type] : undefined);
const shown = (root, path) => relative(root, path).split(sep).join('/');
const isPathInside = (child, parent) => {
  const rel = relative(parent, child);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

async function canonicalOrResolved(path) {
  try {
    return await realpath(path);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return resolve(path);
    throw error;
  }
}

async function yamlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await yamlFiles(path)));
    else if (entry.isFile() && /\.ya?ml$/.test(entry.name)) files.push(path);
  }
  return files.sort();
}

function parseKey(doc, prefix, problems, expected = '!<collection>!<id>') {
  const key = doc._key;
  if (key === undefined || key === null || key === '') {
    problems.push(`${prefix}: missing _key`);
    return null;
  }
  if (typeof key !== 'string') {
    problems.push(`${prefix}: malformed _key ${JSON.stringify(key)}; expected '${expected}'`);
    return null;
  }
  const match = KEY_PATTERN.exec(key);
  if (!match) {
    problems.push(`${prefix}: malformed _key '${key}'; expected '${expected}'`);
    return null;
  }
  return match;
}

function recordDuplicateKey(doc, where, seenKeys, problems) {
  if (typeof doc._key === 'string' && doc._key) {
    const first = seenKeys.get(doc._key);
    if (first) problems.push(`${where}: duplicate _key '${doc._key}' (already in ${first})`);
    else seenKeys.set(doc._key, where);
  }
}

function validateRootDocument(doc, { location, pack, seenKeys, problems }) {
  recordDuplicateKey(doc, location, seenKeys, problems);
  const keyParts = parseKey(doc, location, problems);
  let id = null;
  if (doc._id === undefined || doc._id === null || doc._id === '') {
    problems.push(`${location}: missing _id`);
  } else if (typeof doc._id !== 'string') {
    problems.push(`${location}: invalid _id ${JSON.stringify(doc._id)}`);
  } else {
    id = doc._id;
  }
  if (keyParts && id) {
    const [, collection, keyId] = keyParts;
    if (keyId !== id) {
      problems.push(`${location}: _key '${doc._key}' does not match _id '${id}'`);
    }
    const expected = collectionFor(pack.type);
    if (expected && collection !== expected && collection !== 'folders') {
      problems.push(
        `${location}: _key '${doc._key}' has collection '${collection}'; expected '${expected}' or 'folders'`,
      );
    }
  }
  return {
    collection: keyParts ? keyParts[1] : collectionFor(pack.type),
    id,
  };
}

function validateEmbedded(document, { location, collections, ids, contextPath, seenKeys, problems }) {
  const collection = collections[collections.length - 1];
  const hierarchy =
    typeof collection === 'string' && Object.hasOwn(HIERARCHY, collection) ? HIERARCHY[collection] : null;
  if (!hierarchy) return;
  for (const [name, kind] of Object.entries(hierarchy)) {
    const value = document[name];
    const path = contextPath ? `${contextPath}.${name}` : name;
    if (Array.isArray(kind)) {
      if (value === undefined || value === null) continue;
      if (!Array.isArray(value)) {
        problems.push(`${location}: ${path}: expected a list of embedded documents`);
        continue;
      }
      value.forEach((child, index) => {
        validateEmbeddedDocument(child, {
          location,
          collections,
          ids,
          contextPath: `${path}[${index}]`,
          collectionName: name,
          seenKeys,
          problems,
        });
      });
    } else {
      if (value === undefined || value === null) continue;
      if (typeof value !== 'object' || Array.isArray(value)) {
        problems.push(`${location}: ${path}: expected an embedded document mapping`);
        continue;
      }
      validateEmbeddedDocument(value, {
        location,
        collections,
        ids,
        contextPath: path,
        collectionName: name,
        seenKeys,
        problems,
      });
    }
  }
}

function validateEmbeddedDocument(
  document,
  { location, collections, ids, contextPath, collectionName, seenKeys, problems },
) {
  const prefix = `${location}: ${contextPath}`;
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    problems.push(`${prefix}: expected a document mapping`);
    return;
  }
  recordDuplicateKey(document, prefix, seenKeys, problems);
  const expectedCollection = [...collections, collectionName].join('.');
  let id = null;
  if (document._id === undefined || document._id === null || document._id === '') {
    problems.push(`${prefix}: missing _id`);
  } else if (typeof document._id !== 'string') {
    problems.push(`${prefix}: invalid _id ${JSON.stringify(document._id)}`);
  } else {
    id = document._id;
  }
  const keyParts = parseKey(document, prefix, problems, `!${expectedCollection}!<ids>`);
  if (keyParts) {
    const [, collection, idPath] = keyParts;
    if (collection !== expectedCollection) {
      problems.push(
        `${prefix}: _key '${document._key}' has collection '${collection}'; expected '${expectedCollection}'`,
      );
    }
    if (ids && id) {
      const expectedIdPath = [...ids, id].join('.');
      if (idPath !== expectedIdPath) {
        problems.push(`${prefix}: _key '${document._key}' does not match expected id path '${expectedIdPath}'`);
      }
    }
  }
  const currentIds = ids && id ? [...ids, id] : null;
  validateEmbedded(document, {
    location,
    collections: [...collections, collectionName],
    ids: currentIds,
    contextPath,
    seenKeys,
    problems,
  });
}

/**
 * Checks the manifest's pack declarations against the YAML sources compilePack reads.
 * Returns the declared packs and every problem found, with repo-relative locations.
 */
export async function validatePackSources(root = '.') {
  const base = resolve(root);
  const problems = [];
  const manifestPath = join(base, SRC, 'system.yaml');
  let manifestSource;
  try {
    manifestSource = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { packs: [], problems: [`${MANIFEST}: missing manifest`] };
    throw error;
  }
  let manifest;
  try {
    manifest = yaml.load(manifestSource);
  } catch (error) {
    return { packs: [], problems: [`${MANIFEST}: invalid YAML: ${describeYamlError(error)}`] };
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { packs: [], problems: [`${MANIFEST}: manifest must be a mapping`] };
  }
  if (!Array.isArray(manifest.packs)) {
    return { packs: [], problems: [`${MANIFEST}: packs must be a list`] };
  }

  const packs = [];
  const declared = new Set();
  for (const [index, pack] of manifest.packs.entries()) {
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
      problems.push(`${MANIFEST}: pack #${index + 1} must be a mapping`);
      continue;
    }
    if (typeof pack.path !== 'string' || !pack.path) {
      problems.push(`${MANIFEST}: pack #${index + 1} has no path`);
      continue;
    }
    const match = PACK_PATH_PATTERN.exec(pack.path);
    const name = match?.[1];
    if (!match || name === '.' || name === '..' || name.includes('\0') || /[\r\n]/.test(name)) {
      problems.push(`${MANIFEST}: invalid pack path '${pack.path}'; expected packs/<name>`);
      continue;
    }
    const path = `${PACKS}/${name}`;
    if (declared.has(path)) {
      problems.push(`${MANIFEST}: pack path ${path} is declared more than once`);
      continue;
    }
    declared.add(path);
    if (typeof pack.type !== 'string' || !pack.type) {
      problems.push(`${MANIFEST}: ${path} has no type`);
    } else if (!collectionFor(pack.type)) {
      problems.push(`${MANIFEST}: ${path} has unknown type '${pack.type}'`);
    }
    packs.push({ path, type: pack.type });
  }

  const packEntries = await readdir(join(base, SRC, PACKS), { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of packEntries) {
    if (!entry.isDirectory()) continue;
    const path = `${PACKS}/${entry.name}`;
    if (!declared.has(path)) problems.push(`${SRC}/${path}: not declared in ${MANIFEST}`);
  }

  const canonicalPacks = await canonicalOrResolved(join(base, SRC, PACKS));
  const canonicalSources = new Map();
  for (const pack of packs) {
    const source = join(base, SRC, ...pack.path.split('/'));
    const exists = await stat(source)
      .then((info) => info.isDirectory())
      .catch((error) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
        throw error;
      });
    if (!exists) {
      problems.push(`${MANIFEST}: ${pack.path} has no source directory`);
      continue;
    }
    const canonicalSource = await realpath(source);
    if (!isPathInside(canonicalSource, canonicalPacks)) {
      problems.push(`${MANIFEST}: ${pack.path} resolves outside ${SRC}/${PACKS}`);
      continue;
    }
    const previous = canonicalSources.get(canonicalSource);
    if (previous) {
      problems.push(`${MANIFEST}: pack path ${pack.path} resolves to the same directory as ${previous}`);
      continue;
    }
    canonicalSources.set(canonicalSource, pack.path);

    const files = await yamlFiles(source);
    const seenKeys = new Map();
    for (const file of files) {
      const location = shown(base, file);
      const sourceText = await readFile(file, 'utf8');
      let doc;
      try {
        doc = yaml.load(sourceText);
      } catch (error) {
        problems.push(`${location}: invalid YAML: ${describeYamlError(error)}`);
        continue;
      }
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
        problems.push(`${location}: invalid YAML: expected a document mapping`);
        continue;
      }
      const rootDocument = validateRootDocument(doc, { location, pack, seenKeys, problems });
      validateEmbedded(doc, {
        location,
        collections: [rootDocument.collection],
        ids: rootDocument.id ? [rootDocument.id] : null,
        contextPath: '',
        seenKeys,
        problems,
      });
    }
  }

  return { packs, problems };
}

function describeYamlError(error) {
  if (error.mark) {
    return `${error.reason} (line ${error.mark.line + 1}, column ${error.mark.column + 1})`;
  }
  return error.message;
}
