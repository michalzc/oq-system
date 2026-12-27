import { execFile } from 'node:child_process';
import { lstat, readFile, readdir, readlink, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { ClassicLevel } from 'classic-level';

const missing = (error) => ['ENOENT', 'ENOTDIR'].includes(error.code);
const gone = (error) => ['ENOENT', 'ESRCH'].includes(error.code);
const unreadable = (error) => ['EACCES', 'EPERM'].includes(error.code);
const HOST_PID_NAMESPACE = 'pid:[4026531836]';

export const isLockError = (error) =>
  error?.code === 'LEVEL_LOCKED' || /LOCK: .*already held/.test(error?.message ?? '');

/** True only for a directory path, not a symlink to one. */
export async function isRealDirectory(path) {
  const info = await lstat(path).catch((error) => {
    if (missing(error)) return null;
    throw error;
  });
  return Boolean(info?.isDirectory());
}

async function directoriesIn(root) {
  const directories = new Map([[await realpath(root), ['.']]]);
  for (const [directory, [name]] of directories) {
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (missing(error)) return [];
      throw error;
    });
    for (const entry of entries) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const path = join(directory, entry.name);
      let target;
      try {
        target = await realpath(path);
      } catch (error) {
        if (!missing(error)) throw error;
        if (!entry.isSymbolicLink()) continue;
        // The pack behind a dangling link may have been deleted while it was open.
        target = resolve(directory, await readlink(path));
      }
      directories.set(target, [...(directories.get(target) ?? []), join(name, entry.name)]);
    }
  }
  return directories;
}

async function assertProcAvailable(proc) {
  const fds = await readdir(join(proc, 'self', 'fd')).catch((error) => {
    if (missing(error)) throw new Error('Cannot check for open packs without /proc.');
    throw error;
  });
  if (!fds.length) throw new Error('Cannot check for open packs without /proc.');
  const namespace = await readlink(join(proc, 'self', 'ns', 'pid')).catch((error) => {
    if (missing(error)) throw new Error('Cannot check for open packs without /proc.');
    throw error;
  });
  if (namespace !== HOST_PID_NAMESPACE) {
    throw new Error("Cannot see the host's processes from inside a container or sandbox (a separate PID namespace).");
  }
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

function deletedPack(file, directories) {
  const suffix = '/LOCK (deleted)';
  if (!file.endsWith(suffix)) return [];
  const pack = file.slice(0, -suffix.length);
  if (directories.has(pack)) return directories.get(pack);
  for (let parent = dirname(pack); parent !== dirname(parent); parent = dirname(parent)) {
    if (directories.has(parent)) return [join(directories.get(parent)[0], pack.slice(parent.length + 1))];
  }
  return [];
}

/**
 * Names of the packs under `dir`, at any depth, whose LevelDB LOCK file a process (a running Foundry) holds open.
 * Reads /proc only so idle databases are not opened and their LOG files not rotated. Throws when inspection is
 * unavailable.
 * @param {string} dir
 * @param {string} [proc]
 * @returns {Promise<string[]>}
 */
export async function packsInUse(dir, proc = '/proc') {
  await assertProcAvailable(proc);
  const directories = await directoriesIn(dir);
  const locked = await lockedInodes(proc);
  const targets = await openFileTargets(proc);
  const inUse = new Set();
  const use = (names) => {
    for (const name of names) inUse.add(name);
  };
  for (const [path, names] of directories) {
    let lock;
    try {
      lock = await realpath(join(path, 'LOCK'));
    } catch (error) {
      if (missing(error)) continue;
      throw error;
    }
    if (targets.has(lock) || locked.has(String((await stat(lock, { bigint: true })).ino))) use(names);
  }
  for (const file of targets) use(deletedPack(file, directories));
  return [...inUse].sort();
}

const SHARED_EXIT_CODES = { idle: 0, missing: 0, 'in-use': 1, unavailable: 3 };

function parseSharedInspection(stdout, code) {
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (!Object.hasOwn(SHARED_EXIT_CODES, parsed.status)) return null;
  if (code !== SHARED_EXIT_CODES[parsed.status]) return null;
  if (parsed.status === 'unavailable') {
    if (typeof parsed.reason !== 'string' || !parsed.reason) return null;
    return { status: 'unavailable', reason: parsed.reason };
  }
  if (!Array.isArray(parsed.packs) || parsed.packs.some((pack) => typeof pack !== 'string' || !pack)) {
    return null;
  }
  if ((parsed.status === 'idle' || parsed.status === 'missing') && parsed.packs.length) return null;
  if (parsed.status === 'in-use' && !parsed.packs.length) return null;
  return { status: parsed.status, packs: parsed.packs };
}

function inspectShared(directory, command) {
  return new Promise((resolvePromise) => {
    try {
      execFile(command, ['--json', directory], { encoding: 'utf8' }, (error, stdout) => {
        const code = error ? (typeof error.code === 'number' ? error.code : null) : 0;
        resolvePromise(parseSharedInspection(stdout, code));
      });
    } catch {
      resolvePromise(null);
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

export function inspectionProblem(inspection, directory) {
  if (inspection.status === 'in-use') return `Foundry has ${inspection.packs.join(', ')} open in ${directory}`;
  if (inspection.status === 'idle' || inspection.status === 'missing') return null;
  return `Cannot check for open packs in ${directory}: ${inspection.reason ?? 'pack inspection is unavailable'}`;
}

async function generatedPackDirs(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const packs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const path = join(dir, entry.name);
    const hasLock = await lstat(join(path, 'LOCK')).then(
      () => true,
      (error) => {
        if (missing(error)) return false;
        throw error;
      },
    );
    if (hasLock) packs.push(path);
    else packs.push(...(await generatedPackDirs(path)));
  }
  return packs;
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
  for (const pack of await generatedPackDirs(dir)) await ClassicLevel.destroy(pack);
}
