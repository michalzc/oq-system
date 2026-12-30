import { execFileSync } from 'node:child_process';

export const PROTECTED_BRANCH = 'master';
export const TOPIC_BRANCH_HINT = 'Create a topic branch first, e.g. git switch -c feature/OQ-<N>-<slug>.';

/** The checked-out branch; '' on a detached HEAD, which has none. */
export function currentBranch() {
  try {
    return execFileSync('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}
