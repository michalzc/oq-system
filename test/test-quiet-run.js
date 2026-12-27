import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const QUIET_RUN = fileURLToPath(new URL('../tools/quiet-run.mjs', import.meta.url));

async function run(...args) {
  const child = spawn(process.execPath, [QUIET_RUN, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const [code] = await once(child, 'exit');
  return { code, stdout, stderr };
}

describe('tools/quiet-run.mjs', function () {
  it('Should print only the final summary when the command succeeds', async function () {
    const output = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`).join('\n');
    const result = await run(process.execPath, '-e', `console.log(${JSON.stringify(output)})`);

    assert.equal(result.code, 0);
    assert.equal(result.stdout, `${Array.from({ length: 12 }, (_, index) => `line ${index + 9}`).join('\n')}\n`);
    assert.equal(result.stderr, '');
  });

  it('Should print all diagnostics and preserve the exit code when the command fails', async function () {
    const result = await run(process.execPath, '-e', 'console.log("line 1"); console.log("line 2"); process.exit(3)');

    assert.equal(result.code, 3);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /line 1\nline 2\n/);
    assert.match(result.stderr, /exited with code 3/);
  });
});
