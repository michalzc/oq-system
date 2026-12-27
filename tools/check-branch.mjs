import { execFileSync } from 'node:child_process';

let branch = '';
try {
  branch = execFileSync('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {
  // A detached HEAD has no branch name; let Git's own checks handle it.
}

if (branch === 'master') {
  console.error(
    'Refusing commit on protected branch master. Create a topic branch first, e.g. git switch -c feature/OQ-<N>-<slug>.',
  );
  process.exitCode = 1;
}
