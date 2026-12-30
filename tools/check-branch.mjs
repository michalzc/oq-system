import { currentBranch, PROTECTED_BRANCH, TOPIC_BRANCH_HINT } from './current-branch.mjs';

// A detached HEAD has no branch name; let Git's own checks handle it.
if (currentBranch() === PROTECTED_BRANCH) {
  console.error(`Refusing commit on protected branch ${PROTECTED_BRANCH}. ${TOPIC_BRANCH_HINT}`);
  process.exitCode = 1;
}
