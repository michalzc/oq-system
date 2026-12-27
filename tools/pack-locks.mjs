import { readdir, readlink, realpath } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Names of the pack entries under `dir` whose LevelDB LOCK file a process (a running Foundry) holds open. Reads /proc
 * only: opening a locked database would rotate its LOG file even though the open fails. Without /proc (not Linux) it
 * finds nothing.
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
export async function packsInUse(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return [];
    throw error;
  });
  const packs = entries.filter((entry) => entry.isDirectory() || entry.isSymbolicLink()).map((entry) => entry.name);
  const lockTargets = new Map();
  await Promise.all(
    packs.map(async (pack) => {
      const target = await realpath(join(dir, pack, 'LOCK')).catch((error) => {
        if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
        throw error;
      });
      if (!target) return;
      if (!lockTargets.has(target)) lockTargets.set(target, []);
      lockTargets.get(target).push(pack);
    }),
  );
  if (!lockTargets.size) return [];

  const inUse = new Set();
  for (const pid of await readdir('/proc').catch(() => [])) {
    if (!/^\d+$/.test(pid)) continue;
    for (const fd of await readdir(`/proc/${pid}/fd`).catch(() => [])) {
      const target = await readlink(`/proc/${pid}/fd/${fd}`).catch(() => null);
      for (const pack of lockTargets.get(target) ?? []) inUse.add(pack);
    }
  }
  return [...inUse].sort();
}
