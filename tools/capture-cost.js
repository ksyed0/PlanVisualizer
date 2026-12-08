#!/usr/bin/env node
'use strict';

/**
 * Claude Code stop hook — appends session cost to the configured AI cost log.
 * Receives session metadata as JSON via stdin (session_id, transcript_path, cwd, gitBranch).
 * Reads token usage from the JSONL transcript because the Stop hook stdin does NOT include
 * cost_usd or usage fields.
 *
 * Token column "Input Tokens" includes both direct input tokens and cache-write tokens.
 * Pricing is per model and config-driven via tools/lib/pricing.js; one ledger row per (session, model).
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const claudeCode = require('./lib/usage-adapters/claude-code');
const { priceRecords } = require('./lib/pricing');
const { appendRows } = require('./lib/ledger-writer');
const { parseCostLog } = require('./lib/parse-cost-log');
const { modeFor } = require('./lib/usage-adapters');

const ROOT = path.join(__dirname, '..');

const DEFAULTS = {
  docs: { costLog: 'docs/AI_COST_LOG.md' },
};

function loadConfig() {
  const cfgPath = path.join(ROOT, 'plan-visualizer.config.json');
  if (!fs.existsSync(cfgPath)) return DEFAULTS;
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return { docs: { ...DEFAULTS.docs, ...raw.docs }, costs: raw.costs };
  } catch {
    return DEFAULTS;
  }
}

function sessionHasRow(logPath, sessionId) {
  try {
    return parseCostLog(fs.readFileSync(logPath, 'utf8')).some((r) => r.sessionId === sessionId);
  } catch {
    return false; // no ledger yet
  }
}

/**
 * Read one transcript, price it per model, and append one ledger row per
 * (session, model). Reads exactly the one transcript file (no directory scan).
 * A missing or usage-free transcript appends a single unmeasured $0 row, but only
 * when the session has no row yet (an unmeasured row never sits beside real data).
 * @returns {Promise<object[]>} the appended AggregatedRow[]
 */
async function captureSession({
  transcriptPath,
  sessionId,
  branch = 'unknown',
  config = {},
  logPath,
  date,
  format = true,
}) {
  // One source per harness: OTLP is the configured Claude Code source, so the hook must not also count it.
  if (modeFor(config, 'claude-code').mode === 'otlp') {
    process.stderr.write(
      '[capture-cost] costs.adapters["claude-code"] is "otlp": Stop hook capture skipped (cost:ingest reads OTLP instead)\n',
    );
    return [];
  }
  const day = date || new Date().toISOString().slice(0, 10);
  let records = await claudeCode.readSession(transcriptPath || '', { sessionId, branch, date: day });
  // Nothing measured (missing/usage-free transcript): an unmeasured placeholder is
  // only the first word on a session, never beside an existing row.
  if (!records.some((r) => r.measured !== false) && sessionHasRow(logPath, sessionId)) return [];
  if (records.length === 0) {
    records = [
      {
        harness: 'claude-code',
        provider: 'anthropic',
        sessionId,
        date: day,
        branch,
        model: null,
        serviceTier: 'standard',
        reportedCostUsd: null,
        granularity: 'request',
        tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
        measured: false,
      },
    ];
  }
  const rows = priceRecords(records, config, { verified: claudeCode.verified });
  appendRows(logPath, rows, { format });
  return rows;
}

function findTranscript(sessionId) {
  try {
    const claudeProjects = path.join(process.env.HOME || '', '.claude', 'projects');
    if (!fs.existsSync(claudeProjects) || !fs.statSync(claudeProjects).isDirectory()) return null;
    for (const entry of fs.readdirSync(claudeProjects, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(claudeProjects, entry.name, `${sessionId}.jsonl`);
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    /* leave null */
  }
  return null;
}

/* istanbul ignore next -- stdin/git wrapper, exercised by the Stop hook */
async function main() {
  const config = loadConfig();
  const logPath = path.join(ROOT, config.docs.costLog);

  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;

  let data = {};
  try {
    data = JSON.parse(raw);
  } catch {
    /* stdin may be empty */
  }

  const sessionId = data.session_id || `sess_${Date.now()}`;
  // Resolve transcript path — prefer what the hook provides, fall back to fs search by session ID
  const transcriptPath = data.transcript_path || findTranscript(sessionId);

  // Branch: prefer transcript payload, fall back to git
  let branch = data.gitBranch || 'unknown';
  if (!data.gitBranch) {
    try {
      branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
    } catch {
      /* ignore - use default branch value */
    }
  }

  const rows = await captureSession({ transcriptPath, sessionId, branch, config, logPath });

  if (rows.length > 0 && (!transcriptPath || rows.every((r) => r.source === 'unmeasured'))) {
    process.stderr.write(
      `[capture-cost] Warning: No usable transcript for session ${sessionId}; recorded an unmeasured row\n`,
    );
  }
  for (const r of rows) {
    const t = r.tokens;
    process.stderr.write(
      `[capture-cost] $${r.costUsd.toFixed(4)} | model=${r.model} | in=${t.input + t.cacheWrite5m + t.cacheWrite1h} out=${t.output} cacheR=${t.cacheRead} | branch=${branch}\n`,
    );
  }
}

module.exports = { captureSession, loadConfig, findTranscript };

/* istanbul ignore next */
if (require.main === module) {
  main().catch((err) => process.stderr.write(`[capture-cost] Error: ${err.message}\n`));
}
