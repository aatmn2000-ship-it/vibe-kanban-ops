#!/usr/bin/env node
/**
 * sync-labels: make a repo's real labels match labels.json.
 *
 * docs/PIPELINE.md tells humans to "recreate the labels listed here" by hand when
 * they adopt the pipeline, and the documented colors had already drifted from the
 * ones actually in use (including a collision: `agent:codex` and `phase:review`
 * were both `f59e0b`, so the board could not tell an owner from a phase). This
 * turns that step into one command that can also verify.
 *
 * Usage:
 *   node scripts/sync-labels.mjs --repo <owner>/<name>            # report drift
 *   node scripts/sync-labels.mjs --repo <owner>/<name> --apply    # create + update
 *   node scripts/sync-labels.mjs --emit-table                     # docs table, offline
 *
 * Exit codes: 0 in sync (or nothing to do), 1 drift found in --check, 2 bad usage.
 * Needs `gh` authenticated for the target repo.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { parseArgs } from 'node:util';

import { loadLabels, renderLabelTable, REPO_ROOT } from './check-docs.mjs';

export function normalizeColor(color) {
  return String(color || '').replace(/^#/, '').toLowerCase();
}

/**
 * @param {{name: string, color: string, description?: string}[]} desired
 * @param {{name: string, color: string, description?: string}[]} actual
 * @returns {{create: object[], update: object[], inSync: object[], summary: string[]}}
 */
export function planLabelActions(desired = [], actual = []) {
  const byName = new Map(actual.map((l) => [l.name, l]));
  const create = [];
  const update = [];
  const inSync = [];
  const summary = [];
  for (const label of desired) {
    const existing = byName.get(label.name);
    if (!existing) {
      create.push({ name: label.name, color: normalizeColor(label.color), description: label.description || '' });
      summary.push(`+ ${label.name} (missing)`);
      continue;
    }
    const changes = {};
    if (normalizeColor(existing.color) !== normalizeColor(label.color)) {
      changes.color = normalizeColor(label.color);
    }
    if ((existing.description || '') !== (label.description || '')) {
      changes.description = label.description || '';
    }
    if (Object.keys(changes).length) {
      update.push({ name: label.name, ...changes });
      summary.push(
        `~ ${label.name} ${Object.entries(changes).map(([k, v]) => `${k}: ${existing[k] || '(none)'} -> ${v}`).join(', ')}`,
      );
    } else {
      inSync.push({ name: label.name });
      summary.push(`= ${label.name}`);
    }
  }
  const wanted = new Set(desired.map((l) => l.name));
  const extra = [...byName.keys()].filter(
    (name) => !wanted.has(name) && /^(agent:|phase:|needs-review$|ready-to-merge$|blocked$)/.test(name),
  );
  for (const name of extra) summary.push(`? ${name} (in repo, not in labels.json)`);
  return { create, update, inSync, extra, summary };
}

export function runGh(args, { input } = {}) {
  const result = spawnSync('gh', args, { encoding: 'utf8', input });
  if (result.error) {
    throw new Error(`gh is not available: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`gh ${args[0]} failed: ${(result.stderr || result.stdout).trim()}`);
  }
  return result.stdout;
}

export function fetchLabels(repo) {
  const out = runGh(['api', `repos/${repo}/labels`, '--paginate', '--jq', '.[] | {name, color, description}']);
  return out
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function applyLabels(repo, plan) {
  const done = [];
  for (const label of plan.create) {
    runGh([
      'api',
      '--method',
      'POST',
      `repos/${repo}/labels`,
      '--field',
      `name=${label.name}`,
      '--field',
      `color=${label.color}`,
      '--field',
      `description=${label.description}`,
    ]);
    done.push(`created ${label.name}`);
  }
  for (const label of plan.update) {
    const args = ['api', '--method', 'PATCH', `repos/${repo}/labels/${encodeURIComponent(label.name)}`];
    if (label.color !== undefined) args.push('--field', `color=${label.color}`);
    if (label.description !== undefined) args.push('--field', `description=${label.description}`);
    runGh(args);
    done.push(`updated ${label.name}`);
  }
  return done;
}

const HELP = `Usage: node scripts/sync-labels.mjs --repo <owner>/<name> [--apply]
       node scripts/sync-labels.mjs --emit-table

  --repo       target repository (default: $GIT_REPO or the repo remote)
  --apply      create missing labels and fix colors/descriptions
  --check      report only (default)
  --emit-table print the markdown label table from labels.json and exit
  --labels     alternate labels.json path
`;

export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      repo: { type: 'string' },
      apply: { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
      'emit-table': { type: 'boolean', default: false },
      labels: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const labels = values.labels
    ? JSON.parse(readFileSync(resolve(values.labels), 'utf8')).labels
    : loadLabels(REPO_ROOT);

  if (values['emit-table']) {
    process.stdout.write(renderLabelTable(labels) + '\n');
    return 0;
  }
  if (!values.repo) {
    process.stderr.write('missing --repo <owner>/<name>\n\n' + HELP);
    return 2;
  }
  const plan = planLabelActions(labels, fetchLabels(values.repo));
  process.stdout.write(`labels for ${values.repo}:\n`);
  for (const line of plan.summary) process.stdout.write(`  ${line}\n`);
  const drift = plan.create.length + plan.update.length;
  if (!drift) {
    process.stdout.write(`in sync (${plan.inSync.length}/${labels.length})\n`);
    return 0;
  }
  if (!values.apply) {
    process.stdout.write(
      `\n${drift} label(s) out of sync. Apply with: node scripts/sync-labels.mjs --repo ${values.repo} --apply\n`,
    );
    return 1;
  }
  for (const line of applyLabels(values.repo, plan)) process.stdout.write(`  applied: ${line}\n`);
  return 0;
}

const invokedDirectly = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (invokedDirectly) process.exitCode = main();
