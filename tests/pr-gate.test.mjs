import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  COMMENT_MARKER,
  REQUIRED_HEADINGS,
  evaluate,
  main,
  renderComment,
} from '../scripts/pr-gate.mjs';

const BODY = [
  '## Summary',
  '',
  'Docs only.',
  '',
  '## Issue',
  '',
  'Fixes #3',
  '',
  '## Agent',
  '',
  '- [x] OpenCode (`agent:opencode`)',
  '',
  '## Test evidence',
  '',
  '- `node --test tests/` passes',
  '',
].join('\n');

function payload(overrides = {}) {
  return {
    labels: ['agent:opencode', 'needs-review'],
    title: 'Add docs/specs convention',
    body: BODY,
    headRef: 'vk/3-implement-spec',
    baseRef: 'main',
    isDraft: false,
    files: [{ filename: 'docs/specs/README.md', patch: '+# Specs' }],
    reviews: [{ state: 'APPROVED', author: { login: 'human' } }],
    ...overrides,
  };
}

const codes = (list) => list.map((f) => f.code);

test('a compliant PR passes with no findings', () => {
  const result = evaluate(payload());
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  assert.deepEqual(result.warnings, []);
  assert.equal(result.executor, 'agent:opencode');
});

test('labels accept both strings and GitHub label objects', () => {
  const result = evaluate(payload({ labels: [{ name: 'agent:codex' }, { name: 'needs-review' }] }));
  assert.equal(result.executor, 'agent:codex');
});

test('missing executor label fails', () => {
  const result = evaluate(payload({ labels: ['needs-review'] }));
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result.failures), ['no-executor-label']);
});

test('two executor labels fail: the lane must be unambiguous', () => {
  const result = evaluate(payload({ labels: ['agent:opencode', 'agent:claude'] }));
  assert.ok(codes(result.failures).includes('multiple-executor-labels'));
});

test('unknown executor label fails instead of silently passing', () => {
  const result = evaluate(payload({ labels: ['agent:cursor'] }));
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result.failures), ['unknown-executor-label']);
  assert.match(result.failures[0].message, /labels\.json/);
});

test('missing template headings fail with the exact list', () => {
  const result = evaluate(payload({ body: '## Summary\n\nquick fix\n' }));
  assert.ok(codes(result.failures).includes('missing-headings'));
  const message = result.failures.find((f) => f.code === 'missing-headings').message;
  for (const heading of REQUIRED_HEADINGS) {
    if (heading === '## Summary') continue;
    assert.ok(message.includes(heading), `${heading} should be listed as missing`);
  }
});

test('a PR with no linked card fails (AGENTS.md "Done means")', () => {
  const result = evaluate(payload({ body: BODY.replace('Fixes #3', 'n/a') }));
  assert.ok(codes(result.failures).includes('no-linked-issue'));
});

test('Refs and full URLs count as links; only Fixes/Closes auto-close', () => {
  const refs = evaluate(payload({ body: BODY.replace('Fixes #3', 'Refs #12') }));
  assert.equal(refs.ok, true);
  assert.deepEqual(refs.linkedIssues, ['12']);
  assert.deepEqual(refs.closingIssues, []);

  const url = evaluate(payload({ body: BODY.replace('Fixes #3', 'see https://github.com/o/r/issues/44') }));
  assert.deepEqual(url.linkedIssues, ['44']);
  assert.equal(url.ok, true, 'a bare issue URL is a link');
  assert.deepEqual(url.closingIssues, [], 'only a keyword closes');

  const crossRepo = evaluate(payload({ body: BODY.replace('Fixes #3', 'Fixes other/repo#77') }));
  assert.deepEqual(crossRepo.closingIssues, ['77']);

  const multi = evaluate({
    ...payload(),
    body: '## Summary\nS\n\n## Issue\n\nFixes #3. Refs #2. Closes #9, resolves #11.\n\n## Agent\n\na\n\n## Test evidence\n\ne\n',
  });
  assert.deepEqual(multi.closingIssues.sort(), ['11', '3', '9']);
  assert.deepEqual(multi.linkedIssues.sort(), ['11', '2', '3', '9']);
});

test('main onto main is rejected', () => {
  const result = evaluate(payload({ headRef: 'main' }));
  assert.ok(codes(result.failures).includes('main-onto-main'));
});

test('credential files in the diff fail the gate', () => {
  for (const filename of ['.env', 'config/.env.production', 'deploy/id_ed25519', 'server.pem', '.vibe-kanban/state.json', 'app.worktree/notes.md']) {
    const result = evaluate(payload({ files: [{ filename }] }));
    assert.ok(codes(result.failures).includes('secret-file-committed'), `${filename} should fail`);
  }
});

// Built at runtime so this file carries no credential-shaped literal: the repo's
// own secret scan would otherwise (correctly) refuse it.
const fakeGitHubToken = () => `ghp_${'K'.repeat(36)}`;
const fakeAwsAccessKey = () => `AKIA${'Q'.repeat(16)}`;

test('token-shaped strings in added lines fail; context lines do not', () => {
  const leaked = evaluate(payload({ files: [{ filename: 'src/a.js', patch: `+const key = "${fakeGitHubToken()}";` }] }));
  assert.ok(codes(leaked.failures).includes('secret-value-committed'));

  const aws = evaluate(payload({ files: [{ filename: 'tf/main.tf', patch: `+  access_key = "${fakeAwsAccessKey()}"` }] }));
  assert.ok(codes(aws.failures).includes('secret-value-committed'));

  const context = evaluate(payload({ files: [{ filename: 'src/a.js', patch: ` context: ${fakeGitHubToken()}\n+const safe = 1;` }] }));
  assert.equal(context.ok, true, 'unchanged context lines are not this PR doing');

  const split = evaluate(payload({ files: [{ filename: 'src/a.js', patch: `+const key = "ghp_" + "${'K'.repeat(36)}";` }] }));
  assert.equal(split.ok, true, 'a literal split by concatenation is out of scope for a regex gate, by design');
});

test('docs quoting the detection patterns are not flagged as secrets', () => {
  const result = evaluate(payload({ files: [{ filename: 'docs/PIPELINE.md', patch: '+| GitHub token | `\\bgh[pousr]_[A-Za-z0-9]{20,}\\b` |' }] }));
  assert.equal(result.ok, true);
});

test('branch naming: vk/ and arena/ pass, anything else warns without failing', () => {
  assert.deepEqual(codes(evaluate(payload()).warnings).includes('branch-naming'), false);
  const session = evaluate(payload({ headRef: 'arena/01a07d1c-vibe-kanban-ops' }));
  assert.deepEqual(codes(session.warnings).includes('branch-naming'), false);
  const loose = evaluate(payload({ headRef: 'feature/quick-thing' }));
  assert.ok(codes(loose.warnings).includes('branch-naming'));
  assert.equal(loose.ok, true, 'branch naming is advisory: it must not lock a repo out of its own gate');
});

test('a vk/ branch that disagrees with the linked issue warns', () => {
  const result = evaluate(payload({ headRef: 'vk/9-something-else' }));
  assert.ok(codes(result.warnings).includes('branch-issue-mismatch'));
});

test('the review lane being silent is visible as an advisory', () => {
  const noReviews = evaluate(payload({ reviews: [] }));
  assert.ok(codes(noReviews.warnings).includes('review-lane-silent'));
  const changes = evaluate(payload({ reviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'codex' } }] }));
  assert.ok(changes.warnings.some((w) => /CHANGES_REQUESTED/.test(w.message)));
  const approved = evaluate(payload({ reviews: [{ state: 'APPROVED', author: { login: 'codex' } }] }));
  assert.deepEqual(codes(approved.warnings).includes('review-lane-silent'), false);
});

test('drafts skip merge-time advisories', () => {
  const draft = evaluate(payload({ isDraft: true, reviews: [], labels: ['agent:opencode'] }));
  assert.deepEqual(codes(draft.warnings), []);
});

test('contradictory review labels warn', () => {
  const result = evaluate(payload({ labels: ['agent:opencode', 'needs-review', 'ready-to-merge'] }));
  assert.ok(codes(result.warnings).includes('contradictory-review-labels'));
});

test('missing needs-review on a PR to main warns', () => {
  const result = evaluate(payload({ labels: ['agent:opencode'] }));
  assert.ok(codes(result.warnings).includes('no-review-label'));
});

test('a draft PR with no file list does not claim a scan it skipped', () => {
  const result = evaluate(payload({ files: [], isDraft: false, reviews: [{ state: 'APPROVED' }] }));
  assert.ok(codes(result.warnings).includes('files-not-scanned'));
});

test('[skip-gate] is honoured by nothing', () => {
  const result = evaluate(payload({ title: '[skip-gate] trust me' }));
  assert.ok(codes(result.warnings).includes('skip-gate-title'));
  assert.equal(result.ok, true);
});

test('renderComment keeps the update-in-place marker first and lists findings', () => {
  const passed = renderComment(evaluate(payload()));
  assert.ok(passed.startsWith(COMMENT_MARKER));
  assert.match(passed, /agent-pr-gate passed/);
  assert.match(passed, /Linked issue\(s\): #3/);

  const failed = renderComment(evaluate(payload({ labels: [], body: '' })));
  assert.match(failed, /agent-pr-gate failed/);
  assert.match(failed, /Fix before review/);
});

test('missing payload pieces degrade instead of throwing', () => {
  assert.equal(typeof evaluate().ok, 'boolean');
  assert.equal(evaluate({ body: null, labels: null, files: null }).ok, false);
});

test('CLI exits 1 on failure and writes comment + json outputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-cli-'));
  const payloadPath = join(dir, 'payload.json');
  const commentPath = join(dir, 'comment.md');
  const jsonPath = join(dir, 'result.json');
  writeFileSync(payloadPath, JSON.stringify(payload({ labels: [] })));
  const result = spawnSync(
    process.execPath,
    ['scripts/pr-gate.mjs', '--payload', payloadPath, '--comment', commentPath, '--json', jsonPath],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /agent-pr-gate: FAILED/);
  assert.match(readFileSync(commentPath, 'utf8'), /no-executor-label|executor label/);
  const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
  assert.equal(json.ok, false);
  assert.equal(json.schemaVersion, 1);
});

test('CLI reads stdin, prints markdown, and exits 0 when clean', () => {
  const result = spawnSync(process.execPath, ['scripts/pr-gate.mjs', '--payload', '-', '--markdown'], {
    encoding: 'utf8',
    input: JSON.stringify(payload()),
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /agent-pr-gate passed/);
});

test('CLI usage errors exit 2', () => {
  const result = spawnSync(process.execPath, ['scripts/pr-gate.mjs', '--payload', join(tmpdir(), 'definitely-missing.json')], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /cannot read payload/);
  assert.equal(main(['--help']), 0);
});
