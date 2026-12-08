'use strict';

/**
 * pi.js - usage adapter for Pi coding-agent sessions (ENH-0007 / US-0281).
 *
 * UNVERIFIED: written from the spec's description of Pi's published session
 * format (no real sample was available). Source:
 * `<PI_CODING_AGENT_DIR or ~/.pi/agent>/sessions/**\/*.jsonl`.
 *
 * Normalisation (spec §1): each assistant message carries
 * `usage {input, output, cacheRead, cacheWrite, cost.total}`; cacheWrite maps
 * to the 5m bucket. `cost.total` (> 0) becomes `reportedCostUsd`, which is
 * reconciliation evidence only and never the billed figure. Branched sessions
 * repeat turns, so records are deduped by a fingerprint of timestamp + token
 * counts (and by entry id). Compaction entries also carry usage and count.
 * The branch comes from the header's optional `gitBranch` / `branch`; a session
 * without one is skipped and counted, as in the claude-code adapter.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

function agentDir() {
  return process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), '.pi', 'agent');
}

function sessionsRoot() {
  return path.join(agentDir(), 'sessions');
}

function detect() {
  try {
    return fs.statSync(sessionsRoot()).isDirectory();
  } catch {
    return false;
  }
}

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function num(v) {
  return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s);

function toTokens(usage) {
  return {
    input: num(usage.input),
    cacheWrite5m: num(usage.cacheWrite),
    cacheWrite1h: 0,
    cacheRead: num(usage.cacheRead),
    output: num(usage.output),
  };
}

async function eachEntry(file, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    let d;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (d && typeof d === 'object' && fn(d) === false) break;
  }
}

/**
 * Read one session file. A missing or unreadable file yields a single
 * `measured: false` record so pricing reports the session as unmeasured.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(file, { sessionId, branch = null, date, seen } = {}) {
  const sessionDate = date || todayUtc();
  const base = {
    harness: 'pi',
    sessionId,
    branch,
    serviceTier: 'standard',
    granularity: 'request',
  };
  const unmeasured = () => [
    {
      ...base,
      provider: 'unknown',
      date: sessionDate,
      model: null,
      tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
      reportedCostUsd: null,
      measured: false,
    },
  ];

  if (!file || !fs.existsSync(file)) return unmeasured();

  const records = [];
  // `seen` is shared across files by read() so forked sessions that copy earlier turns count them once.
  // Entry ids dedupe within one file only (ids may be per-session); cross-file dedupe is by fingerprint.
  const seenIds = new Set();
  const seenFingerprints = (seen || { fps: new Set() }).fps;
  let lastModel = null;
  let lastProvider = 'unknown';
  try {
    await eachEntry(file, (d) => {
      const msg = d.message && typeof d.message === 'object' ? d.message : null;
      let usage;
      let src;
      if (d.type === 'message' && msg && msg.role === 'assistant') {
        usage = msg.usage;
        src = msg;
      } else if (d.type === 'compaction') {
        usage = d.usage;
        src = d;
      } else return true;
      if (!usage || typeof usage !== 'object') return true;

      const tokens = toTokens(usage);
      if (tokens.input + tokens.cacheWrite5m + tokens.cacheRead + tokens.output === 0) return true;

      if (d.id) {
        if (seenIds.has(d.id)) return true;
        seenIds.add(d.id);
      }
      const ts = d.timestamp || src.timestamp;
      if (ts !== undefined && ts !== null) {
        const fp = [ts, tokens.input, tokens.cacheWrite5m, tokens.cacheRead, tokens.output].join('|');
        if (seenFingerprints.has(fp)) return true;
        seenFingerprints.add(fp);
      }

      const model = typeof src.model === 'string' && src.model ? src.model : null;
      const provider = typeof src.provider === 'string' && src.provider ? src.provider : null;
      if (model) lastModel = model;
      if (provider) lastProvider = provider;
      const reported = usage.cost && usage.cost.total;
      records.push({
        ...base,
        provider: provider || (d.type === 'compaction' ? lastProvider : 'unknown'),
        date: isDate(d.timestamp) ? d.timestamp.slice(0, 10) : sessionDate,
        model: model || (d.type === 'compaction' ? lastModel : null),
        tokens,
        reportedCostUsd: Number.isFinite(reported) && reported > 0 ? reported : null,
        measured: true,
      });
      return true;
    });
  } catch {
    return unmeasured();
  }
  return records;
}

/** Session header info: first cwd / branch / timestamp / id found. */
async function readSessionMeta(file) {
  const meta = { cwd: null, branch: null, timestamp: null, id: null };
  try {
    await eachEntry(file, (d) => {
      if (!meta.cwd && typeof d.cwd === 'string' && d.cwd) meta.cwd = d.cwd;
      const b = d.gitBranch || d.branch;
      if (!meta.branch && typeof b === 'string' && b && b !== 'HEAD') meta.branch = b;
      if (!meta.timestamp && isDate(d.timestamp)) meta.timestamp = d.timestamp;
      if (!meta.id && d.type === 'session' && typeof d.id === 'string' && d.id) meta.id = d.id;
      return !(meta.cwd && meta.branch && meta.timestamp && meta.id);
    });
  } catch {
    /* unreadable: leave meta empty; readSession reports it as unmeasured */
  }
  return meta;
}

function* walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile() && e.name.endsWith('.jsonl')) yield p;
  }
}

/**
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD
 * @param {string} [opts.cwd]         repo root for the repo filter (unless `repoRoot`)
 * @param {string} [opts.repoRoot]
 * @param {string[]} [opts.worktrees]
 * @param {string} [opts.sessionsDir] override of `<PI_CODING_AGENT_DIR>/sessions`
 * @param {object} [opts.stats]       filled with { sessions, skippedNoBranch, skippedOtherRepo, skippedNoCwd }
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function read({ sinceDate, cwd, repoRoot, worktrees, sessionsDir, stats } = {}) {
  const st = stats || {};
  st.sessions = 0;
  st.skippedNoBranch = 0;
  st.skippedOtherRepo = 0;
  st.skippedNoCwd = 0;

  const root = repoRoot || cwd || repoRootFor(process.cwd());
  const trees = worktrees || listWorktrees(root);
  const records = [];
  const eligible = [];

  for (const file of walk(sessionsDir || sessionsRoot())) {
    const meta = await readSessionMeta(file);

    let date;
    if (meta.timestamp) date = meta.timestamp.slice(0, 10);
    else {
      try {
        date = fs.statSync(file).mtime.toISOString().slice(0, 10);
      } catch {
        continue;
      }
    }
    if (!meta.cwd) {
      st.skippedNoCwd++;
      continue;
    }
    if (!belongsToRepo(meta.cwd, root, trees)) {
      st.skippedOtherRepo++;
      continue;
    }
    if (!meta.branch) {
      st.skippedNoBranch++;
      continue;
    }

    // Sessions older than sinceDate still seed the replay dedupe (never emitted), so a forked
    // in-window session does not recount its parent's turns. Out-of-repo ones never seed.
    eligible.push({ file, meta, date, preWindow: !!sinceDate && date < sinceDate });
  }

  // Deterministic order (earliest start first, file path as tiebreak) so the original
  // session keeps its turns and a fork only contributes the turns it adds.
  eligible.sort((a, b) => {
    const ta = a.meta.timestamp || a.date;
    const tb = b.meta.timestamp || b.date;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
  });
  const seen = { ids: new Set(), fps: new Set() };
  for (const { file, meta, date, preWindow } of eligible) {
    const nativeId = meta.id || path.basename(file, '.jsonl');
    const recs = await readSession(file, { sessionId: `pi:${nativeId}`, branch: meta.branch, date, seen });
    if (preWindow) continue; // seeded the dedupe only
    st.sessions++;
    records.push(...recs);
  }
  return records;
}

module.exports = { name: 'pi', verified: false, detect, readSession, read };
