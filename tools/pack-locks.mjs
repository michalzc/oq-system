import { execFile } from 'node:child_process';
import { lstat, readFile, readdir, readlink, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ClassicLevel } from 'classic-level';

const missing = (error) => ['ENOENT', 'ENOTDIR'].includes(error.code);
const gone = (error) => ['ENOENT', 'ESRCH'].includes(error.code);
const unreadable = (error) => ['EACCES', 'EPERM'].includes(error.code);

/** True only for a directory path, not a symlink to one. */
export async function isRealDirectory(path) {
  const info = await lstat(path).catch((error) => {
    if (missing(error)) return null;
    throw error;
  });
  return Boolean(info?.isDirectory());
}

async function listPackLocks(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (missing(error)) return [];
    throw error;
  });
  const locks = new Map();
  await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map(async (entry) => {
        const target = await realpath(join(dir, entry.name, 'LOCK')).catch((error) => {
          if (missing(error)) return null;
          throw error;
        });
        if (!target) return;
        const info = await stat(target, { bigint: true }).catch((error) => {
          if (missing(error)) return null;
          throw error;
        });
        if (!info) return;
        const lock = locks.get(target) ?? { target, inode: String(info.ino), packs: [] };
        lock.packs.push(entry.name);
        locks.set(target, lock);
      }),
  );
  return [...locks.values()];
}

async function lockedInodes(proc) {
  const table = await readFile(join(proc, 'locks'), 'utf8').catch((error) => {
    if (missing(error)) throw new Error('Cannot check for open packs without /proc.');
    throw error;
  });
  return new Set([...table.matchAll(/ [0-9a-f]+:[0-9a-f]+:(\d+) /g)].map((match) => match[1]));
}

async function openFileTargets(proc) {
  const pids = await readdir(proc).catch((error) => {
    if (missing(error)) throw new Error('Cannot check for open packs without /proc.');
    throw error;
  });
  const targets = new Set();
  for (const pid of pids) {
    if (!/^\d+$/.test(pid)) continue;
    const fds = await readdir(join(proc, pid, 'fd')).catch((error) => {
      // Exited processes vanish; another user's POSIX locks are still seen in /proc/locks.
      if (gone(error) || unreadable(error)) return [];
      throw error;
    });
    for (const fd of fds) {
      const target = await readlink(join(proc, pid, 'fd', fd)).catch((error) => {
        if (gone(error) || unreadable(error)) return null;
        throw error;
      });
      if (target) targets.add(target);
    }
  }
  return targets;
}

/**
 * Names of the pack entries under `dir` whose LevelDB LOCK file a process (a running Foundry) holds open. Reads /proc
 * only so idle databases are not opened and their LOG files not rotated. Throws when inspection is unavailable.
 * @param {string} dir
 * @param {string} [proc]
 * @returns {Promise<string[]>}
 */
export async function packsInUse(dir, proc = '/proc') {
  const locks = await listPackLocks(dir);
  if (!locks.length) return [];
  const locked = await lockedInodes(proc);
  const targets = await openFileTargets(proc);
  const inUse = new Set();
  for (const lock of locks) {
    if (!locked.has(lock.inode) && !targets.has(lock.target)) continue;
    for (const pack of lock.packs) inUse.add(pack);
  }
  return [...inUse].sort();
}

const SHARED_STATUSES = new Set(['idle', 'missing', 'in-use', 'unavailable']);

function parseSharedInspection(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !SHARED_STATUSES.has(parsed.status)) return null;
  if (parsed.status === 'unavailable') {
    return {
      status: 'unavailable',
      reason: typeof parsed.reason === 'string' ? parsed.reason : 'pack inspection is unavailable',
    };
  }
  if (!Array.isArray(parsed.packs) || parsed.packs.some((pack) => typeof pack !== 'string')) return null;
  return { status: parsed.status, packs: parsed.packs };
}

function inspectShared(directory, command) {
  return new Promise((resolve) => {
    try {
      execFile(command, ['--json', directory], { encoding: 'utf8' }, (_error, stdout) => {
        resolve(parseSharedInspection(stdout));
      });
    } catch {
      resolve(null);
    }
  });
}

async function inspectLocally(directory, proc) {
  try {
    const info = await stat(directory);
    if (!info.isDirectory()) return { status: 'unavailable', reason: `Not a directory: ${directory}` };
    const packs = await packsInUse(directory, proc);
    return packs.length ? { status: 'in-use', packs } : { status: 'idle', packs: [] };
  } catch (error) {
    if (error.code === 'ENOENT') return { status: 'missing', packs: [] };
    return { status: 'unavailable', reason: error.message };
  }
}

/**
 * Reports whether processes hold packs under `directory` open, using the shared `foundry-packs-in-use --json` check
 * when it is available and the local /proc scan as a fallback for standalone Yarn builds. An unavailable result is
 * never reported as idle.
 * @param {string} directory
 * @param {{ command?: string, proc?: string }} [options]
 * @returns {Promise<{status: 'idle'|'missing'|'in-use'|'unavailable', packs?: string[], reason?: string}>}
 */
export async function inspectPacks(directory, { command = 'foundry-packs-in-use', proc = '/proc' } = {}) {
  const shared = await inspectShared(directory, command);
  return shared ?? inspectLocally(directory, proc);
}

/**
 * Deletes each generated pack directory under `outputDir/packs` after reacquiring its LevelDB lock, so a pack opened
 * after the preflight is not removed. Symlinked outputs and entries are left for the caller's directory cleanup,
 * which unlinks them without touching their targets.
 * @param {string} outputDir
 */
export async function destroyGeneratedPacks(outputDir) {
  if (!(await isRealDirectory(outputDir))) return;
  const dir = join(outputDir, 'packs');
  if (!(await isRealDirectory(dir))) return;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const pack = join(dir, entry.name);
    const hasLock = await lstat(join(pack, 'LOCK')).then(
      () => true,
      (error) => {
        if (missing(error)) return false;
        throw error;
      },
    );
    if (hasLock) await ClassicLevel.destroy(pack);
  }
}
