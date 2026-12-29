// Makes a fresh git worktree usable: links the Foundry references the Nix shell created in the main checkout and
// installs the dependencies. Run it inside the worktree: `node tools/worktree-setup.mjs`.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHARED = ['foundryvtt-api', 'foundryvtt-api.md', 'foundry-dev-docs'];

/**
 * Links each shared reference of the main checkout into the worktree, leaving entries that exist there alone.
 * @param {string} main
 * @param {string} worktree
 * @returns {{linked: string[], missing: string[]}} `missing`: not in the main checkout, whose Nix shell creates them
 */
export function linkReferences(main, worktree) {
  const linked = [];
  const missing = [];
  for (const name of SHARED) {
    const source = path.join(main, name);
    const target = path.join(worktree, name);
    if (lstatSync(target, { throwIfNoEntry: false })) continue;
    if (!existsSync(source)) {
      missing.push(name);
      continue;
    }
    // To the link in the main checkout, not its store path, so it follows an update of `flake.lock`.
    symlinkSync(source, target);
    linked.push(name);
  }
  return { linked, missing };
}

function setup() {
  const git = (...args) => execFileSync('git', ['rev-parse', '--path-format=absolute', ...args], { encoding: 'utf8' });
  const worktree = git('--show-toplevel').trim();
  const main = path.dirname(git('--git-common-dir').trim());
  if (main === worktree) throw new Error(`${worktree} is the main checkout; run this inside a worktree`);
  const { linked, missing } = linkReferences(main, worktree);
  if (linked.length) console.log(`worktree-setup: linked ${linked.join(', ')}`);
  if (missing.length) console.warn(`worktree-setup: not in ${main}: ${missing.join(', ')} (open its Nix shell once)`);
  execFileSync('yarn', ['install', '--frozen-lockfile', '--silent'], { cwd: worktree, stdio: 'inherit' });
  console.log('worktree-setup: ok');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    setup();
  } catch (error) {
    console.error(`worktree-setup: ${error.message}`);
    process.exitCode = 1;
  }
}
