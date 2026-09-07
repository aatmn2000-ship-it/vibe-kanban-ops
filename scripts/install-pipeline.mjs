#!/usr/bin/env node
/**
 * install-pipeline: copy this pipeline into a product repo, and keep it in sync.
 *
 * README.md lists five paths to copy by hand. Hand-copied files silently rot: the
 * product repo keeps the old gate, the old template, the old labels. This script
 * copies the manifest, and `--check` answers "is <repo> still on the current
 * pipeline?" — useful before every review pass, since a stale gate is a false
 * sense of safety.
 *
 * Manifest: PIPELINE_MANIFEST in scripts/check-docs.mjs (single source of truth).
 *
 * Usage:
 *   node scripts/install-pipeline.mjs <target-dir>            # copy missing files
 *   node scripts/install-pipeline.mjs <target-dir> --check    # report drift, exit 1
 *   node scripts/install-pipeline.mjs <target-dir> --dry-run  # print the plan
 *   node scripts/install-pipeline.mjs <target-dir> --force    # overwrite edits
 *
 * Existing files are never overwritten without --force: a product repo may have
 * localised AGENTS.md on purpose, and clobbering it is worse than a stale copy.
 * Exit codes: 0 clean/nothing to do, 1 drift in --check or an IO error, 2 bad usage.
 */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';

import { PIPELINE_MANIFEST, REPO_ROOT } from './check-docs.mjs';

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex').slice(0, 12);
}

/**
 * @param {{source?: string, target: string, manifest?: string[], force?: boolean}} opts
 * @returns {{actions: {file: string, kind: 'create'|'identical'|'conflict'|'overwrite'}[], counts: Record<string, number>}}
 */
export function planInstall(opts) {
  const source = opts.source || REPO_ROOT;
  const target = resolve(opts.target);
  const manifest = opts.manifest || PIPELINE_MANIFEST;
  const actions = [];
  for (const file of manifest) {
    const src = join(source, file);
    const dst = join(target, file);
    if (!existsSync(src)) {
      actions.push({ file, kind: 'missing-source' });
      continue;
    }
    if (!existsSync(dst)) {
      actions.push({ file, kind: 'create' });
      continue;
    }
    const same = readFileSync(src).equals(readFileSync(dst));
    if (same) actions.push({ file, kind: 'identical' });
    else actions.push({ file, kind: opts.force ? 'overwrite' : 'conflict' });
  }
  const counts = {};
  for (const action of actions) counts[action.kind] = (counts[action.kind] || 0) + 1;
  return { actions, counts, source, target };
}

/**
 * @param {ReturnType<typeof planInstall>} plan
 * @param {{write?: boolean}} [io]
 */
export function applyInstall(plan, io = {}) {
  const written = [];
  for (const action of plan.actions) {
    if (action.kind !== 'create' && action.kind !== 'overwrite') continue;
    const src = join(plan.source, action.file);
    const dst = join(plan.target, action.file);
    if (io.write === false) {
      written.push(action.file);
      continue;
    }
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    written.push(action.file);
  }
  return written;
}

/** Self-test used by CI and `--selftest`: install into a temp dir and verify it matches. */
export function selfTest() {
  const dir = join(tmpdir(), `vibe-kanban-ops-install-${process.pid}-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  try {
    const plan = planInstall({ target: dir });
    applyInstall(plan);
    const after = planInstall({ target: dir });
    const failed = after.actions.filter((a) => a.kind !== 'identical');
    const conflicts = plan.actions.filter((a) => a.kind === 'missing-source');
    return {
      ok: failed.length === 0 && conflicts.length === 0,
      created: plan.counts.create || 0,
      verified: after.counts.identical || 0,
      problems: [...conflicts, ...failed].map((a) => `${a.kind}: ${a.file}`),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const CHECKLIST = (target) => [
  '',
  '--- after install ---',
  `1. labels:  node scripts/sync-labels.mjs --repo <owner>/<repo> --apply   (copy labels.json first, or run from ${target})`,
  `2. CI:      copy .github/workflows/ci.yml + tests/ if the repo should run the gate's tests too`,
  `3. board:   protect ${target}'s main branch: require PR, require check "agent-pr-gate"`,
  '4. cards:   node scripts/new-card.mjs --executor claude --phase plan --title "..."',
  '5. specs:   create docs/specs/ if it does not exist; naming is NNNN-<slug>.md',
  '',
];

const HELP = `Usage: node scripts/install-pipeline.mjs <target-dir> [--check|--dry-run|--force|--selftest]

  <target-dir>  a checkout of the repo adopting this pipeline
  --check       report drift only (exit 1 when out of sync)
  --dry-run     print the plan without writing
  --force       overwrite files that differ
  --selftest    install into a temp dir and verify every manifest file round-trips
`;

export function main(argv = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      check: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      selftest: { type: 'boolean', default: false },
      source: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (values.selftest) {
    const result = selfTest();
    process.stdout.write(
      `install-pipeline selftest: ${result.ok ? 'ok' : 'FAILED'} (${result.created} created, ${result.verified} verified)\n`,
    );
    for (const problem of result.problems) process.stdout.write(`  ${problem}\n`);
    return result.ok ? 0 : 1;
  }
  const target = positionals[0];
  if (!target) {
    process.stderr.write(HELP);
    return 2;
  }
  if (!existsSync(target) || !existsSync(join(target, '.git'))) {
    process.stderr.write(
      `"${target}" is not a git checkout. Clone the product repo first, then re-run (AGENTS.md keeps product code in the product repo).\n`,
    );
    return 2;
  }
  const plan = planInstall({ source: values.source, target, force: values.force });
  process.stdout.write(`pipeline manifest vs ${relative(process.cwd(), plan.target)}\n`);
  for (const action of plan.actions) {
    const src = join(plan.source, action.file);
    const tag = {
      create: '+ new',
      identical: '  in sync',
      conflict: '! differs (kept)',
      overwrite: '~ overwrite',
      'missing-source': 'x source missing',
    }[action.kind];
    process.stdout.write(`  ${tag.padEnd(16)} ${action.file}${action.kind === 'conflict' ? `  (sha ${sha256(readFileSync(src))} vs ${sha256(readFileSync(join(plan.target, action.file)))})` : ''}\n`);
  }

  const missingSource = plan.actions.filter((a) => a.kind === 'missing-source');
  if (missingSource.length) {
    process.stderr.write(`manifest entries not present in the source repo: ${missingSource.map((a) => a.file).join(', ')}\n`);
    return 1;
  }

  if (values.check) {
    const drift = (plan.counts.create || 0) + (plan.counts.conflict || 0);
    process.stdout.write(
      drift ? `${drift} file(s) need attention\n` : 'all manifest files in sync\n',
    );
    return drift ? 1 : 0;
  }
  if (values['dry-run']) {
    process.stdout.write('\ndry run: nothing written. Drop --dry-run to install.\n');
    return 0;
  }
  const written = applyInstall(plan);
  if (written.length) process.stdout.write(`wrote ${written.length} file(s): ${written.join(', ')}\n`);
  else process.stdout.write('nothing to write\n');
  if (plan.counts.conflict) {
    process.stdout.write(`\n${plan.counts.conflict} file(s) differ and were kept; re-run with --force to overwrite.\n`);
  }
  process.stdout.write(CHECKLIST(plan.target).join('\n') + '\n');
  return 0;
}

const invokedDirectly = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (invokedDirectly) process.exitCode = main();
