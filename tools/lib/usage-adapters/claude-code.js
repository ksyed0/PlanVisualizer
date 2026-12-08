'use strict';

/**
 * claude-code.js - usage adapter for Claude Code transcripts (ENH-0007 / US-0276).
 *
 * Emits one UsageRecord per unique assistant message, each carrying its own
 * `message.model`, so a session that switches models (or runs subagents on a
 * different model) is priced per model downstream. Parsing rules are those of
 * the former capture-cost.js sumTokensFromTranscript (skip entries without
 * `output_tokens`, i.e. streaming partials), except dedupe: one API response can
 * be split across several transcript entries (different `uuid`, same
 * `message.id` / `requestId`) that each repeat the same cumulative `usage`, so
 * entries are deduped by `message.id`, falling back to `requestId`, then to
 * `uuid`, keeping the entry with the greatest `output_tokens` (final streamed
 * usage). Ledger rows written before this rule are not restated.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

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

const idOf = (v) => (typeof v === 'string' && v ? v : null);

/** Dedupe key: `message.id`, else `requestId`, else `uuid` (null when none exists). */
function dedupeKey(d) {
  const mid = idOf(d.message && d.message.id);
  if (mid) return `m:${mid}`;
  const rid = idOf(d.requestId);
  if (rid) return `r:${rid}`;
  const uid = idOf(d.uuid);
  return uid ? `u:${uid}` : null;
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
  const indexByKey = new Map(); // dedupe key -> index in records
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

      const usage = d.message && d.message.usage;
      if (!usage || !usage.output_tokens) continue; // streaming partial

      const model = d.message.model;
      const record = {
        ...base,
        model: typeof model === 'string' && model ? model : null,
        tokens: toTokens(usage),
        measured: true,
      };

      const key = dedupeKey(d);
      if (key === null) {
        records.push(record);
        continue;
      }
      const at = indexByKey.get(key);
      if (at === undefined) {
        indexByKey.set(key, records.length);
        records.push(record);
      } else if (record.tokens.output > records[at].tokens.output) {
        records[at] = record; // later, more complete usage for the same response
      }
    }
  } catch {
    return unmeasured();
  }
  return records;
}

/** First entry carrying cwd / gitBranch / timestamp (each taken from the first line that has it). */
async function readSessionMeta(file) {
  const meta = { cwd: null, branch: null, timestamp: null };
  try {
    const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
    for await (const line of rl) {
      let d;
      try {
        d = JSON.parse(line);
      } catch {
        continue;
      }
      if (!d || typeof d !== 'object') continue;
      if (!meta.cwd && typeof d.cwd === 'string' && d.cwd) meta.cwd = d.cwd;
      if (!meta.branch && typeof d.gitBranch === 'string' && d.gitBranch && d.gitBranch !== 'HEAD') {
        meta.branch = d.gitBranch;
      }
      if (!meta.timestamp && typeof d.timestamp === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d.timestamp)) {
        meta.timestamp = d.timestamp;
      }
      if (meta.cwd && meta.branch && meta.timestamp) break;
    }
  } catch {
    /* unreadable: leave meta empty; readSession reports it as unmeasured */
  }
  return meta;
}

/**
 * Discover sessions since a date: top-level `<projectsDir>/<project>/*.jsonl`
 * only (`subagents/` is excluded, matching the Stop hook's scope).
 *
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD; older sessions are skipped
 * @param {string} [opts.cwd]         repo root used for the repo filter (unless `repoRoot`; default: git toplevel of process.cwd())
 * @param {string} [opts.repoRoot]    repo root for the repo filter
 * @param {string[]} [opts.worktrees] pre-computed worktrees (default: git worktree list)
 * @param {string} [opts.projectsDir] override of `<CLAUDE_CONFIG_DIR>/projects`
 * @param {object} [opts.stats]       filled with { sessions, skippedNoBranch, skippedOtherRepo, skippedNoCwd }
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function read({ sinceDate, cwd, repoRoot, worktrees, projectsDir, stats } = {}) {
  const st = stats || {};
  st.sessions = 0;
  st.skippedNoBranch = 0;
  st.skippedOtherRepo = 0;
  st.skippedNoCwd = 0;

  // The repo filter is mandatory: never ingest other projects' sessions.
  const root = repoRoot || cwd || repoRootFor(process.cwd());
  const trees = worktrees || listWorktrees(root);
  const dir = projectsDir || path.join(configDir(), 'projects');

  let projects;
  try {
    projects = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return [];
  }

  const records = [];
  for (const project of projects) {
    let files;
    try {
      files = fs.readdirSync(path.join(dir, project.name), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue;
      const file = path.join(dir, project.name, f.name);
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
      if (sinceDate && date < sinceDate) continue;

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

      st.sessions++;
      const sessionRecords = await readSession(file, {
        sessionId: path.basename(f.name, '.jsonl'),
        branch: meta.branch,
        date,
      });
      records.push(...sessionRecords);
    }
  }
  return records;
}

module.exports = { name: 'claude-code', verified: true, detect, readSession, read };
