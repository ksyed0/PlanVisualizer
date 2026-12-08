'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');

const HEADER =
  '# AI Cost Log\n\n' +
  'Append-only ledger of AI session costs. Never edit or delete rows.\n' +
  'Updated automatically by the Claude Code stop hook (`tools/capture-cost.js`).\n\n' +
  'Rows marked `[est]` are manually estimated for sessions that predate the capture-cost hook.\n' +
  'Pricing basis: config-driven per model via `tools/lib/pricing.js` — shipped default rates, overridable under `costs.modelRates` in `plan-visualizer.config.json`.\n' +
  'Input Tokens column = direct input + cache-write tokens; cost computed with distinct rates internally.\n\n' +
  '---\n\n' +
  '## Keeping Costs Accurate\n\n' +
  "**If the AI Cost column in the dashboard is blank or zero for a story**, it means no cost log row has a `Branch` value matching that story's `Branch:` field exactly. Two common causes:\n\n" +
  '1. **Sessions predating the capture-cost hook** — add estimated rows manually using the `-est` suffix convention (e.g. `sess_NNNN-est`).\n' +
  '2. **Branch name mismatch** — the branch in the cost log row must exactly match the `Branch:` field in RELEASE_PLAN.md (case-sensitive).\n\n' +
  '**To estimate and backfill costs**, ask your AI assistant:\n\n' +
  '> "Look at `docs/AI_COST_LOG.md` and `docs/RELEASE_PLAN.md`. For any story whose branch has no matching cost log row, estimate the token usage based on the work described and the t-shirt size, then append new `[est]` rows. Use the per-model rates from `tools/lib/pricing.js` (or `costs.modelRates` overrides)."\n\n' +
  '**Human cost** is computed automatically from t-shirt size × hourly rate in `plan-visualizer.config.json`. To update the hourly rate, change `costs.hourlyRate` in the config.\n\n' +
  '---\n\n' +
  '| Date | Session ID | Branch | Input Tokens | Output Tokens | Cache Read Tokens | Cost USD | Model | Provider | Harness | Cost Source |\n' +
  '|---|---|---|---|---|---|---|---|---|---|---|\n';

const cell = (v) =>
  String(v ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '/')
    .trim();

/**
 * A Session ID cell the parser (`\S+`) can read back: whitespace, control
 * characters (incl. U+2028/2029) and pipes collapse to `_`; never empty.
 */
function safeSessionId(id) {
  const s = String(id ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029|]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || 'unknown-session';
}

/** A Date cell must be a real YYYY-MM-DD; anything else becomes today (UTC). */
function safeDate(d) {
  const s = String(d ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const t = new Date(`${s}T00:00:00Z`);
    if (!Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s) return s;
  }
  return new Date().toISOString().slice(0, 10);
}

const nonEmpty = (v) => cell(v) || 'unknown';
const count = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

/** Format one AggregatedRow as an 11-column ledger row that always parses back. */
function formatRow(row) {
  const t = row.tokens;
  const input = count(t.input) + count(t.cacheWrite5m) + count(t.cacheWrite1h);
  const cost = Number.isFinite(row.costUsd) ? row.costUsd : 0;
  return (
    `| ${safeDate(row.date)} | ${safeSessionId(row.sessionId)} | ${nonEmpty(row.branch)} | ${input} | ${count(t.output)} | ${count(t.cacheRead)} | ` +
    `${cost.toFixed(4)} | ${nonEmpty(row.model)} | ${nonEmpty(row.provider)} | ${nonEmpty(row.harness)} | ${nonEmpty(row.source)} |`
  );
}

/**
 * Append rows to the ledger via O_APPEND. Writes HEADER only into an empty file.
 * Runs prettier afterwards (non-fatal); pass { format: false } to skip it.
 */
function appendRows(logPath, rows, { format = true } = {}) {
  if (!rows || rows.length === 0) return;
  const fd = fs.openSync(logPath, 'a');
  try {
    let text = rows.map(formatRow).join('\n') + '\n';
    const size = fs.fstatSync(fd).size;
    if (size === 0 || fs.readFileSync(logPath, 'utf8').trim() === '') text = HEADER + text;
    const buf = Buffer.from(text);
    let off = 0;
    while (off < buf.length) off += fs.writeSync(fd, buf, off);
  } finally {
    fs.closeSync(fd);
  }
  if (!format) return;
  try {
    execFileSync('npx', ['prettier', '--write', logPath], { cwd: ROOT, stdio: 'ignore', timeout: 15000 });
  } catch {
    /* prettier unavailable — CI will catch formatting; non-fatal */
  }
}

module.exports = { HEADER, formatRow, appendRows, safeSessionId };
