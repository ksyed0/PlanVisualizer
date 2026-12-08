'use strict';

/**
 * grok-build.js - usage adapter for Grok Build sessions (ENH-0007 / US-0284).
 *
 * UNVERIFIED: written from the spec's description of Grok Build (no real
 * sample was available); every field name and location below is an assumption
 * until a real sample confirms it.
 *
 * Sources:
 *  - `~/.grok/sessions/<cwd>/<id>/signals.json` (always read: it supplies the
 *    session's cwd, branch, model and start time, and is the usage source
 *    when the CLI is unavailable). The spec names no env override, so the
 *    only override is the `sessionsDir` option.
 *  - `grok usage <id>` (preferred usage source when the `grok` binary is on
 *    PATH; execFile, args array, no shell, 5s timeout). A missing binary
 *    (ENOENT) is silent and probed once; any other failure or unusable output
 *    pushes a warning and that session falls back to signals.json.
 * Both are assumed to share one document shape:
 *   { session_id, cwd, git_branch, model, started_at, cost_usd,
 *     usage: { input_tokens, cached_input_tokens, output_tokens, reasoning_tokens },
 *     turns: [{ id, ts, model, completed, inherited, usage }],
 *     parent_session_id, inherited_usage }
 * (aliases: id, branch/gitBranch, created_at, prompt_tokens, completion_tokens,
 * cache_read_tokens, cache_write_tokens, turn_id, timestamp).
 *
 * Normalisation: `cached_input_tokens` is assumed INCLUDED in `input_tokens`
 * and is subtracted (never below 0); `reasoning_tokens` is assumed reported
 * separately from `output_tokens` and billed as output, so it is added.
 * Records are `granularity: 'session'` (priced `computed-approx`): one per
 * (session, model) because only session totals / per-turn sums exist.
 *
 * Inherited history (spec: totals include inherited history on resume/fork):
 *  - turns mode: turns flagged `inherited` are dropped, and a turn id (or
 *    timestamp + token fingerprint) already counted under an earlier session
 *    is dropped, so replayed turns count once;
 *  - totals mode: `inherited_usage` is subtracted from the totals; failing
 *    that, the `parent_session_id` session's own totals are subtracted (an
 *    assumption: the fork's totals contain the parent's at fork time). Never
 *    below zero per bucket.
 * Killed mid-turn: with turns, only `completed !== false` turns that carry
 * usage count; totals are taken as given (the spec says a killed turn records
 * no usage).
 * Dedupe state is shared across the whole read() call (earliest start first,
 * path as tiebreak); the same session id seen twice counts once.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

const sessionsRoot = () => path.join(os.homedir(), '.grok', 'sessions');

function detect() {
  try {
    return fs.statSync(sessionsRoot()).isDirectory();
  } catch {
    return false;
  }
}

const todayUtc = () => new Date().toISOString().slice(0, 10);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v ? v : null);
/** YYYY-MM-DD of an epoch-ms value; undefined when out of range (never throws). */
const dayOf = (ms) => {
  try {
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
};
const pick = (o, ...keys) => {
  for (const k of keys) if (Number.isFinite(o[k]) && o[k] > 0) return Math.round(o[k]);
  return 0;
};

/** Normalise a usage object to the canonical buckets; null when it is not an object. */
function normUsage(u) {
  if (!isObj(u)) return null;
  const cached = pick(u, 'cached_input_tokens', 'cache_read_tokens', 'cached_tokens');
  return {
    input: Math.max(0, pick(u, 'input_tokens', 'prompt_tokens') - cached),
    cacheRead: cached,
    cacheWrite5m: pick(u, 'cache_write_tokens', 'cache_creation_input_tokens'),
    output: pick(u, 'output_tokens', 'completion_tokens') + pick(u, 'reasoning_tokens'),
  };
}
const total = (u) => u.input + u.cacheRead + u.cacheWrite5m + u.output;
const minus = (a, b) => ({
  input: Math.max(0, a.input - b.input),
  cacheRead: Math.max(0, a.cacheRead - b.cacheRead),
  cacheWrite5m: Math.max(0, a.cacheWrite5m - b.cacheWrite5m),
  output: Math.max(0, a.output - b.output),
});
const add = (a, b) => ({
  input: a.input + b.input,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite5m: a.cacheWrite5m + b.cacheWrite5m,
  output: a.output + b.output,
});

function readJson(file) {
  try {
    if (!fs.statSync(file).isFile()) return undefined;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined; // missing / unreadable / malformed
  }
}

function startMs(doc) {
  for (const v of [doc.started_at, doc.created_at, doc.startTime]) {
    if (Number.isFinite(v)) return Math.abs(v) < 1e11 ? v * 1000 : v; // < 1e11: epoch seconds
    const t = typeof v === 'string' ? Date.parse(v) : NaN;
    if (Number.isFinite(t)) return t;
  }
  return null;
}

function turnKey(t) {
  const id = str(t.id) || str(t.turn_id);
  if (id) return `id:${id}`;
  const ts = t.ts ?? t.timestamp;
  if (ts === undefined || ts === null) return null; // cannot fingerprint safely
  const u = normUsage(t.usage);
  return ['fp', ts, u.input, u.cacheRead, u.cacheWrite5m, u.output].join('|');
}

/**
 * Usage per model for one session document. `seen` (a Set of turn keys) is
 * shared across sessions; `parentGross` is the parent's own normalised totals.
 * @returns {Array<{model: string|null, usage: object}>}
 */
function sessionUsage(doc, { seen, parentGross }) {
  const model = str(doc.model);
  const turns = Array.isArray(doc.turns) ? doc.turns : [];
  if (turns.length > 0) {
    const byModel = new Map();
    for (const t of turns) {
      if (!isObj(t) || t.completed === false || t.inherited === true) continue;
      const u = normUsage(t.usage);
      if (!u || total(u) === 0) continue;
      const key = turnKey(t);
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const m = str(t.model) || model;
      byModel.set(m, add(byModel.get(m) || { input: 0, cacheRead: 0, cacheWrite5m: 0, output: 0 }, u));
    }
    return [...byModel].map(([m, usage]) => ({ model: m, usage }));
  }
  let u = normUsage(doc.usage);
  if (!u) return [];
  const inherited = normUsage(doc.inherited_usage) || parentGross;
  if (inherited) u = minus(u, inherited);
  return total(u) > 0 ? [{ model, usage: u }] : [];
}

function toRecords(entries, { sessionId, branch, date, reported }) {
  return entries.map(({ model, usage }) => ({
    harness: 'grok-build',
    sessionId,
    branch,
    provider: 'xai',
    model,
    date,
    serviceTier: 'standard',
    granularity: 'session',
    tokens: {
      input: usage.input,
      cacheWrite5m: usage.cacheWrite5m,
      cacheWrite1h: 0,
      cacheRead: usage.cacheRead,
      output: usage.output,
    },
    reportedCostUsd: entries.length === 1 ? reported : null,
    measured: true,
  }));
}

const reportedOf = (doc) => (Number.isFinite(doc.cost_usd) && doc.cost_usd > 0 ? doc.cost_usd : null);

/**
 * Read one `signals.json`. A missing, unreadable or non-object file yields a
 * single `measured: false` record so pricing reports the session as unmeasured.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(file, { sessionId, branch = null, date, seen } = {}) {
  const doc = file ? readJson(file) : undefined;
  if (!isObj(doc)) {
    return [
      {
        harness: 'grok-build',
        sessionId,
        branch,
        provider: 'xai',
        date: date || todayUtc(),
        model: null,
        serviceTier: 'standard',
        granularity: 'session',
        tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
        reportedCostUsd: null,
        measured: false,
      },
    ];
  }
  const entries = sessionUsage(doc, { seen: seen || new Set(), parentGross: null });
  return toRecords(entries, { sessionId, branch, date: date || todayUtc(), reported: reportedOf(doc) });
}

function defaultExec(cmd, args, opts) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...opts });
}

/** Every `signals.json` below `root` (no symlink following, depth-capped). */
function findSignals(root, depth = 0) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(root, e.name);
    if (e.isDirectory() && depth < 6) out.push(...findSignals(p, depth + 1));
    else if (e.isFile() && e.name === 'signals.json') out.push(p);
  }
  return out;
}

function cwdFromDir(file) {
  try {
    const dec = decodeURIComponent(path.basename(path.dirname(path.dirname(file))));
    return path.isAbsolute(dec) ? dec : null;
  } catch {
    return null;
  }
}

/**
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD
 * @param {string} [opts.cwd]         repo root for the repo filter (unless `repoRoot`)
 * @param {string} [opts.repoRoot]
 * @param {string[]} [opts.worktrees]
 * @param {string} [opts.sessionsDir] override of `~/.grok/sessions`
 * @param {boolean} [opts.cli]        false disables `grok usage <id>`
 * @param {Function} [opts.exec]      execFileSync-compatible function (tests inject a fake)
 * @param {string[]} [opts.warnings]  receives warning messages (also `stats.warnings`)
 * @param {object} [opts.stats]       filled with { sessions, skippedNoBranch, skippedOtherRepo, skippedNoCwd, warnings }
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function read({
  sinceDate,
  cwd,
  repoRoot,
  worktrees,
  sessionsDir,
  cli = true,
  exec = defaultExec,
  warnings,
  stats,
} = {}) {
  const st = stats || {};
  st.sessions = 0;
  st.skippedNoBranch = 0;
  st.skippedOtherRepo = 0;
  st.skippedNoCwd = 0;
  st.warnings = [];
  const warn = (msg) => {
    st.warnings.push(msg);
    if (Array.isArray(warnings)) warnings.push(msg);
  };

  const root = repoRoot || cwd || repoRootFor(process.cwd());
  const trees = worktrees || listWorktrees(root);

  const sessions = [];
  const parentTotals = new Map(); // native id -> the session's own normalised totals
  for (const file of findSignals(sessionsDir || sessionsRoot())) {
    const doc = readJson(file);
    if (!isObj(doc)) {
      warn(`grok-build: could not parse ${file}; skipped`);
      continue;
    }
    const id = str(doc.session_id) || str(doc.id) || path.basename(path.dirname(file));
    const own = normUsage(doc.usage);
    if (own && !parentTotals.has(id)) parentTotals.set(id, own);
    const start = startMs(doc);
    let date;
    if (start !== null) date = dayOf(start);
    if (!date) {
      try {
        date = fs.statSync(file).mtime.toISOString().slice(0, 10);
      } catch {
        date = todayUtc();
      }
    }
    sessions.push({
      file,
      doc,
      id,
      start,
      date,
      cwd: str(doc.cwd) || cwdFromDir(file),
      branch: [doc.git_branch, doc.branch, doc.gitBranch].map(str).find((b) => b && b !== 'HEAD') || null,
    });
  }

  const eligible = [];
  for (const s of sessions) {
    if (!s.cwd) {
      st.skippedNoCwd++;
      continue;
    }
    if (!belongsToRepo(s.cwd, root, trees)) {
      st.skippedOtherRepo++;
      continue;
    }
    if (!s.branch) {
      st.skippedNoBranch++;
      continue;
    }
    // Sessions older than sinceDate still seed the dedupe state (never emitted), so a
    // resumed in-window session does not recount its parent's replayed turns.
    eligible.push({ ...s, preWindow: !!sinceDate && s.date < sinceDate });
  }
  // Earliest start first, path as tiebreak: the original session keeps a replayed turn.
  eligible.sort((a, b) => {
    const ta = a.start === null ? Infinity : a.start;
    const tb = b.start === null ? Infinity : b.start;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
  });

  let cliGone = cli === false;
  const fromCli = (s) => {
    if (cliGone) return null;
    try {
      const out = exec('grok', ['usage', s.id], { timeout: 5000 });
      const parsed = JSON.parse(String(out || ''));
      if (!isObj(parsed) || (parsed.usage === undefined && !Array.isArray(parsed.turns))) {
        throw new Error('no usage in output');
      }
      return parsed;
    } catch (e) {
      if (e && e.code === 'ENOENT') {
        cliGone = true; // binary not on PATH: not an error, stop probing
        return null;
      }
      warn(`grok-build: \`grok usage ${s.id}\` failed (${(e && e.message) || e}); using signals.json`);
      return null;
    }
  };

  const seen = new Set();
  const seenSessions = new Set();
  const records = [];
  for (const s of eligible) {
    if (seenSessions.has(s.id)) continue;
    seenSessions.add(s.id);
    if (!s.preWindow) st.sessions++;
    const cliDoc = s.preWindow ? null : fromCli(s);
    const doc = cliDoc ? { ...s.doc, usage: undefined, turns: undefined, ...cliDoc } : s.doc;
    const parentGross = str(doc.parent_session_id) ? parentTotals.get(doc.parent_session_id) || null : null;
    const entries = sessionUsage(doc, { seen, parentGross });
    if (s.preWindow) continue;
    records.push(
      ...toRecords(entries, {
        sessionId: `grok-build:${s.id}`,
        branch: s.branch,
        date: s.date,
        reported: reportedOf(doc),
      }),
    );
  }
  return records;
}

module.exports = { name: 'grok-build', verified: false, detect, readSession, read };
