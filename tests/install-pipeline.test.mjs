import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PIPELINE_MANIFEST, REPO_ROOT } from '../scripts/check-docs.mjs';
import { applyInstall, main, planInstall, selfTest, sha256 } from '../scripts/install-pipeline.mjs';

function emptyProductRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'product-'));
  mkdirSync(join(dir, '.git'), { recursive: true });
  writeFileSync(join(dir, 'README.md'), '# product\n');
  return dir;
}

test('every manifest entry exists in this repo', () => {
  const missing = PIPELINE_MANIFEST.filter((file) => !existsSync(join(REPO_ROOT, file)));
  assert.deepEqual(missing, [], 'docs/PIPELINE.md promises these files to product repos');
});

test('a fresh product repo receives the whole pipeline', () => {
  const target = emptyProductRepo();
  const plan = planInstall({ target });
  assert.equal(plan.actions.length, PIPELINE_MANIFEST.length);
  assert.deepEqual(
    plan.actions.filter((a) => a.kind !== 'create'),
    [],
  );
  const written = applyInstall(plan);
  assert.equal(written.length, PIPELINE_MANIFEST.length);
  for (const file of PIPELINE_MANIFEST) {
    assert.ok(existsSync(join(target, file)), `${file} should be installed`);
    assert.deepEqual(
      sha256(readFileSync(join(target, file))),
      sha256(readFileSync(join(REPO_ROOT, file))),
      `${file} must be byte-identical to the source`,
    );
  }
  assert.ok(existsSync(join(target, 'docs/specs/TEMPLATE.md')), 'nested directories must be created');
});

test('installing twice reports the repo as in sync', () => {
  const target = emptyProductRepo();
  applyInstall(planInstall({ target }));
  const second = planInstall({ target });
  assert.deepEqual(second.counts, { identical: PIPELINE_MANIFEST.length });
  assert.deepEqual(applyInstall(second), [], 'nothing to write on a second run');
});

test('local edits in the product repo are never clobbered', () => {
  const target = emptyProductRepo();
  applyInstall(planInstall({ target }));
  const agents = join(target, 'AGENTS.md');
  writeFileSync(agents, '# Agent contract\n\nLocalised for this team.\n');

  const plan = planInstall({ target });
  assert.equal(plan.counts.conflict, 1);
  assert.equal(applyInstall(plan).length, 0, 'a conflict without --force writes nothing');
  assert.match(readFileSync(agents, 'utf8'), /Localised for this team/);

  const forced = planInstall({ target, force: true });
  assert.equal(forced.counts.overwrite, 1);
  applyInstall(forced);
  assert.equal(readFileSync(agents, 'utf8'), readFileSync(join(REPO_ROOT, 'AGENTS.md'), 'utf8'));
});

test('a product repo missing one file shows up as a single create, not noise', () => {
  const target = emptyProductRepo();
  applyInstall(planInstall({ target }));
  const removed = join(target, '.github/workflows/agent-pr-gate.yml');
  const backup = readFileSync(removed);
  writeFileSync(removed, 'name: stale\n');
  const plan = planInstall({ target });
  assert.equal(plan.counts.conflict, 1, 'the stale gate is the only drift');
  writeFileSync(removed, backup);
  assert.equal(planInstall({ target }).counts.identical, PIPELINE_MANIFEST.length);
});

test('--check exits 1 on drift and 0 when in sync', () => {
  const target = emptyProductRepo();
  const cli = (args) => spawnCli(args, target);
  assert.equal(cli(['--check']).status, 1, 'an empty repo is fully out of sync');
  applyInstall(planInstall({ target }));
  const clean = cli(['--check']);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /all manifest files in sync/);
});

test('--dry-run writes nothing and says so', () => {
  const target = emptyProductRepo();
  const run = spawnCli(['--dry-run'], target);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /dry run: nothing written/);
  assert.ok(!existsSync(join(target, 'AGENTS.md')));
});

test('install prints the follow-up checklist a human needs', () => {
  const target = emptyProductRepo();
  const run = spawnCli([], target);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /after install/);
  assert.match(run.stdout, /sync-labels\.mjs/);
  assert.match(run.stdout, /agent-pr-gate/);
  assert.match(run.stdout, /wrote \d+ file\(s\)/);
});

test('refuses a directory that is not a git checkout', () => {
  const dir = mkdtempSync(join(tmpdir(), 'not-a-repo-'));
  const run = spawnCli([], dir);
  assert.equal(run.status, 2);
  assert.match(run.stderr, /not a git checkout/);
  assert.equal(main(['--help']), 0);
});

test('selftest: install into a temp tree and verify every file round-trips', () => {
  const result = selfTest();
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  assert.equal(result.created, PIPELINE_MANIFEST.length);
  assert.equal(result.verified, PIPELINE_MANIFEST.length);
  assert.equal(spawnCli(['--selftest']).status, 0);
});

function spawnCli(args, target) {
  return spawnSync(process.execPath, [join(REPO_ROOT, 'scripts/install-pipeline.mjs'), target, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
}
