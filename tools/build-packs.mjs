import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { destroyGeneratedPacks, inspectPacks, inspectionProblem, isLockError } from './pack-locks.mjs';
import { validatePackSources } from './pack-sources.mjs';

// Compiles src/packs/ YAML into LevelDB packs under build/packs/.
// With --check, compiles into a temporary directory and removes it, leaving build/ alone: safe while a world runs.
const SRC = 'src';
const BUILD = 'build';
const BUILD_PACKS = join(BUILD, 'packs');
const check = process.argv.includes('--check');

const { packs, problems } = await validatePackSources('.');
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(`${problems.length} pack source problem(s); nothing was compiled.`);
  process.exit(1);
}

const outDir = check ? await mkdtemp(join(tmpdir(), 'oq-packs-')) : BUILD;

if (!check) {
  const inspection = await inspectPacks(BUILD_PACKS);
  const problem = inspectionProblem(inspection, BUILD_PACKS);
  const remedy =
    'Return the world to Setup or stop start-dev before building packs; ' +
    '`yarn check:packs` only checks that they compile.';
  if (problem) {
    const nothingRemoved = inspection.status === 'in-use' ? '' : ' Nothing was removed.';
    console.error(`${problem}.${nothingRemoved} ${remedy}`);
    process.exit(1);
  }
  try {
    await destroyGeneratedPacks(BUILD);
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
      const sourcePack = join(SRC, ...pack.path.split('/'));
      const destPack = join(outDir, ...pack.path.split('/'));
      const relativeDestination = relative(resolve(outDir), resolve(destPack));
      if (
        relativeDestination === '' ||
        relativeDestination === '..' ||
        relativeDestination.startsWith(`..${sep}`) ||
        isAbsolute(relativeDestination)
      ) {
        throw new Error(`Refusing to compile ${pack.path} outside output directory ${outDir}`);
      }
      console.log(`Compiling ${sourcePack} -> ${destPack}`);
      return compilePack(sourcePack, destPack, { yaml: true, recursive: true, log: !check });
    }),
  );
} finally {
  if (check) await rm(outDir, { recursive: true, force: true });
}
if (check) console.log(`All ${packs.length} packs compile.`);
