import { spawn } from 'node:child_process';
import { mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SUCCESS_LINES = 12;
const [command, ...args] = process.argv.slice(2);

if (!command) {
  console.error('Usage: node tools/quiet-run.mjs <command> [args...]');
  process.exitCode = 2;
} else {
  const dir = await mkdtemp(join(tmpdir(), 'oq-quiet-'));
  const logPath = join(dir, 'output.log');
  const log = await open(logPath, 'w');
  try {
    const child = spawn(command, args, {
      stdio: ['ignore', log.fd, log.fd],
      shell: process.platform === 'win32',
    });
    const result = await new Promise((resolve) => {
      child.once('error', (error) => resolve({ error }));
      child.once('exit', (code, signal) => resolve({ code, signal }));
    });
    const output = await readFile(logPath, 'utf8');
    if (result.error) {
      console.error(`Could not run ${command}: ${result.error.message}`);
      process.exitCode = 1;
    } else if (result.code === 0) {
      const summary = output.trimEnd().split('\n').slice(-SUCCESS_LINES).join('\n');
      if (summary) console.log(summary);
    } else {
      process.stderr.write(output);
      process.stderr.write(
        result.signal ? `${command} terminated by ${result.signal}\n` : `${command} exited with code ${result.code}\n`,
      );
      process.exitCode = result.code ?? 1;
    }
  } finally {
    await log.close();
    await rm(dir, { recursive: true, force: true });
  }
}
