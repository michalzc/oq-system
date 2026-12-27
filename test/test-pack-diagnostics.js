import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClassicLevel } from 'classic-level';
import { inspectPacks } from '../tools/pack-locks.mjs';
import { closedPack } from './helpers/pack-tooling.js';

const sharedCli = await new Promise((resolve) => {
  execFile('foundry-packs-in-use', ['--help'], (error) => resolve(error?.code !== 'ENOENT'));
});

function runSharedCli(args) {
  return new Promise((resolve) => {
    execFile('foundry-packs-in-use', args, { encoding: 'utf8' }, (_error, stdout) => {
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve(null);
      }
    });
  });
}

describe('foundry-packs-in-use contract', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  it('Should agree with the pinned shared diagnostic when the CLI is on PATH', async function () {
    if (!sharedCli) this.skip();
    const root = await mkdtemp(join(tmpdir(), 'oq-pack-diagnostics-'));
    roots.push(root);
    const packs = join(root, 'build', 'packs');
    await mkdir(packs, { recursive: true });

    const probe = await runSharedCli(['--json', packs]);
    assert.ok(probe, 'foundry-packs-in-use --json returned an invalid result');
    if (probe.status === 'unavailable') this.skip();

    const sharedOptions = { command: 'foundry-packs-in-use', proc: join(root, 'no-proc') };
    const localOptions = { command: join(root, 'missing-bin', 'foundry-packs-in-use'), proc: '/proc' };
    const check = async (directory, expected) => {
      assert.deepEqual(await inspectPacks(directory, sharedOptions), expected);
      assert.deepEqual(await inspectPacks(directory, localOptions), expected);
    };

    await check(join(packs, 'missing'), { status: 'missing', packs: [] });
    await check(packs, { status: 'idle', packs: [] });

    const pack = await closedPack(join(packs, 'gear'));
    await check(packs, { status: 'idle', packs: [] });

    const held = new ClassicLevel(pack);
    try {
      await held.open();
      await check(packs, { status: 'in-use', packs: ['gear'] });
      await rm(join(pack, 'LOCK'));
      await check(packs, { status: 'in-use', packs: ['gear'] });
    } finally {
      await held.close();
    }

    const nested = await closedPack(join(packs, 'sub', 'nested'));
    const nestedHeld = new ClassicLevel(nested);
    try {
      await nestedHeld.open();
      await check(packs, { status: 'in-use', packs: ['sub/nested'] });
    } finally {
      await nestedHeld.close();
    }
    await check(packs, { status: 'idle', packs: [] });
  });
});
