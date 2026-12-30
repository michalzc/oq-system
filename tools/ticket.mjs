// Prints a Backlog.md ticket without its dependency graph, which can be half of the output: `yarn -s ticket <ID>`.
// Names the checked-out branch on stderr, as reading the ticket is where work on it starts.
import { spawnSync } from 'node:child_process';
import { currentBranch, PROTECTED_BRANCH, TOPIC_BRANCH_HINT } from './current-branch.mjs';

const [id, ...rest] = process.argv.slice(2);
if (!/^OQ-\d+$/i.test(id ?? '') || rest.length) {
  console.error('Usage: yarn -s ticket OQ-<N>');
  process.exit(2);
}
const { error, status, stdout } = spawnSync('backlog', ['task', 'view', id, '--plain'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
if (error) console.error(`ticket: cannot run backlog: ${error.message}`);
const branch = currentBranch();
console.error(
  branch === PROTECTED_BRANCH ? `Branch: ${branch}, protected. ${TOPIC_BRANCH_HINT}` : `Branch: ${branch || 'none'}`,
);
process.stdout.write((stdout ?? '').replace(/^## Dependency Graph\n[\s\S]*?(?=^## )/m, ''));
process.exitCode = error ? 1 : status;
