'use strict';

/**
 * codex.js - usage adapter for OpenAI Codex CLI/desktop sessions
 * (ENH-0007 / US-0282).
 *
 * UNVERIFIED: written from the spec's description of the rollout format (no
 * real sample was available). Source:
 * `<CODEX_HOME or ~/.codex>/sessions/YYYY/MM/DD/rollout-*.jsonl`.
 *
 * Assumed line shapes (each line `{ timestamp, type, payload }`):
 *  - `session_meta`: payload `{ id, timestamp, cwd, git: { branch } }`
 *  - `turn_context`: payload `{ cwd, model }` (latest model applies to later turns)
 *  - `event_msg` with payload `{ type: 'token_count', info }`, where `info` is
 *    null or `{ total_token_usage, last_token_usage }` with fields
 *    `input_tokens, cached_input_tokens, output_tokens, reasoning_output_tokens,
 *    total_tokens`.
 *
 * Normalisation (spec §1): `input_tokens` includes the cached portion, so
 * `tokens.input = input_tokens - cached_input_tokens` (never negative) and
 * `tokens.cacheRead = cached_input_tokens`. `output_tokens` is used as-is:
 * reasoning tokens are believed to be a subset of it, so they are NOT added
 * again. Codex has no cache-write bucket (0). Per-turn `last_token_usage` is
 * the record when present; otherwise consecutive cumulative `total_token_usage`
 * values are differenced. The cumulative counter is tracked either way, and an
 * event whose cumulative total did not move is a repeat, so a turn reported
 * both ways counts once. Events with null `info` are ignored. Forked sessions
 * replay earlier events: turns are deduped across files by timestamp + token
 * fingerprint (earliest session first, path as tiebreak). The branch comes from
 * `session_meta` `git.branch`; a session without one is skipped and counted.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

function sessionsRoot() {
  return path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
}

function detect() {
  try {
    return fs.statSync(sessionsRoot()).isDirectory();
  } catch {
    return false;
  }
}

const todayUtc = () => new Date().toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Raw usage counters (input incl. cached, cached, output) or null if unusable. */
function rawUsage(u) {
  if (!isObj(u)) return null;
  return { input: num(u.input_tokens), cached: num(u.cached_input_tokens), output: num(u.output_tokens) };
}

/** Canonical buckets: cached subtracted from input, output as-is. */
function toTokens(raw) {
  return {
    input: Math.max(0, raw.input - raw.cached),
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    cacheRead: raw.cached,
    output: raw.output,
  };
}

const sameRaw = (a, b) => a.input === b.input && a.cached === b.cached && a.output === b.output;
const decreased = (cur, prev) => cur.input < prev.input || cur.cached < prev.cached || cur.output < prev.output;

async function eachEntry(file, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    let d;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (isObj(d) && fn(d) === false) break;
  }
}

const payloadOf = (d) => (isObj(d.payload) ? d.payload : d);

/**
 * Read one session file. A missing or unreadable file yields a single
 * `measured: false` record so pricing reports the session as unmeasured.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(file, { sessionId, branch = null, date, seen } = {}) {
  const sessionDate = date || todayUtc();
  const base = {
    harness: 'codex',
    sessionId,
    branch,
    provider: 'openai',
    serviceTier: 'standard',
    granularity: 'request',
    reportedCostUsd: null,
  };
  const unmeasured = () => [
    {
      ...base,
      provider: 'unknown',
      date: sessionDate,
      model: null,
      tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
      measured: false,
    },
  ];

  if (!file || !fs.existsSync(file)) return unmeasured();

  const records = [];
  // `seen` is shared across files by read(): a forked session replays earlier events.
  const seenFingerprints = (seen || { fps: new Set() }).fps;
  let model = null;
  let prevTotal = null;
  try {
    await eachEntry(file, (d) => {
      const p = payloadOf(d);
      if (d.type === 'turn_context') {
        if (typeof p.model === 'string' && p.model) model = p.model;
        return true;
      }
      if (d.type !== 'event_msg' || p.type !== 'token_count' || !isObj(p.info)) return true;

      const total = rawUsage(p.info.total_token_usage);
      const last = rawUsage(p.info.last_token_usage);
      const repeated = Boolean(total && prevTotal && sameRaw(total, prevTotal));
      let turn = null;
      if (!repeated) {
        if (last) turn = last;
        else if (total) {
          const from = prevTotal && !decreased(total, prevTotal) ? prevTotal : { input: 0, cached: 0, output: 0 };
          turn = {
            input: total.input - from.input,
            cached: total.cached - from.cached,
            output: total.output - from.output,
          };
        }
      }
      // The cumulative counter advances even for turns skipped below (replays, repeats).
      if (total) prevTotal = total;
      if (!turn) return true;

      const tokens = toTokens(turn);
      if (tokens.input + tokens.cacheRead + tokens.output === 0) return true;

      if (d.timestamp !== undefined && d.timestamp !== null) {
        const fp = [d.timestamp, turn.input, turn.cached, turn.output].join('|');
        if (seenFingerprints.has(fp)) return true;
        seenFingerprints.add(fp);
      }

      records.push({
        ...base,
        date: isDate(d.timestamp) ? d.timestamp.slice(0, 10) : sessionDate,
        model,
        tokens,
        measured: true,
      });
      return true;
    });
  } catch {
    return unmeasured();
  }
  return records;
}

/** Session info: first cwd / branch / timestamp / id found in session_meta or turn_context. */
async function readSessionMeta(file) {
  const meta = { cwd: null, branch: null, timestamp: null, id: null };
  try {
    await eachEntry(file, (d) => {
      if (d.type !== 'session_meta' && d.type !== 'turn_context') return true;
      const p = payloadOf(d);
      if (!meta.cwd && typeof p.cwd === 'string' && p.cwd) meta.cwd = p.cwd;
      if (d.type === 'session_meta') {
        const b = isObj(p.git) ? p.git.branch : null;
        if (!meta.branch && typeof b === 'string' && b && b !== 'HEAD') meta.branch = b;
        const ts = isDate(p.timestamp) ? p.timestamp : d.timestamp;
        if (!meta.timestamp && isDate(ts)) meta.timestamp = ts;
        if (!meta.id && typeof p.id === 'string' && p.id) meta.id = p.id;
      }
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
    else if (e.isFile() && e.name.startsWith('rollout-') && e.name.endsWith('.jsonl')) yield p;
  }
}

/**
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD
 * @param {string} [opts.cwd]         repo root for the repo filter (unless `repoRoot`)
 * @param {string} [opts.repoRoot]
 * @param {string[]} [opts.worktrees]
 * @param {string} [opts.sessionsDir] override of `<CODEX_HOME>/sessions`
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

  // Earliest start first, path as tiebreak: the original keeps its turns, a fork adds only new ones.
  eligible.sort((a, b) => {
    const ta = a.meta.timestamp || a.date;
    const tb = b.meta.timestamp || b.date;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
  });
  const seen = { fps: new Set() };
  for (const { file, meta, date, preWindow } of eligible) {
    const nativeId = meta.id || path.basename(file, '.jsonl');
    const recs = await readSession(file, { sessionId: `codex:${nativeId}`, branch: meta.branch, date, seen });
    if (preWindow) continue; // seeded the dedupe only
    st.sessions++;
    records.push(...recs);
  }
  return records;
}

module.exports = { name: 'codex', verified: false, detect, readSession, read };
