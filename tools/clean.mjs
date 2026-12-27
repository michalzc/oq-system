import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { destroyGeneratedPacks, inspectPacks, isRealDirectory } from './pack-locks.mjs';

const pathsToRemove = ['dist', 'build'];
const remedy =
  'Return the world to Setup or stop start-dev, then retry `yarn clean`. ' +
  'Do not use `start-dev restart-world`: it reopens the packs.';

const isLockError = (error) => error?.code === 'LEVEL_LOCKED' || /LOCK: .*already held/.test(error?.message ?? '');

try {
  const problems = [];
  for (const path of pathsToRemove) {
    if (!(await isRealDirectory(path))) continue;
    const dir = join(path, 'packs');
    if (!(await isRealDirectory(dir))) continue;
    const inspection = await inspectPacks(dir);
    if (inspection.status === 'in-use') {
      problems.push(`Foundry has ${inspection.packs.join(', ')} open in ${dir}`);
    } else if (inspection.status !== 'idle' && inspection.status !== 'missing') {
      problems.push(`Cannot check for open packs in ${dir}: ${inspection.reason}`);
    }
  }
  if (problems.length) {
    console.error(`Cleanup refused: ${problems.join('; ')}. Nothing was removed. ${remedy}`);
    process.exitCode = 1;
  } else {
    for (const path of pathsToRemove) {
      await destroyGeneratedPacks(path);
    }
    await Promise.all(pathsToRemove.map((path) => rm(path, { recursive: true, force: true })));
  }
} catch (error) {
  if (isLockError(error)) {
    console.error(`Cleanup stopped while deleting generated packs: ${error.message}. ${remedy}`);
  } else {
    console.error(`Cleanup failed: ${error.message}`);
  }
  process.exitCode = 1;
}
