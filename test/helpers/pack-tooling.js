import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ClassicLevel } from 'classic-level';

const EXIT_CODES = { idle: 0, missing: 0, 'in-use': 1, unavailable: 3 };

export function runProcess(command, args, { cwd, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('exit', (code) => resolve({ code, stdout, stderr }));
  });
}

export function runTool(script, root, { args = [], env = {} } = {}) {
  return runProcess(process.execPath, [script, ...args], {
    cwd: root,
    env: { PATH: join(root, 'empty-bin'), ...env },
  });
}

export async function fakeCli(
  root,
  result,
  { exit = EXIT_CODES[result?.status] ?? 0, output = JSON.stringify(result) } = {},
) {
  const bin = join(root, 'bin');
  await mkdir(bin, { recursive: true });
  const log = join(root, 'cli-calls.log');
  const script = `#!${process.execPath}
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n');
console.log(${JSON.stringify(output)});
process.exit(${exit});
`;
  await writeFile(join(bin, 'foundry-packs-in-use'), script, { mode: 0o755 });
  return { path: bin, log };
}

export async function cliCalls(log) {
  return (await readFile(log, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

export async function closedPack(destination, sentinel = 'Original') {
  const database = new ClassicLevel(destination);
  await database.open();
  await database.put('sentinel', sentinel);
  await database.close();
  return destination;
}

export async function readLevelDB(destination, key) {
  const database = new ClassicLevel(destination, { createIfMissing: false, valueEncoding: 'json' });
  try {
    await database.open();
    return await database.get(key);
  } finally {
    await database.close();
  }
}

export async function readSentinel(destination) {
  const database = new ClassicLevel(destination, { createIfMissing: false });
  try {
    await database.open();
    return await database.get('sentinel');
  } finally {
    await database.close();
  }
}
