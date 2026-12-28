import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { TYPE_COLLECTION_MAP } from '@foundryvtt/foundryvtt-cli/lib/package.mjs';
import yaml from 'js-yaml';

const SRC = 'src';
const MANIFEST = 'src/system.yaml';
const KEY_PATTERN = /^!([^!]+)!([^!]+)$/;
const collectionFor = (type) => (Object.hasOwn(TYPE_COLLECTION_MAP, type) ? TYPE_COLLECTION_MAP[type] : undefined);

const shown = (root, path) => relative(root, path).split(sep).join('/');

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
    const path = pack.path.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+$/, '');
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

  const packParents = await readdir(join(base, SRC, 'packs'), { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of packParents) {
    if (!entry.isDirectory()) continue;
    const path = `packs/${entry.name}`;
    if (!declared.has(path)) problems.push(`${SRC}/${path}: not declared in ${MANIFEST}`);
  }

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
      if (typeof doc._key === 'string' && doc._key) {
        const first = seenKeys.get(doc._key);
        if (first) problems.push(`${location}: duplicate _key '${doc._key}' (already in ${first})`);
        else seenKeys.set(doc._key, location);
      }
      let keyParts;
      if (doc._key === undefined || doc._key === null || doc._key === '') {
        problems.push(`${location}: missing _key`);
      } else if (typeof doc._key !== 'string') {
        problems.push(`${location}: malformed _key ${JSON.stringify(doc._key)}; expected '!<collection>!<id>'`);
      } else {
        keyParts = KEY_PATTERN.exec(doc._key);
        if (!keyParts) {
          problems.push(`${location}: malformed _key '${doc._key}'; expected '!<collection>!<id>'`);
        }
      }
      if (doc._id === undefined || doc._id === null || doc._id === '') {
        problems.push(`${location}: missing _id`);
      } else if (typeof doc._id !== 'string') {
        problems.push(`${location}: invalid _id ${JSON.stringify(doc._id)}`);
      }
      if (keyParts && typeof doc._id === 'string' && doc._id) {
        const [, collection, id] = keyParts;
        if (id !== doc._id) {
          problems.push(`${location}: _key '${doc._key}' does not match _id '${doc._id}'`);
        }
        const expected = collectionFor(pack.type);
        if (expected && collection !== expected && collection !== 'folders') {
          problems.push(
            `${location}: _key '${doc._key}' has collection '${collection}'; expected '${expected}' or 'folders'`,
          );
        }
      }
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
