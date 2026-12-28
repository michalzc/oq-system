import { readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// Compiled compendia live beside Vite's output and are built by tools/build-packs.mjs, outside Vite. A running world
// may hold them open, so no code build may touch them.
const PRESERVED_ENTRIES = new Set(['packs', '.git']);

function outputDirs(config) {
  const outDir = resolve(config.root, config.build.outDir);
  const outputs = config.build.rolldownOptions?.output;
  if (!outputs) return [outDir];
  const dirs = (Array.isArray(outputs) ? outputs : [outputs]).map((output) =>
    output.dir ? resolve(config.root, output.dir) : outDir,
  );
  return [...new Set(dirs)];
}

async function removeStaleOutput(directory) {
  let entries;
  try {
    entries = await readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  await Promise.all(
    entries
      .filter((entry) => !PRESERVED_ENTRIES.has(entry))
      .map((entry) => rm(join(directory, entry), { recursive: true, force: true })),
  );
}

/**
 * Remove stale build output while sparing compiled packs.
 * Vite's emptyOutDir is disabled so it cannot delete build/packs.
 */
export function cleanOutput() {
  let outDirs;
  let write;

  return {
    name: 'clean-output',
    config() {
      // Vite's --emptyOutDir flag could otherwise re-enable destructive cleanup.
      return { build: { emptyOutDir: false } };
    },
    configResolved(config) {
      outDirs = outputDirs(config);
      write = config.build.write;
    },
    // Run before Vite copies publicDir so removed public files stay removed.
    renderStart: {
      order: 'pre',
      async handler() {
        if (!write) return;
        await Promise.all(outDirs.map(removeStaleOutput));
      },
    },
  };
}
