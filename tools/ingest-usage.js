#!/usr/bin/env node
'use strict';

/**
 * cost:ingest — pull usage from the enabled harness adapters into the cost
 * ledger (ENH-0007 / US-0280).
 *
 * Idempotent: a (session, model) row is appended only when its total tokens
 * strictly exceed the ledger's current winner for that key (the same metric
 * `deduplicateSessions` uses), or when no winner exists, or when the winner is
 * unmeasured and the new row is measured. An unmeasured row is appended only
 * when no winner exists (an unreadable session is reported, never free).
 * Adapter failures are caught per adapter and reported as warnings.
 */

const fs = require('fs');
const path = require('path');
const { resolveAdapters } = require('./lib/usage-adapters');
const { priceRecords } = require('./lib/pricing');
const { appendRows, safeSessionId } = require('./lib/ledger-writer');
const { parseCostLog, deduplicateSessions } = require('./lib/parse-cost-log');
const { collectReported, updateSidecar, DEFAULT_REPORTED_PATH } = require('./lib/reported-cost');

const ROOT = path.join(__dirname, '..');
const DEFAULT_SINCE_DAYS = 30;
const DAY_MS = 86400000;

const keyOf = (sessionId, model) => `${sessionId}\u0000${model}`;

/** UTC YYYY-MM-DD, `days` before `now` (invalid/negative days fall back to the default). */
function sinceDateFor(now, days) {
  const n = Number.isFinite(days) && days >= 0 ? days : DEFAULT_SINCE_DAYS;
  return new Date(new Date(now).getTime() - n * DAY_MS).toISOString().slice(0, 10);
}

function rowTotal(row) {
  const t = row.tokens;
  return t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead + t.output;
}

function winnerTotal(w) {
  return (w.inputTokens || 0) + (w.outputTokens || 0) + (w.cacheReadTokens || 0);
}

function currentWinners(logPath) {
  let md = '';
  try {
    md = fs.readFileSync(logPath, 'utf8');
  } catch {
    /* no ledger yet */
  }
  const map = new Map();
  for (const w of deduplicateSessions(parseCostLog(md))) map.set(keyOf(w.sessionId, w.model), w);
  return map;
}

function shouldAppend(row, winner, sessionKnown) {
  // An unmeasured row is only ever the first word on a session: never beside any existing row.
  if (row.source === 'unmeasured') return !sessionKnown;
  if (!winner) return true;
  if (winner.costSource === 'unmeasured') return true;
  return rowTotal(row) > winnerTotal(winner);
}

/**
 * @returns {Promise<{appended:number, skipped:{otherRepo:number,noBranch:number,notGreater:number}, warnings:string[]}>}
 */
async function ingest({
  root = ROOT,
  config = {},
  logPath,
  adapters,
  now = new Date(),
  format = true,
  reportedPath,
} = {}) {
  const result = { appended: 0, skipped: { otherRepo: 0, noBranch: 0, notGreater: 0 }, warnings: [] };
  let list = adapters;
  if (!list) {
    const resolved = resolveAdapters(config);
    list = resolved.adapters;
    result.warnings.push(...resolved.warnings);
  }
  const sinceDate = sinceDateFor(now, config && config.costs && config.costs.ingestSinceDays);
  const winners = currentWinners(logPath);
  const sessions = new Set([...winners.values()].map((w) => w.sessionId));

  for (const adapter of list) {
    const name = (adapter && adapter.name) || 'unknown';
    if (adapter && adapter.stub) {
      result.warnings.push(`${name}: adapter is a stub and was skipped; use \`npm run cost:record\``);
      continue;
    }
    try {
      const stats = {};
      const records = await adapter.read({ sinceDate, repoRoot: root, cwd: root, stats });
      for (const w of Array.isArray(stats.warnings) ? stats.warnings : []) result.warnings.push(`${name}: ${w}`);
      result.skipped.otherRepo += (stats.skippedOtherRepo || 0) + (stats.skippedNoCwd || 0);
      result.skipped.noBranch += stats.skippedNoBranch || 0;
      if (reportedPath) {
        try {
          updateSidecar(reportedPath, collectReported(records), now);
        } catch (err) {
          result.warnings.push(`${name}: could not update reported-cost sidecar: ${err.message}`);
        }
      }
      // Match the ledger's parse-safe Session ID so re-runs stay idempotent.
      const rows = priceRecords(Array.isArray(records) ? records : [], config, { verified: adapter.verified }).map(
        (r) => ({ ...r, sessionId: safeSessionId(r.sessionId) }),
      );
      const toAppend = [];
      for (const row of rows) {
        if (shouldAppend(row, winners.get(keyOf(row.sessionId, row.model)), sessions.has(row.sessionId))) {
          toAppend.push(row);
        } else result.skipped.notGreater += 1;
      }
      if (toAppend.length > 0) {
        appendRows(logPath, toAppend, { format });
        for (const row of toAppend) {
          sessions.add(row.sessionId);
          winners.set(keyOf(row.sessionId, row.model), {
            costSource: row.source,
            inputTokens: row.tokens.input + row.tokens.cacheWrite5m + row.tokens.cacheWrite1h,
            outputTokens: row.tokens.output,
            cacheReadTokens: row.tokens.cacheRead,
          });
        }
        result.appended += toAppend.length;
      }
    } catch (err) {
      result.warnings.push(`${name}: ${err && err.message ? err.message : String(err)}`);
    }
  }
  return result;
}

function reportedPathFor(root, config) {
  const p = config && config.costs && config.costs.reportedPath;
  return path.join(root, typeof p === 'string' && p ? p : DEFAULT_REPORTED_PATH);
}

/** generate-plan seam: run ingest once when `costs.autoIngest` is true; failures are non-fatal. */
async function maybeAutoIngest(config, deps = {}) {
  if (!config || !config.costs || config.costs.autoIngest !== true) return null;
  const run = deps.ingest || ingest;
  const root = deps.root || ROOT;
  const warn = deps.warn || ((m) => console.warn(m));
  const costLog = (config.docs && config.docs.costLog) || 'docs/AI_COST_LOG.md';
  try {
    const result = await run({
      root,
      config,
      logPath: path.join(root, costLog),
      reportedPath: reportedPathFor(root, config),
    });
    for (const w of result.warnings || []) warn(`[cost:ingest] ${w}`);
    return result;
  } catch (err) {
    warn(`[cost:ingest] auto-ingest failed (continuing): ${err.message}`);
    return null;
  }
}

async function main(deps = {}) {
  const log = deps.log || ((m) => console.log(m));
  const run = deps.ingest || ingest;
  const root = deps.root || ROOT;
  const config = deps.config || require('./capture-cost').loadConfig();
  const logPath = path.join(root, (config.docs && config.docs.costLog) || 'docs/AI_COST_LOG.md');
  const r = await run({ root, config, logPath, reportedPath: reportedPathFor(root, config) });
  log(
    `[cost:ingest] appended ${r.appended} row(s); skipped: other-repo ${r.skipped.otherRepo}, ` +
      `no-branch ${r.skipped.noBranch}, not-greater ${r.skipped.notGreater}`,
  );
  for (const w of r.warnings) log(`[cost:ingest] warning: ${w}`);
  return 0;
}

module.exports = { ingest, maybeAutoIngest, sinceDateFor, main };

/* istanbul ignore next */
if (require.main === module) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`[cost:ingest] Error: ${err.message}\n`);
      process.exit(1);
    },
  );
}
