import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TICKET = fileURLToPath(new URL('../tools/ticket.mjs', import.meta.url));
const OUTPUT = '# OQ-1 - Title\n\n## Dependency Graph\nOQ-0\n\n## Description\nText\n';

describe('tools/ticket.mjs', function () {
  let root;

  beforeEach(function () {
    root = mkdtempSync(join(tmpdir(), 'oq-ticket-'));
    writeFileSync(join(root, 'backlog'), `#!/bin/sh\nprintf '%s' '${OUTPUT}'\n`, { mode: 0o755 });
    execFileSync('git', ['init', '-q'], { cwd: root });
  });

  afterEach(function () {
    rmSync(root, { recursive: true, force: true });
  });

  function ticket(branch) {
    execFileSync('git', ['symbolic-ref', 'HEAD', `refs/heads/${branch}`], { cwd: root });
    const env = { ...process.env, PATH: `${root}${delimiter}${process.env.PATH}` };
    return spawnSync(process.execPath, [TICKET, 'OQ-1'], { cwd: root, env, encoding: 'utf8' });
  }

  it('Should print the ticket without its dependency graph and name the branch apart from it', function () {
    const { status, stdout, stderr } = ticket('feature/OQ-1-title');
    assert.equal(status, 0);
    assert.equal(stdout, '# OQ-1 - Title\n\n## Description\nText\n');
    assert.equal(stderr, 'Branch: feature/OQ-1-title\n');
  });

  it('Should still print the ticket on master, with the way to a topic branch', function () {
    const { status, stdout, stderr } = ticket('master');
    assert.equal(status, 0);
    assert.match(stdout, /^# OQ-1/);
    assert.match(stderr, /^Branch: master, protected\. .*git switch -c feature\/OQ-<N>-<slug>/);
  });
});
