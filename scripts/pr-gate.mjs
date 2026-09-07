#!/usr/bin/env node
/**
 * agent-pr-gate: the rules `AGENTS.md` states, as code.
 *
 * Pure module: it takes a PR payload and returns failures, warnings, and the
 * body of the PR comment. It never touches the network, so it is unit-testable
 * (`node --test tests/pr-gate.test.mjs`) and reusable — the workflow in
 * `.github/workflows/agent-pr-gate.yml` only fetches data and posts results.
 *
 * Payload:
 * {
 *   labels: string[],
 *   title: string,
 *   body: string,
 *   headRef: string,
 *   baseRef: string,
 *   isDraft?: boolean,
 *   author?: { login: string },
 *   files?: Array<{ filename: string, patch?: string }>,
 *   reviews?: Array<{ state: string, author?: { login: string } }>
 * }
 *
 * Exit codes: 0 gate passed (warnings allowed), 1 gate failed, 2 bad usage.
 */

import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';

export const COMMENT_MARKER = '<!-- agent-pr-gate -->';

/** Exactly one of these must appear on a PR, per AGENTS.md "Done means". */
export const EXECUTOR_LABELS = ['agent:opencode', 'agent:codex', 'agent:claude'];

/** Headings supplied by .github/pull_request_template.md. */
export const REQUIRED_HEADINGS = ['## Summary', '## Issue', '## Agent', '## Test evidence'];

/** Labels that move a PR through the review lane. */
export const REVIEW_REQUESTED_LABEL = 'needs-review';
export const GATE_PASSED_LABEL = 'ready-to-merge';

/** `vk/12-auth-refresh` (AGENTS.md) or a platform-pinned session branch. */
export const BRANCH_PATTERNS = [
  { re: /^vk\/(\d+)-[a-z0-9][a-z0-9-]*$/, kind: 'card', issueGroup: 1 },
  { re: /^arena\/[a-z0-9][a-z0-9._-]*$/, kind: 'session' },
];

const CLOSE_KEYWORDS = String.raw`fix(?:e[sd])?|close[sd]?|resolve[sd]?`;
const URL_REF = String.raw`https?:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/(\d{1,6})`;
// Group 1: `#123`. Group 2: cross-repo `owner/repo#123`. Group 3: full URL.
const ISSUE_REF = String.raw`(?:#(\d{1,6})|[\w.-]+\/[\w.-]+#(\d{1,6})|(?:${URL_REF}))`;
const ALL_ISSUE_RE = new RegExp(
  String.raw`\b(?:${CLOSE_KEYWORDS}|refs?(?:\s+(?:issue|pr|pull request))?)\s*:?\s*${ISSUE_REF}`,
  'gi',
);
const CLOSE_ISSUE_RE = new RegExp(String.raw`\b(?:${CLOSE_KEYWORDS})\s*:?\s*${ISSUE_REF}`, 'gi');
/** A bare issue URL is a cross-reference on GitHub: it links, it never closes. */
const BARE_URL_RE = new RegExp(String.raw`${URL_REF}`, 'gi');

/** Files that must never be committed (AGENTS.md hard rule 7). */
export const SECRET_FILE_PATTERNS = [
  { re: /(^|\/)\.env(\.[^/]+)?$/i, why: 'env file' },
  { re: /(^|\/)\.env$/i, why: 'env file' },
  { re: /\.(pem|p12|pfx|key)$/i, why: 'private key material' },
  { re: /(^|\/)(id_[a-z0-9]+|\.npmrc|\.pypirc|\.netrc|credentials(\.json)?|service-account(-.*)?\.json|google-services\.json)$/i, why: 'credential file' },
  { re: /(^|\/)\.aws\/credentials$/i, why: 'cloud credentials' },
  { re: /(^|\/)\.vibe(-kanban)?(\/|$)/i, why: 'local Vibe Kanban state' },
  { re: /\.worktree(\/|$)/i, why: 'worktree scratch state' },
  { re: /(^|\/)secrets?[^/]*\.(json|ya?ml|toml|env)$/i, why: 'secrets file' },
];

/** High-signal token shapes. Deliberately narrow: false positives invite bypasses. */
export const SECRET_VALUE_PATTERNS = [
  { re: /\bAKIA[0-9A-Z]{16}\b/, why: 'AWS access key id' },
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, why: 'GitHub token' },
  { re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/, why: 'GitHub fine-grained token' },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, why: 'Slack token' },
  { re: /\bsk-[A-Za-z0-9]{20,}\b/, why: 'vendor API key' },
  { re: /\bAIza[0-9A-Za-z_-]{30,}\b/, why: 'Google API key' },
  { re: /-----BEGIN (?:[A-Z ]+)?PRIVATE KEY-----/, why: 'private key block' },
  { re: /\bAuthorization:\s*Bearer\s+[A-Za-z0-9._~+\/-]{16,}=?/i, why: 'bearer token' },
  { re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/, why: 'Anthropic API key' },
];

/**
 * @param {typeof SECRET_VALUE_PATTERNS[number]['re']} re
 * @returns {string} source without anchors/flags, for docs and grep
 */
export function patternSource(re) {
  return re.source;
}

function collectIssueNumbers(body, re) {
  const numbers = [];
  if (typeof body !== 'string') return numbers;
  re.lastIndex = 0;
  let match;
  while ((match = re.exec(body)) !== null) {
    const num = match[1] ?? match[2] ?? match[3];
    if (num) numbers.push(num);
  }
  return numbers;
}

function labelNames(labels) {
  return (labels || []).map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean);
}

function scanAddedLines(files) {
  const lines = [];
  for (const file of files || []) {
    if (typeof file?.patch !== 'string') continue;
    for (const line of file.patch.split('\n')) {
      if (line.startsWith('+') && !line.startsWith('+++')) lines.push({ file: file.filename, line: line.slice(1) });
    }
  }
  return lines;
}

/**
 * @param {object} payload
 * @returns {{ok: boolean, failures: {code: string, message: string}[], warnings: {code: string, message: string}[], linkedIssues: string[], closingIssues: string[]}}
 */
export function evaluate(payload = {}) {
  const failures = [];
  const warnings = [];
  const labels = labelNames(payload.labels);
  const body = payload.body || '';
  const title = payload.title || '';

  const executors = labels.filter((n) => n.startsWith('agent:'));
  const unknownExecutors = executors.filter((n) => !EXECUTOR_LABELS.includes(n));
  if (executors.length === 0) {
    failures.push({
      code: 'no-executor-label',
      message: 'Add exactly one executor label: agent:opencode, agent:codex, or agent:claude (AGENTS.md "One issue, one primary executor").',
    });
  } else if (executors.length > 1) {
    failures.push({
      code: 'multiple-executor-labels',
      message: `Use a single executor label, found: ${executors.join(', ')}. Multiple agent:* labels make the lane ambiguous.`,
    });
  }
  if (unknownExecutors.length) {
    failures.push({
      code: 'unknown-executor-label',
      message: `Unknown executor label(s): ${unknownExecutors.join(', ')}. Valid: ${EXECUTOR_LABELS.join(', ')}. Add them to labels.json if you are introducing a new lane.`,
    });
  }

  const missingHeadings = REQUIRED_HEADINGS.filter((h) => !body.includes(h));
  if (missingHeadings.length) {
    failures.push({
      code: 'missing-headings',
      message: `PR body is missing: ${missingHeadings.join(', ')}. Use .github/pull_request_template.md.`,
    });
  }

  const linkedIssues = [
    ...new Set([...collectIssueNumbers(body, ALL_ISSUE_RE), ...collectIssueNumbers(body, BARE_URL_RE)]),
  ];
  const closingIssues = [...new Set(collectIssueNumbers(body, CLOSE_ISSUE_RE))];
  if (linkedIssues.length === 0) {
    failures.push({
      code: 'no-linked-issue',
      message: 'PR body must link the card it implements (`Fixes #N`, `Refs #N`, or a full issue URL) — AGENTS.md "Done means". A PR with no linked issue is a drive-by change by definition.',
    });
  }

  if (
    payload.headRef &&
    payload.baseRef &&
    payload.headRef === payload.baseRef &&
    payload.baseRef === 'main'
  ) {
    failures.push({ code: 'main-onto-main', message: 'Do not open a PR from main onto main.' });
  }

  const files = payload.files || [];
  if (files.length) {
    const blockedFiles = [];
    for (const file of files) {
      const hit = SECRET_FILE_PATTERNS.find(({ re }) => re.test(file.filename || ''));
      if (hit) blockedFiles.push(`${file.filename} (${hit.why})`);
    }
    if (blockedFiles.length) {
      failures.push({
        code: 'secret-file-committed',
        message: `Files that must never be committed: ${blockedFiles.join(', ')}. See AGENTS.md hard rule 7 and .gitignore.`,
      });
    }

    const added = scanAddedLines(files);
    const leaked = [];
    for (const { file, line } of added) {
      const hit = SECRET_VALUE_PATTERNS.find(({ re }) => re.test(line));
      if (hit) leaked.push(`${file}: ${hit.why}`);
    }
    if (leaked.length) {
      failures.push({
        code: 'secret-value-committed',
        message: `Possible secrets in added lines: ${[...new Set(leaked)].join('; ')}. Rotate anything real and remove it from the diff before review.`,
      });
    }
  } else if (!payload.isDraft) {
    warnings.push({
      code: 'files-not-scanned',
      message: 'No changed-file list in the payload, so path and secret scanning was skipped. The workflow normally supplies it.',
    });
  }

  // --- Advisory lane hygiene. Never fails the gate: structural conventions must
  // not lock a repo out of its own escape hatch. ---
  const head = payload.headRef || '';
  const matched = BRANCH_PATTERNS.map(({ re, kind, issueGroup }) => {
    const m = re.exec(head);
    return m ? { kind, issue: m[issueGroup] } : null;
  }).filter(Boolean);
  if (!matched.length) {
    warnings.push({
      code: 'branch-naming',
      message: `Branch \`${head || '(unknown)'}\` is neither \`vk/<issue>-<slug>\` nor \`arena/<session>\`. Vibe Kanban cards use vk/; platform-pinned agents use their session branch and say so in the PR body.`,
    });
  } else if (matched.some((m) => m.kind === 'card' && m.issue && !linkedIssues.includes(m.issue))) {
    const nums = matched.filter((m) => m.issue).map((m) => m.issue);
    warnings.push({
      code: 'branch-issue-mismatch',
      message: `Branch references issue ${nums.map((n) => `#${n}`).join(', ')} but the body links ${linkedIssues.map((n) => `#${n}`).join(', ') || 'nothing'}. Keep the card, branch, and PR pointed at the same issue.`,
    });
  }

  if (payload.baseRef === 'main' && !payload.isDraft) {
    const reviews = (payload.reviews || []).filter((r) => r && r.state);
    const approved = reviews.filter((r) => r.state === 'APPROVED');
    if (approved.length === 0) {
      warnings.push({
        code: 'review-lane-silent',
        message: reviews.length
          ? `No APPROVED review yet (${reviews.map((r) => r.state).join(', ')}). Do not merge before the review lane has spoken — see issue #4 and docs/PIPELINE.md step 6.`
          : 'No review on this PR yet. A merge before the review lane posts blocker / should-fix / nit findings repeats the PR #6 failure.',
      });
    }
    if (!labels.includes(REVIEW_REQUESTED_LABEL) && !labels.includes(GATE_PASSED_LABEL)) {
      warnings.push({
        code: 'no-review-label',
        message: `Label the PR \`${REVIEW_REQUESTED_LABEL}\` (or \`${GATE_PASSED_LABEL}\` once accepted) so the board and humans see what is owed.`,
      });
    }
    if (labels.includes(REVIEW_REQUESTED_LABEL) && labels.includes(GATE_PASSED_LABEL)) {
      warnings.push({
        code: 'contradictory-review-labels',
        message: `\`${REVIEW_REQUESTED_LABEL}\` and \`${GATE_PASSED_LABEL}\` are both set. Replace the first with the second when review is accepted.`,
      });
    }
  }

  if (title.includes('[skip-gate]')) {
    warnings.push({
      code: 'skip-gate-title',
      message: '`[skip-gate]` in the title is not honoured. Nothing bypasses this gate except a human changing the required-check settings.',
    });
  }

  return {
    ok: failures.length === 0,
    failures,
    warnings,
    linkedIssues,
    closingIssues,
    executor: executors[0] || null,
  };
}

/**
 * @param {ReturnType<typeof evaluate>} result
 * @param {{runUrl?: string}} [meta]
 */
export function renderComment(result, meta = {}) {
  const status = result.ok ? '**agent-pr-gate passed**' : '**agent-pr-gate failed**';
  const lines = [COMMENT_MARKER, status, ''];
  if (result.failures.length) {
    lines.push('### Fix before review', ...result.failures.map((f) => `- ${f.message}`), '');
  }
  if (result.warnings.length) {
    lines.push('### Advisory', ...result.warnings.map((w) => `- ${w.message}`), '');
  }
  if (result.ok) {
    const linked = result.linkedIssues.length ? result.linkedIssues.map((n) => `#${n}`).join(', ') : 'none';
    const closing = result.closingIssues.length ? result.closingIssues.map((n) => `#${n}`).join(', ') : 'none';
    lines.push(
      `- Executor: ${result.executor || '(none)'}`,
      `- Linked issue(s): ${linked}`,
      `- Closed on merge: ${closing}`,
      '',
      'Advisory items do not fail this check; a human weighs them at merge time.',
      '',
    );
  }
  lines.push('_Rules live in `scripts/pr-gate.mjs`; behaviour is covered by `tests/pr-gate.test.mjs`._');
  if (meta.runUrl) lines.push(`\n[Run log](${meta.runUrl})`);
  return lines.join('\n') + '\n';
}

function parseCli(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      payload: { type: 'string', short: 'p' },
      comment: { type: 'string', short: 'c' },
      json: { type: 'string', short: 'j' },
      markdown: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  return { values, positionals };
}

const HELP = `Usage: node scripts/pr-gate.mjs --payload <file|-> [--comment <file>] [--json <file>] [--markdown]

Reads a PR payload as JSON, evaluates the agent PR gate, and exits 1 on failure.
  --payload   JSON file, or "-" for stdin. See the header of this file for the shape.
  --comment   write the PR comment body here (use the marker to update in place)
  --json      write the machine-readable result here
  --markdown  print the comment body to stdout instead of the summary
`;

export function main(argv = process.argv.slice(2)) {
  const { values } = parseCli(argv);
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (!values.payload) {
    process.stderr.write(HELP);
    return 2;
  }
  let raw;
  try {
    raw = values.payload === '-' ? readFileSync(0, 'utf8') : readFileSync(values.payload, 'utf8');
  } catch (err) {
    process.stderr.write(`cannot read payload: ${err.message}\n`);
    return 2;
  }
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    process.stderr.write(`payload is not valid JSON: ${err.message}\n`);
    return 2;
  }
  const result = evaluate(payload);
  const comment = renderComment(result, { runUrl: process.env.GITHUB_RUN_URL || '' });

  if (values.comment) writeFileSync(values.comment, comment);
  if (values.json) {
    writeFileSync(values.json, JSON.stringify({ ...result, schemaVersion: 1 }, null, 2) + '\n');
  }
  if (values.markdown) {
    process.stdout.write(comment);
  } else {
    const tag = (list) => list.map((f) => `  - [${f.code}] ${f.message}`).join('\n');
    process.stdout.write(
      `agent-pr-gate: ${result.ok ? 'passed' : 'FAILED'}\n` +
        (result.failures.length ? `failures\n${tag(result.failures)}\n` : '') +
        (result.warnings.length ? `advisory\n${tag(result.warnings)}\n` : ''),
    );
  }
  return result.ok ? 0 : 1;
}

const invokedDirectly = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (invokedDirectly) process.exitCode = main();
