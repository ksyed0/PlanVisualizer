'use strict';

/**
 * claude-code.js - usage adapter for Claude Code transcripts (ENH-0007 / US-0276).
 *
 * Emits one UsageRecord per unique assistant message, each carrying its own
 * `message.model`, so a session that switches models (or runs subagents on a
 * different model) is priced per model downstream. Parsing rules are those of
 * the former capture-cost.js sumTokensFromTranscript: dedupe by entry `uuid`,
 * skip entries without `output_tokens` (streaming partials).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

function configDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function detect() {
  try {
    return fs.statSync(path.join(configDir(), 'projects')).isDirectory();
  } catch {
    return false;
  }
}

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function num(v) {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Map a transcript `usage` object onto the canonical token buckets. */
function toTokens(usage) {
  const cc = usage.cache_creation;
  const split = cc && typeof cc === 'object';
  return {
    input: num(usage.input_tokens),
    cacheWrite5m: split ? num(cc.ephemeral_5m_input_tokens) : num(usage.cache_creation_input_tokens),
    cacheWrite1h: split ? num(cc.ephemeral_1h_input_tokens) : 0,
    cacheRead: num(usage.cache_read_input_tokens),
    output: num(usage.output_tokens),
  };
}

/**
 * Read one transcript. A missing or unreadable file yields a single
 * `measured: false` record so pricing reports the session as unmeasured.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(transcriptPath, { sessionId, branch = null, date } = {}) {
  const base = {
    harness: 'claude-code',
    provider: 'anthropic',
    sessionId,
    date: date || todayUtc(),
    branch,
    serviceTier: 'standard',
    reportedCostUsd: null,
    granularity: 'request',
  };

  const unmeasured = () => [
    {
      ...base,
      model: null,
      tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
      measured: false,
    },
  ];

  if (!transcriptPath || !fs.existsSync(transcriptPath)) return unmeasured();

  const records = [];
  const seen = new Set();
  try {
    const rl = readline.createInterface({ input: fs.createReadStream(transcriptPath), crlfDelay: Infinity });
    for await (const line of rl) {
      let d;
      try {
        d = JSON.parse(line);
      } catch {
        continue;
      }
      if (!d || d.type !== 'assistant') continue;

      if (d.uuid && seen.has(d.uuid)) continue;
      if (d.uuid) seen.add(d.uuid);

      const usage = d.message && d.message.usage;
      if (!usage || !usage.output_tokens) continue; // streaming partial

      const model = d.message.model;
      records.push({
        ...base,
        model: typeof model === 'string' && model ? model : null,
        tokens: toTokens(usage),
        measured: true,
      });
    }
  } catch {
    return unmeasured();
  }
  return records;
}

/**
 * Discover sessions since a date. Completed by the adapter registry task, which
 * supplies the repo filter; until then it reports no records.
 */
async function read() {
  return [];
}

module.exports = { name: 'claude-code', verified: true, detect, readSession, read };
