import { constants } from 'node:fs';
import {
  access,
  lstat,
  mkdir,
  readFile,
  readdir,
  readlink,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const BUILD_MANIFEST = '.oq-build-manifest.json';
const PROTECTED_DIRS = ['src', 'tools', 'test', 'docs', 'backlog', '.git', 'node_modules'];
const COMPILED_PACKS = join('build', 'packs');

const isSameOrInside = (path, parent) => {
  const rel = relative(parent, path);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

async function canonicalPath(path) {
  const absolute = resolve(path);
  try {
    return await realpath(absolute);
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
  const parent = dirname(absolute);
  if (parent === absolute) return absolute;
  const parentCanonical = await canonicalPath(parent);
  const candidate = join(parentCanonical, basename(absolute));
  const existing = await lstat(candidate).catch((error) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  });
  if (existing?.isSymbolicLink()) return canonicalPath(resolve(parentCanonical, await readlink(candidate)));
  return candidate;
}

function configuredOutputDirs(config) {
  const root = resolve(config.root);
  const defaultDir = resolve(root, config.build.outDir);
  const outputs = config.build.rolldownOptions?.output;
  if (!outputs) return [defaultDir];
  const dirs = (Array.isArray(outputs) ? outputs : [outputs]).map((output) =>
    output.dir ? resolve(root, output.dir) : defaultDir,
  );
  return [...new Set(dirs)];
}

async function resolveOutputEntries(config) {
  const root = resolve(config.root);
  const canonicalRoot = await canonicalPath(root);
  const canonicalPacks = await canonicalPath(join(root, COMPILED_PACKS));
  const protectedDirs = await Promise.all(
    PROTECTED_DIRS.map(async (name) => ({ name, canonical: await canonicalPath(join(root, name)) })),
  );
  return Promise.all(
    configuredOutputDirs(config).map(async (dir) => {
      const canonical = await canonicalPath(dir);
      const refuse = (reason) => {
        throw new Error(`Refusing unsafe Vite output directory '${dir}' (resolves to '${canonical}'): ${reason}.`);
      };
      if (isSameOrInside(canonicalRoot, canonical)) refuse('it equals or contains the project root');
      if (isSameOrInside(canonical, canonicalPacks)) refuse('it is or lies inside compiled pack output build/packs');
      for (const { name, canonical: protectedDir } of protectedDirs) {
        if (isSameOrInside(canonical, protectedDir) || isSameOrInside(protectedDir, canonical)) {
          refuse(`it overlaps protected directory ${name}`);
        }
      }
      return { dir, canonical };
    }),
  );
}

function validateManifestPath(entry, manifestPath) {
  if (typeof entry !== 'string' || entry.length === 0) {
    throw new Error(`Unsafe path ${JSON.stringify(entry)} in build manifest '${manifestPath}'.`);
  }
  if (entry.includes('\0') || entry.includes('\\')) {
    throw new Error(`Unsafe path '${entry}' in build manifest '${manifestPath}'.`);
  }
  if (entry.startsWith('/') || /^[A-Za-z]:/.test(entry)) {
    throw new Error(`Unsafe absolute path '${entry}' in build manifest '${manifestPath}'.`);
  }
  const segments = entry.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error(`Unsafe path '${entry}' in build manifest '${manifestPath}'.`);
  }
  if (segments[0] === 'packs' || segments[0] === '.git' || entry === BUILD_MANIFEST) {
    throw new Error(`Refusing to remove protected path '${entry}' declared in build manifest '${manifestPath}'.`);
  }
  return segments.join('/');
}

function parseManifest(source, manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(source);
  } catch (error) {
    throw new Error(`Invalid build manifest '${manifestPath}': ${error.message}`, { cause: error });
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || !Array.isArray(manifest.files)) {
    throw new Error(`Invalid build manifest '${manifestPath}': expected a "files" list.`);
  }
  return [...new Set(manifest.files.map((entry) => validateManifestPath(entry, manifestPath)))];
}

function targetPath(outDir, relativePath) {
  const target = resolve(outDir, ...relativePath.split('/'));
  const rel = relative(outDir, target);
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Unsafe path '${relativePath}' outside output directory '${outDir}'.`);
  }
  return target;
}

async function removableTarget(outDir, relativePath) {
  const segments = relativePath.split('/');
  let current = outDir;
  for (const segment of segments.slice(0, -1)) {
    current = join(current, segment);
    let info;
    try {
      info = await lstat(current);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
      throw error;
    }
    if (info.isSymbolicLink()) {
      throw new Error(`Refusing to remove '${relativePath}' through a symlink in '${outDir}'.`);
    }
    if (!info.isDirectory()) return null;
  }
  current = join(current, segments[segments.length - 1]);
  let info;
  try {
    info = await lstat(current);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
  if (info.isDirectory()) {
    throw new Error(`Refusing to remove directory '${relativePath}' declared in build manifest for '${outDir}'.`);
  }
  return current;
}

async function removeStaleOutput(outDir) {
  const manifestPath = join(outDir, BUILD_MANIFEST);
  let source;
  try {
    source = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  const files = parseManifest(source, manifestPath);
  const targets = [];
  for (const file of files) {
    targetPath(outDir, file);
    const target = await removableTarget(outDir, file);
    if (target) targets.push({ file, target });
  }
  const removed = [];
  for (const { file, target } of targets) {
    try {
      await rm(target, { recursive: false });
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') continue;
      throw error;
    }
    removed.push(file);
  }
  const directories = new Set();
  for (const file of removed) {
    const segments = file.split('/');
    for (let length = segments.length - 1; length >= 1; length -= 1) {
      directories.add(segments.slice(0, length).join('/'));
    }
  }
  const ordered = [...directories].sort(
    (left, right) => right.split('/').length - left.split('/').length || right.localeCompare(left),
  );
  for (const directory of ordered) {
    try {
      await rmdir(join(outDir, ...directory.split('/')));
    } catch (error) {
      if (['ENOENT', 'ENOTDIR', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) continue;
      throw error;
    }
  }
}

async function preflightPublicFiles(publicDir) {
  if (!publicDir) return [];
  const files = [];
  const activeDirectories = new Set();
  try {
    activeDirectories.add(await realpath(publicDir));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error(`Cannot read public directory '${publicDir}': ${error.message}`, { cause: error });
  }

  async function walk(directory, prefix) {
    let names;
    try {
      names = await readdir(directory);
    } catch (error) {
      const name = prefix || '.';
      throw new Error(`Cannot read public directory '${name}': ${error.message}`, { cause: error });
    }
    for (const name of names.sort()) {
      const path = join(directory, name);
      const relativePath = prefix ? `${prefix}/${name}` : name;
      if (relativePath === 'packs' || relativePath.startsWith('packs/')) {
        throw new Error(`Refusing to copy public path '${relativePath}': it targets protected build output 'packs/'`);
      }
      if (relativePath === '.git' || relativePath.startsWith('.git/')) {
        throw new Error(`Refusing to copy public path '${relativePath}': it targets protected build output '.git/'`);
      }
      if (relativePath === BUILD_MANIFEST) {
        throw new Error(`Refusing to copy public path '${relativePath}': it targets the build manifest`);
      }
      let info;
      try {
        info = await stat(path);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ELOOP') {
          throw new Error(`Cannot copy public path '${relativePath}': broken or unreadable symlink (${error.code})`, {
            cause: error,
          });
        }
        throw new Error(`Cannot copy public path '${relativePath}': ${error.message}`, { cause: error });
      }
      if (info.isDirectory()) {
        let canonical;
        try {
          canonical = await realpath(path);
        } catch (error) {
          throw new Error(`Cannot copy public directory '${relativePath}': ${error.message}`, { cause: error });
        }
        if (activeDirectories.has(canonical)) {
          throw new Error(`Cannot copy public directory '${relativePath}': symbolic link cycle`);
        }
        activeDirectories.add(canonical);
        await walk(path, relativePath);
        activeDirectories.delete(canonical);
      } else if (info.isFile()) {
        try {
          await access(path, constants.R_OK);
        } catch (error) {
          throw new Error(`Cannot copy public file '${relativePath}': ${error.message}`, { cause: error });
        }
        files.push(relativePath);
      } else {
        throw new Error(`Cannot copy public path '${relativePath}': unsupported file type`);
      }
    }
  }

  await walk(publicDir, '');
  return files;
}

async function writeManifest(entry, files) {
  const manifestPath = join(entry.dir, BUILD_MANIFEST);
  const safeFiles = [...new Set([...files].map((file) => validateManifestPath(file, manifestPath)))].sort();
  await mkdir(entry.dir, { recursive: true });
  const existing = await lstat(manifestPath).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existing && !existing.isFile()) {
    throw new Error(`Refusing to replace non-file build manifest '${manifestPath}'.`);
  }
  const temporary = `${manifestPath}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify({ files: safeFiles }, null, 2)}\n`);
  try {
    await rename(temporary, manifestPath);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

function findEntry(entries, root, dir) {
  if (typeof dir === 'string' && dir) {
    const resolved = resolve(root, dir);
    const match = entries.find((entry) => entry.dir === resolved);
    if (match) return match;
  }
  return entries.length === 1 ? entries[0] : undefined;
}

/**
 * Remove stale generated build output while sparing compiled packs and unrelated files.
 * Vite's emptyOutDir is disabled so it cannot delete build/packs.
 */
export function cleanOutput() {
  let root;
  let entries;
  let write;
  let publicDir;
  let copyPublicDir;
  const states = new WeakMap();

  function stateFor(context) {
    let state = states.get(context.environment);
    if (!state) {
      state = { cleaned: false, publicFiles: [], emitted: new Map() };
      states.set(context.environment, state);
    }
    return state;
  }

  return {
    name: 'clean-output',
    config() {
      // Vite's --emptyOutDir flag could otherwise re-enable destructive cleanup.
      return { build: { emptyOutDir: false } };
    },
    async configResolved(config) {
      root = resolve(config.root);
      write = config.build.write;
      publicDir = config.publicDir ? resolve(root, config.publicDir) : null;
      copyPublicDir = config.build.copyPublicDir !== false;
      entries = await resolveOutputEntries(config);
    },
    watchChange() {
      states.delete(this.environment);
    },
    // Runs before Vite copies publicDir and before stale output is removed, so an invalid public
    // tree fails the build without touching live output or compiled packs.
    renderStart: {
      order: 'pre',
      async handler() {
        if (!write) return;
        const state = stateFor(this);
        if (state.cleaned) return;
        const publicFiles = copyPublicDir ? await preflightPublicFiles(publicDir) : [];
        await Promise.all(entries.map((entry) => removeStaleOutput(entry.dir)));
        state.publicFiles = publicFiles;
        state.cleaned = true;
      },
    },
    generateBundle(outputOptions, bundle) {
      if (!write) return;
      const entry = findEntry(entries, root, outputOptions.dir);
      if (!entry) return;
      const state = stateFor(this);
      let emitted = state.emitted.get(entry.dir);
      if (!emitted) {
        emitted = new Set();
        state.emitted.set(entry.dir, emitted);
      }
      for (const fileName of Object.keys(bundle)) emitted.add(fileName);
    },
    async writeBundle(outputOptions, bundle) {
      if (!write) return;
      const entry = findEntry(entries, root, outputOptions.dir);
      if (!entry) return;
      const state = stateFor(this);
      const files = new Set(state.publicFiles);
      for (const fileName of Object.keys(bundle)) files.add(fileName);
      for (const fileName of state.emitted.get(entry.dir) ?? []) files.add(fileName);
      await writeManifest(entry, files);
    },
  };
}
