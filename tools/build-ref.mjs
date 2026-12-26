/**
 * Puts the code of another git ref into build/, to compare its behaviour with the working tree in the running dev
 * world: `node tools/build-ref.mjs master`, then reload the page. `yarn build:code` puts the working tree's code back.
 * Packs stay as they are. The ref is built with the installed node_modules.
 */
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ref = process.argv[2];
if (!ref) {
  console.error('Usage: node tools/build-ref.mjs <git ref>');
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, '..');
const checkout = await mkdtemp(path.join(tmpdir(), 'oq-ref-'));
try {
  const commit = execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const archive = path.join(checkout, 'ref.tar');
  execFileSync('git', ['archive', '-o', archive, commit], { cwd: root });
  execFileSync('tar', ['xf', archive, '-C', checkout]);
  await symlink(path.join(root, 'node_modules'), path.join(checkout, 'node_modules'));
  // Copied only after a successful build, so a failure leaves build/ as it was.
  execFileSync('yarn', ['-s', 'build:code'], { cwd: checkout, stdio: 'inherit' });
  await cp(path.join(checkout, 'build'), path.join(root, 'build'), { recursive: true });
  console.log(`build/ now holds the code of ${ref} (${commit.slice(0, 7)}). Restore with: yarn build:code`);
} finally {
  await rm(checkout, { recursive: true, force: true });
}
