import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { packsInUse } from './pack-locks.mjs';

const pathsToRemove = ['dist', 'build'];

try {
  const open = [];
  for (const path of pathsToRemove) {
    const dir = join(path, 'packs');
    const inUse = await packsInUse(dir);
    if (inUse.length) open.push(`Foundry has ${inUse.join(', ')} open in ${dir}`);
  }
  if (open.length) {
    console.error(
      `Cleanup refused: ${open.join('; ')}. Nothing was removed. Return the world to Setup or stop start-dev, ` +
        'then retry `yarn clean`. Do not use `start-dev restart-world`: it reopens the packs.',
    );
    process.exitCode = 1;
  } else {
    await Promise.all(pathsToRemove.map((path) => rm(path, { recursive: true, force: true })));
  }
} catch (error) {
  console.error(`Cleanup failed: ${error.message}`);
  process.exitCode = 1;
}
