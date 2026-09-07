import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadLabels, parseLabelTable, renderLabelTable } from '../scripts/check-docs.mjs';
import { planLabelActions, normalizeColor } from '../scripts/sync-labels.mjs';
import { EXECUTOR_LABELS } from '../scripts/pr-gate.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const labels = loadLabels(REPO);

test('labels.json holds the nine pipeline labels exactly once', () => {
  const names = labels.map((l) => l.name);
  assert.equal(names.length, 9);
  assert.equal(new Set(names).size, 9, 'labels must be unique');
  assert.deepEqual(
    names.slice().sort(),
    [
      'agent:claude',
      'agent:codex',
      'agent:opencode',
      'blocked',
      'needs-review',
      'phase:implement',
      'phase:plan',
      'phase:review',
      'ready-to-merge',
    ],
  );
});

test('every label name belongs to a documented namespace', () => {
  for (const label of labels) {
    assert.match(
      label.name,
      /^(agent:(claude|codex|opencode)|phase:(plan|implement|review)|needs-review|ready-to-merge|blocked)$/,
      `${label.name} is not a pipeline label — add it to docs/PIPELINE.md too`,
    );
    assert.match(label.color, /^[0-9a-f]{6}$/, `${label.name} color must be bare 6-digit hex for the GitHub API`);
    assert.ok(label.description.trim().length > 3, `${label.name} needs a real description`);
  }
});

test('no two pipeline labels share a color', () => {
  // The first wave shipped agent:codex and phase:review as the same f59e0b, so a
  // colored board could not distinguish owner from phase.
  const seen = new Map();
  for (const label of labels) {
    const color = normalizeColor(label.color);
    assert.ok(!seen.has(color), `${label.name} and ${seen.get(color)} are both ${color}`);
    seen.set(color, label.name);
  }
});

test('the gate only accepts executors that exist as labels', () => {
  for (const executor of EXECUTOR_LABELS) {
    assert.ok(
      labels.some((l) => l.name === executor),
      `${executor} must exist in labels.json`,
    );
  }
});

test('the issue template only defaults labels that exist', () => {
  const template = readFileSync(join(REPO, '.github/ISSUE_TEMPLATE/agent-task.yml'), 'utf8');
  const defaults = /\nlabels:\s*\[([^\]]*)\]/.exec(template);
  assert.ok(defaults, 'agent-task.yml should default a label set');
  for (const raw of defaults[1].split(',')) {
    const name = raw.trim().replace(/^["']|["']$/g, '');
    if (!name) continue;
    assert.ok(labels.some((l) => l.name === name), `template defaults to unknown label ${name}`);
  }
});

test('docs/PIPELINE.md is a faithful rendering of labels.json', () => {
  const docs = readFileSync(join(REPO, 'docs/PIPELINE.md'), 'utf8');
  const table = parseLabelTable(docs);
  assert.equal(table.length, labels.length, 'docs table row count differs from labels.json');
  assert.equal(table.length, renderLabelTable(labels).split('\n').length - 2);
  for (const label of labels) {
    const row = table.find((r) => r.name === label.name);
    assert.ok(row, `${label.name} missing from docs/PIPELINE.md`);
    assert.equal(row.color, normalizeColor(label.color), `${label.name} color drifted in docs`);
    assert.equal(row.description.trim(), label.description.trim(), `${label.name} meaning drifted in docs`);
  }
});

test('sync plan: creates what is missing, patches what drifted, leaves the rest', () => {
  const desired = [
    { name: 'agent:claude', color: '8b5cf6', description: 'Claude Code owns this card' },
    { name: 'agent:codex', color: 'f59e0b', description: 'Codex owns this card' },
    { name: 'needs-review', color: 'ef4444', description: 'Human or Codex must look' },
  ];
  const actual = [
    { name: 'agent:claude', color: '8b5cf6', description: 'Claude Code owns this card' },
    { name: 'agent:codex', color: 'F59E0B', description: 'Codex owns it' },
    { name: 'phase:review', color: 'f59e0b', description: 'Independent review only' },
    { name: 'bug', color: 'd73a4a', description: 'Something isn\'t working' },
  ];
  const plan = planLabelActions(desired, actual);
  assert.deepEqual(plan.create.map((c) => c.name), ['needs-review']);
  assert.deepEqual(plan.update, [{ name: 'agent:codex', description: 'Codex owns this card' }], 'case-insensitive hex must not churn');
  assert.deepEqual(plan.inSync.map((s) => s.name), ['agent:claude']);
  assert.deepEqual(plan.extra, ['phase:review'], 'pipeline labels outside labels.json are surfaced; repo globals are not');
  assert.ok(plan.summary.some((s) => s.startsWith('? phase:review')));
});

test('sync plan: a color-only change is a patch, not a delete/recreate', () => {
  const plan = planLabelActions(
    [{ name: 'phase:plan', color: 'd0bfff', description: 'Spec and architecture' }],
    [{ name: 'phase:plan', color: 'a78bfa', description: 'Spec and architecture' }],
  );
  assert.deepEqual(plan.update, [{ name: 'phase:plan', color: 'd0bfff' }]);
  assert.equal(plan.create.length, 0);
});

test('sync plan: an empty repo means a full create', () => {
  const plan = planLabelActions(labels, []);
  assert.equal(plan.create.length, labels.length);
  assert.equal(plan.update.length, 0);
});
