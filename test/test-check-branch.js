import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECK_BRANCH = fileURLToPath(new URL('../tools/check-branch.mjs', import.meta.url));

async function git(cwd, ...args) {
  const child = spawn('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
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

async function checkBranch(root) {
  const child = spawn(process.execPath, [CHECK_BRANCH], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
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

describe('tools/check-branch.mjs', function () {
  const roots = [];

  afterEach(async function () {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function repository(branch) {
    const root = await mkdtemp(join(tmpdir(), 'oq-check-branch-'));
    roots.push(root);
    await git(root, 'init', '-q');
    await git(root, 'symbolic-ref', 'HEAD', `refs/heads/${branch}`);
    return root;
  }

  it('Should refuse a commit on master', async function () {
    const root = await repository('master');
    const result = await checkBranch(root);

    assert.equal(result.code, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Refusing commit on protected branch master/);
    assert.match(result.stderr, /git switch -c feature\/OQ-<N>-<slug>/);
  });

  it('Should allow a commit on a topic branch', async function () {
    const root = await repository('feature/OQ-109-protect-fixtures');
    const result = await checkBranch(root);

    assert.equal(result.code, 0);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, '');
  });
});
