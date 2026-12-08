'use strict';

/**
 * opencode.js - usage adapter for OpenCode sessions (ENH-0007 / US-0283).
 *
 * UNVERIFIED: written from the spec's description of OpenCode's message JSON
 * layout (no real sample was available); every location below is an
 * assumption until a real sample confirms it.
 *
 * PRIMARY source (required): one JSON file per message,
 * `<XDG_DATA_HOME or ~/.local/share>/opencode/storage/message/<sessionID>/*.json`.
 * Assistant messages carry `modelID`, `providerID`, `time.created` (epoch ms),
 * `path.cwd` / `path.root`, `cost` and
 * `tokens { input, output, reasoning, cache { read, write } }`. User messages
 * have no `tokens` and are skipped.
 *
 * SECONDARY (best-effort): `<data dir>/opencode.db`, read through the `sqlite3`
 * CLI (`-readonly -json`, args array, no shell, 5s timeout) only when the db
 * file exists. The assumed table is `message(id, session_id, data)` where
 * `data` is the same JSON as a message file. A missing CLI or a failing query
 * pushes a warning and the adapter continues with the JSON files alone.
 *
 * Normalisation (spec §1): `tokens.input` -> input, `cache.read` -> cacheRead,
 * `cache.write` -> cacheWrite5m. OpenCode reports `reasoning` separately from
 * `output`, and reasoning is billed as output, so `output = output +
 * reasoning` (assumption: OpenCode's `output` excludes reasoning). `cost` is
 * often 0, meaning unknown: `reportedCostUsd` is set only when > 0 and is
 * reconciliation evidence, never the billed figure. The branch is NOT part of
 * OpenCode's documented message JSON; it is read from an optional `branch`,
 * `gitBranch` or `path.branch` field, and a session without one is skipped and
 * counted (so real sessions are skipped until a branch source is verified).
 * Messages are deduped across the whole read() call by message id (timestamp +
 * token counts when a message has no id) (earliest session first, session id as tiebreak).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

function storageRoot() {
  const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(data, 'opencode', 'storage');
}

function detect() {
  try {
    return fs.statSync(path.join(storageRoot(), 'message')).isDirectory();
  } catch {
    return false;
  }
}

const todayUtc = () => new Date().toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v ? v : null);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Normalise one raw message object; returns null when it is not an object. */
function parseMessage(raw) {
  if (!isObj(raw) || raw.role === 'user') return null;
  const p = isObj(raw.path) ? raw.path : {};
  const created = isObj(raw.time) && Number.isFinite(raw.time.created) ? raw.time.created : null;
  const branch = [raw.branch, raw.gitBranch, p.branch].map(str).find((b) => b && b !== 'HEAD') || null;
  let usage = null;
  if (isObj(raw.tokens)) {
    const cache = isObj(raw.tokens.cache) ? raw.tokens.cache : {};
    usage = {
      input: num(raw.tokens.input),
      cacheRead: num(cache.read),
      cacheWrite5m: num(cache.write),
      // reasoning is reported separately by OpenCode but billed as output
      output: num(raw.tokens.output) + num(raw.tokens.reasoning),
    };
  }
  return {
    id: str(raw.id),
    created,
    cwd: str(p.cwd) || str(p.root),
    branch,
    model: str(raw.modelID),
    provider: str(raw.providerID),
    usage,
    reported: Number.isFinite(raw.cost) && raw.cost > 0 ? raw.cost : null,
  };
}

/** Parse every `*.json` message file of one session directory. */
function loadDir(dir) {
  const out = [];
  let names;
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch {
    return null;
  }
  for (const name of names.sort()) {
    const file = path.join(dir, name);
    let m = null;
    try {
      if (fs.statSync(file).isFile()) m = parseMessage(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      /* unreadable / malformed: ignore this message */
    }
    if (m) out.push({ ...m, key: file });
  }
  return out;
}

const byTimeThenKey = (a, b) => {
  const ta = a.created === null ? Infinity : a.created;
  const tb = b.created === null ? Infinity : b.created;
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
};

function fingerprint(m) {
  const u = m.usage;
  // A message id identifies the message however it was snapshotted (JSON file vs db row).
  if (m.id) return `id:${m.id}`;
  return ['fp', m.created, u.input, u.cacheRead, u.cacheWrite5m, u.output].join('|');
}

/** Turn parsed messages (already time-sorted) into UsageRecords, deduping via `seen`. */
function toRecords(msgs, { sessionId, branch, date, seen }) {
  const fps = (seen || { fps: new Set() }).fps;
  const out = [];
  for (const m of msgs) {
    const u = m.usage;
    if (!u || u.input + u.cacheRead + u.cacheWrite5m + u.output === 0) continue;
    const fp = fingerprint(m);
    if (fps.has(fp)) continue;
    fps.add(fp);
    out.push({
      harness: 'opencode',
      sessionId,
      branch,
      provider: m.provider || 'unknown',
      model: m.model,
      date: m.created !== null ? dayOf(m.created) : date,
      serviceTier: 'standard',
      granularity: 'request',
      tokens: {
        input: u.input,
        cacheWrite5m: u.cacheWrite5m,
        cacheWrite1h: 0,
        cacheRead: u.cacheRead,
        output: u.output,
      },
      reportedCostUsd: m.reported,
      measured: true,
    });
  }
  return out;
}

/**
 * Read one session directory of message JSON files. A missing or unreadable
 * directory yields a single `measured: false` record so pricing reports the
 * session as unmeasured.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(dir, { sessionId, branch = null, date, seen } = {}) {
  const msgs = dir ? loadDir(dir) : null;
  if (!msgs) {
    return [
      {
        harness: 'opencode',
        sessionId,
        branch,
        provider: 'unknown',
        date: date || todayUtc(),
        model: null,
        serviceTier: 'standard',
        granularity: 'request',
        tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
        reportedCostUsd: null,
        measured: false,
      },
    ];
  }
  return toRecords(msgs.sort(byTimeThenKey), { sessionId, branch, date: date || todayUtc(), seen });
}

const DB_QUERY = 'SELECT id, session_id, data FROM message';

function defaultExec(cmd, args, opts) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 29, ...opts });
}

/** Messages from opencode.db via the sqlite3 CLI; warns (never throws) on any failure. */
function loadDb(dbPath, exec, warn) {
  let rows;
  try {
    const text = exec('sqlite3', ['-readonly', '-json', dbPath, DB_QUERY], { timeout: 5000 });
    rows = String(text || '').trim() ? JSON.parse(text) : [];
    if (!Array.isArray(rows)) throw new Error('unexpected sqlite3 output');
  } catch (e) {
    const missing = e && e.code === 'ENOENT';
    warn(
      missing
        ? `opencode: sqlite3 CLI not found; skipping ${dbPath} (using message JSON files only)`
        : `opencode: could not read ${dbPath} via sqlite3 (${(e && e.message) || e}); using message JSON files only`,
    );
    return [];
  }
  const out = [];
  for (const row of rows) {
    if (!isObj(row)) continue;
    let m = null;
    try {
      m = parseMessage(JSON.parse(row.data));
    } catch {
      /* skip unparsable row */
    }
    if (!m) continue;
    const raw = m.id ? m : { ...m, id: str(row.id) };
    out.push({ ...raw, sid: str(row.session_id), key: `db:${row.id}` });
  }
  return out;
}

/**
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD
 * @param {string} [opts.cwd]         repo root for the repo filter (unless `repoRoot`)
 * @param {string} [opts.repoRoot]
 * @param {string[]} [opts.worktrees]
 * @param {string} [opts.storageDir]  override of `<data dir>/opencode/storage`
 * @param {string} [opts.dbPath]      override of `<data dir>/opencode.db`
 * @param {boolean} [opts.sqlite]     false disables the opencode.db fallback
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
  storageDir,
  dbPath,
  sqlite = true,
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
  const storage = storageDir || storageRoot();

  const sessions = new Map(); // sessionID -> parsed messages
  const add = (sid, msgs) => sessions.set(sid, (sessions.get(sid) || []).concat(msgs));

  const msgDir = path.join(storage, 'message');
  let dirs = [];
  try {
    dirs = fs.readdirSync(msgDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    /* no JSON layout */
  }
  for (const e of dirs) add(e.name, loadDir(path.join(msgDir, e.name)) || []);

  const db = dbPath || path.join(path.dirname(storage), 'opencode.db');
  if (sqlite !== false && fs.existsSync(db)) {
    for (const m of loadDb(db, exec, warn)) add(m.sid || 'unknown', [m]);
  }

  const eligible = [];
  for (const [sid, msgs] of sessions) {
    msgs.sort(byTimeThenKey);
    const first = (k) => (msgs.find((m) => m[k]) || {})[k] || null;
    const created = msgs.find((m) => m.created !== null);
    const meta = { cwd: first('cwd'), branch: first('branch'), start: created ? created.created : null };

    let date;
    if (meta.start !== null) date = dayOf(meta.start);
    else {
      try {
        date = fs.statSync(path.join(msgDir, sid)).mtime.toISOString().slice(0, 10);
      } catch {
        date = todayUtc();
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
    // Sessions older than sinceDate still seed the replay dedupe (never emitted).
    eligible.push({ sid, msgs, meta, date, preWindow: !!sinceDate && date < sinceDate });
  }

  // Earliest start first, session id as tiebreak: the original session keeps a replayed turn.
  eligible.sort((a, b) => {
    const ta = a.meta.start === null ? Infinity : a.meta.start;
    const tb = b.meta.start === null ? Infinity : b.meta.start;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.sid < b.sid ? -1 : a.sid > b.sid ? 1 : 0;
  });
  const seen = { fps: new Set() };
  const records = [];
  for (const { sid, msgs, meta, date, preWindow } of eligible) {
    const recs = toRecords(msgs, { sessionId: `opencode:${sid}`, branch: meta.branch, date, seen });
    if (preWindow) continue; // seeded the dedupe only
    st.sessions++;
    records.push(...recs);
  }
  return records;
}

module.exports = { name: 'opencode', verified: false, detect, readSession, read };
