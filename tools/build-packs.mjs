import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { packsInUse } from './pack-locks.mjs';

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

const packs = await subdirs(PACKS);
const outDir = check ? await mkdtemp(join(tmpdir(), 'oq-packs-')) : BUILD_PACKS;

if (!check) {
  const inUse = await packsInUse(BUILD_PACKS);
  if (inUse.length) {
    console.error(
      `Foundry has ${inUse.join(', ')} open in ${BUILD_PACKS}. Run \`start-dev restart-world\`, or leave the ` +
        'world for Setup before building packs; `yarn check:packs` only checks that they compile.',
    );
    process.exit(1);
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
