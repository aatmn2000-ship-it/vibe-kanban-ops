import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import {
  EXECUTORS,
  PHASES,
  branchName,
  buildCard,
  buildCommands,
  slugify,
  worktreePath,
} from '../scripts/new-card.mjs';

test('slugify produces branch-safe slugs', () => {
  assert.equal(slugify('Auth refresh'), 'auth-refresh');
  assert.equal(slugify('[OpenCode] Harden the gate!'), 'harden-the-gate');
  assert.equal(slugify('  Weird   CASE___mix  '), 'weird-case-mix');
  assert.equal(slugify('***'), '');
  assert.equal(slugify('Implement the spec from the Claude card'), 'implement-the-spec-from-the-claude-c');
  const long = slugify('A very long card title that keeps going and going past any sane branch name');
  assert.ok(long.length <= 36, `slug must stay short, got ${long.length}`);
  assert.match(long, /^[a-z0-9-]+$/, 'slug must be git-ref safe');
  assert.ok(!/-$/.test(long), 'a slug truncated on a dash must not keep it');
});

test('branchName follows the AGENTS.md convention', () => {
  assert.equal(branchName(12, 'Auth refresh'), 'vk/12-auth-refresh');
  assert.equal(branchName(undefined, 'Auth refresh'), 'vk/<issue>-auth-refresh');
  assert.match(branchName(3, 'x'.repeat(80)), /^vk\/3-/);
});

test('a plan card gets the Claude lane, both labels, and a review request', () => {
  const card = buildCard({ title: 'Write the product spec', executor: 'claude', phase: 'plan' });
  assert.deepEqual(card.labels, ['agent:claude', 'phase:plan', 'needs-review']);
  assert.equal(card.title, '[Claude Code] Write the product spec');
  assert.match(card.body, /^## Executor$/m);
  assert.match(card.body, /^## Phase$/m);
  assert.match(card.body, /^## Desired outcome$/m);
  assert.match(card.body, /^## Constraints$/m);
  assert.match(card.body, /docs\/specs\/NNNN-<slug>\.md/);
  assert.match(card.body, /gate\s+agent-pr-gate/);
});

test('the generated body mirrors the issue template sections', () => {
  const card = buildCard({ title: 'Implement', executor: 'opencode', phase: 'implement', hasSpec: true, spec: 'docs/specs/0007-x.md' });
  for (const section of ['Executor', 'Phase', 'Desired outcome', 'Constraints', 'Product repository']) {
    assert.ok(card.body.includes(`## ${section}`), `missing "## ${section}"`);
  }
  assert.ok(card.body.includes('`docs/specs/0007-x.md`'));
});

test('lane mismatches are warned about, not silently accepted', () => {
  const codexImplements = buildCard({ title: 't', executor: 'codex', phase: 'implement' });
  assert.ok(codexImplements.warnings.some((w) => /does not own the implementation/.test(w)));

  const claudeImplements = buildCard({ title: 't', executor: 'claude', phase: 'implement' });
  assert.ok(claudeImplements.warnings.some((w) => /Claude plans/.test(w)));

  const opencodePlans = buildCard({ title: 't', executor: 'opencode', phase: 'plan' });
  assert.ok(opencodePlans.warnings.some((w) => /Plans belong to the Claude lane/.test(w)));

  const noSpec = buildCard({ title: 't', executor: 'opencode', phase: 'implement' });
  assert.ok(noSpec.warnings.some((w) => /must read a spec first/.test(w)));

  const clean = buildCard({ title: 't', executor: 'opencode', phase: 'implement', spec: 'docs/specs/0002-a.md', hasSpec: true });
  assert.deepEqual(clean.warnings, []);
});

test('unknown executor or phase is a hard argument error', () => {
  assert.throws(() => buildCard({ title: 't', executor: 'cursor', phase: 'plan' }), /unknown --executor/);
  assert.throws(() => buildCard({ title: 't', executor: 'claude', phase: 'vibe' }), /unknown --phase/);
});

test('every executor and phase maps to a labels.json label', () => {
  for (const [key, value] of Object.entries(EXECUTORS)) assert.match(value.label, /^agent:/, key);
  for (const [key, value] of Object.entries(PHASES)) assert.match(value.label, /^phase:/, key);
});

test('worktreePath keeps one directory per branch', () => {
  const path = worktreePath('/home/dev/coding', 'vk/12-auth-refresh');
  assert.equal(path, '/home/dev/coding-worktrees/vk-12-auth-refresh');
  assert.ok(!path.includes('//'));
});

test('dry run prints commands and never invokes gh', () => {
  const card = buildCard({ title: 'Harden the gate', executor: 'opencode', phase: 'implement', issue: 8, hasSpec: true, spec: 'docs/specs/0008-x.md' });
  const commands = buildCommands({ repo: 'o/r', card, create: false, worktreeDir: 'wt', branch: 'vk/8-harden-the-gate' });
  assert.match(commands[0], /dry run/);
  assert.ok(commands.some((c) => c.startsWith('git switch -c vk/8-harden-the-gate')));
  assert.ok(commands.some((c) => /git worktree add wt\/vk-8-harden-the-gate/.test(c)));
  assert.ok(commands.some((c) => c.includes('gh issue create --repo o/r')));
});

test('without an issue number the branch stays a placeholder and says so', () => {
  const card = buildCard({ title: 'No number yet', executor: 'claude', phase: 'plan' });
  const commands = buildCommands({ repo: 'o/r', card, create: false, worktreeDir: '', branch: card.branch });
  assert.ok(commands.some((c) => /needs the issue number/.test(c)));
});

test('CLI: --help works, missing args exit 2, dry run prints the plan', () => {
  const repo = process.cwd();
  assert.equal(spawnSync(process.execPath, ['scripts/new-card.mjs', '--help'], { cwd: repo }).status, 0);
  assert.equal(spawnSync(process.execPath, ['scripts/new-card.mjs', '--title', 'x'], { cwd: repo }).status, 2);
  const run = spawnSync(
    process.execPath,
    ['scripts/new-card.mjs', '--title', 'Stand up the board', '--executor', 'claude', '--phase', 'plan', '--issue', '1', '--repo', 'o/r'],
    { cwd: repo, encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /branch   vk\/1-stand-up-the-board/);
  assert.match(run.stdout, /labels   agent:claude phase:plan needs-review/);
});

test('CLI: an unknown executor exits 2 with a readable message', () => {
  const run = spawnSync(
    process.execPath,
    ['scripts/new-card.mjs', '--title', 'x', '--executor', 'gpt', '--phase', 'plan'],
    { encoding: 'utf8' },
  );
  assert.equal(run.status, 2);
  assert.match(run.stderr, /unknown --executor "gpt"/);
});
