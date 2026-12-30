// Prints a Backlog.md ticket without its dependency graph, which can be half of the output: `yarn -s ticket <ID>`.
import { spawnSync } from 'node:child_process';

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
process.stdout.write((stdout ?? '').replace(/^## Dependency Graph\n[\s\S]*?(?=^## )/m, ''));
process.exitCode = error ? 1 : status;
