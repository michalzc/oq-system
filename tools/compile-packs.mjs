import { lstat, mkdir, realpath, rm } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { compilePack } from '@foundryvtt/foundryvtt-cli';

export function isPathInside(parent, child) {
  const rel = relative(parent, child);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

// Compiles validated pack sources into outDir, rejecting destinations outside outDir and
// symlinks that could redirect writes. Live-output lock handling stays in build-packs.mjs.
export async function compilePacks({ root, outDir, packs, log = false, onCompile = null }) {
  if (packs.length === 0) return;
  const destinationRoot = resolve(outDir);
  await mkdir(destinationRoot, { recursive: true });
  const realBase = await realpath(destinationRoot);
  const packsDir = join(destinationRoot, 'packs');
  let packsEntry;
  try {
    packsEntry = await lstat(packsDir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (packsEntry?.isSymbolicLink()) throw new Error('packs build destination is a symlink');
  if (packsEntry && !packsEntry.isDirectory()) throw new Error('packs build destination is not a directory');
  if (!packsEntry) await mkdir(packsDir, { recursive: true });
  if (!isPathInside(realBase, await realpath(packsDir))) {
    throw new Error('packs build destination is outside the temporary output');
  }

  const prepared = [];
  for (const pack of packs) {
    const segments = pack.path.split('/');
    const destination = resolve(destinationRoot, ...segments);
    if (!isPathInside(destinationRoot, destination)) {
      throw new Error(`Refusing to compile ${pack.path} outside output directory ${outDir}`);
    }
    const name = segments.slice(1).join('/');
    let existing;
    try {
      existing = await lstat(destination);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (existing) {
      if (existing.isSymbolicLink()) throw new Error(`packs build destination for ${name} is a symlink`);
      if (!isPathInside(realBase, await realpath(destination))) {
        throw new Error(`packs build destination for ${name} is outside the temporary output`);
      }
      await rm(destination, { recursive: true, force: true });
    }
    prepared.push({
      name,
      source: join(root, 'src', ...segments),
      destination,
      shownDestination: join(outDir, ...segments),
    });
  }

  await Promise.all(
    prepared.map(async (entry) => {
      if (onCompile) onCompile(entry.source, entry.shownDestination);
      try {
        await compilePack(entry.source, entry.destination, { yaml: true, recursive: true, log });
      } catch (error) {
        throw new Error(`packs build failed for ${entry.name}: ${error.message}`, { cause: error });
      }
    }),
  );
}
