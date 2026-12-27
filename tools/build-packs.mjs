import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { destroyGeneratedPacks, inspectPacks } from './pack-locks.mjs';

// Compiles src/packs/ YAML into LevelDB packs under build/packs/.
// With --check, compiles into a temporary directory and removes it, leaving build/ alone: safe while a world runs.
const SRC = 'src';
const PACKS = join(SRC, 'packs');
const BUILD_PACKS = join('build', 'packs');
const check = process.argv.includes('--check');

const subdirs = async (path) =>
  (await readdir(path, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

const isLockError = (error) => error?.code === 'LEVEL_LOCKED' || /LOCK: .*already held/.test(error?.message ?? '');

const packs = await subdirs(PACKS);
const outDir = check ? await mkdtemp(join(tmpdir(), 'oq-packs-')) : BUILD_PACKS;

if (!check) {
  const inspection = await inspectPacks(BUILD_PACKS);
  const remedy =
    'Return the world to Setup or stop start-dev before building packs; ' +
    '`yarn check:packs` only checks that they compile.';
  if (inspection.status === 'in-use') {
    console.error(`Foundry has ${inspection.packs.join(', ')} open in ${BUILD_PACKS}. ${remedy}`);
    process.exit(1);
  }
  if (inspection.status !== 'idle' && inspection.status !== 'missing') {
    const reason = inspection.reason ? `: ${inspection.reason}` : '';
    console.error(`Cannot check for open packs in ${BUILD_PACKS}${reason}. Nothing was removed. ${remedy}`);
    process.exit(1);
  }
  try {
    await destroyGeneratedPacks('build');
  } catch (error) {
    if (isLockError(error)) {
      console.error(`Build stopped while deleting generated packs: ${error.message}. ${remedy}`);
      process.exit(1);
    }
    throw error;
  }
  // Drop the entire generated directory so removed packs cannot survive a rebuild.
  await rm(BUILD_PACKS, { recursive: true, force: true });
}

try {
  await Promise.all(
    packs.map((pack) => {
      const sourcePack = join(PACKS, pack);
      const destPack = join(outDir, pack);
      console.log(`Compiling ${sourcePack} -> ${destPack}`);
      return compilePack(sourcePack, destPack, { yaml: true, recursive: true, log: !check });
    }),
  );
} finally {
  if (check) await rm(outDir, { recursive: true, force: true });
}
if (check) console.log(`All ${packs.length} packs compile.`);
