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

/** Format one AggregatedRow as an 11-column ledger row. */
function formatRow(row) {
  const t = row.tokens;
  const input = t.input + t.cacheWrite5m + t.cacheWrite1h;
  return (
    `| ${row.date} | ${row.sessionId} | ${row.branch} | ${input} | ${t.output} | ${t.cacheRead} | ` +
    `${row.costUsd.toFixed(4)} | ${row.model} | ${row.provider} | ${row.harness} | ${row.source} |`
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
    if (fs.fstatSync(fd).size === 0) text = HEADER + text;
    fs.writeSync(fd, text);
  } finally {
    fs.closeSync(fd);
  }
  if (!format) return;
  try {
    execFileSync('npx', ['prettier', '--write', logPath], { cwd: ROOT, stdio: 'ignore' });
  } catch {
    /* prettier unavailable — CI will catch formatting; non-fatal */
  }
}

module.exports = { HEADER, formatRow, appendRows };
