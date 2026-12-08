'use strict';

/**
 * factory.js - usage adapter for Factory Droid sessions (ENH-0007 / US-0285).
 *
 * UNVERIFIED: written from the spec's one-line description (no real sample was
 * available); every field name and location below is an assumption until a
 * real `~/.factory/sessions/<uuid>.settings.json` confirms it.
 *
 * Source: `~/.factory/sessions/<uuid>.settings.json`, one flat directory, one
 * file per session. The spec says each holds ONE RUNNING token total for the
 * session, so every record is `granularity: 'session'` (priced
 * `computed-approx`). The spec names no env override, so the only override is
 * the `sessionsDir` option. Assumed document shape:
 *   { sessionId, cwd, gitBranch, model, provider, startedAt,
 *     parentSessionId,
 *     tokenUsage: { inputTokens, outputTokens, cacheCreationTokens, cacheReadTokens } }
 * (aliases: id, branch/git_branch, workingDirectory, started_at/created_at/
 * createdAt/startTime, parent_session_id, usage/token_usage, snake_case token
 * names). `cwd` and the branch are NOT known to live in settings.json; if the
 * real file lacks them every session is skipped (counted in `stats`) rather
 * than guessed.
 *
 * Normalisation (assumptions): `inputTokens` is uncached-only (Anthropic style)
 * and cache buckets are reported separately; cache creation maps to the 5m
 * write bucket; any thinking/reasoning tokens are assumed a subset of
 * `outputTokens` and are not added again.
 *
 * Provider: an explicit `provider` field, else derived from the model id
 * (claude -> anthropic, gpt/o<digit> -> openai, gemini -> google, grok -> xai),
 * else `unknown`. Factory itself is a harness, not a model provider.
 *
 * Credits are not USD: Factory bills in service credits, so `reportedCostUsd`
 * is ALWAYS null. No credits / cost field is ever read.
 *
 * Running totals: a settings.json is a snapshot of cumulative totals, so the
 * record IS the totals (never a sum of snapshots). If one session id appears
 * in two files the larger total wins (ties: the lexicographically first
 * file). A resumed/forked session is ASSUMED to carry its parent's totals
 * (marker `parentSessionId`, unverified): the parent's own totals are
 * subtracted, never below zero per bucket. Caveat: it is the parent's FINAL
 * totals, not its totals at fork time, so a parent that kept running after the
 * fork undercounts the fork (floored at 0). Every parsed file seeds that
 * parent lookup, including sessions before `sinceDate`, in other repos or
 * without a branch, which are never emitted.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

const SUFFIX = '.settings.json';
const sessionsRoot = () => path.join(os.homedir(), '.factory', 'sessions');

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

/** Normalise a token-usage object to the canonical buckets; null when it is not an object. */
function normUsage(u) {
  if (!isObj(u)) return null;
  return {
    input: pick(u, 'inputTokens', 'input_tokens'),
    cacheRead: pick(u, 'cacheReadTokens', 'cache_read_tokens', 'cache_read_input_tokens'),
    cacheWrite5m: pick(u, 'cacheCreationTokens', 'cacheWriteTokens', 'cache_creation_input_tokens'),
    output: pick(u, 'outputTokens', 'output_tokens'),
  };
}
const usageOf = (doc) => normUsage(doc.tokenUsage ?? doc.token_usage ?? doc.usage);
const total = (u) => u.input + u.cacheRead + u.cacheWrite5m + u.output;
const minus = (a, b) => ({
  input: Math.max(0, a.input - b.input),
  cacheRead: Math.max(0, a.cacheRead - b.cacheRead),
  cacheWrite5m: Math.max(0, a.cacheWrite5m - b.cacheWrite5m),
  output: Math.max(0, a.output - b.output),
});

function providerOf(doc, model) {
  const explicit = str(doc.provider);
  if (explicit) return explicit;
  const m = (model || '').toLowerCase();
  if (m.startsWith('claude')) return 'anthropic';
  if (m.startsWith('gpt') || /^o\d/.test(m)) return 'openai';
  if (m.startsWith('gemini')) return 'google';
  if (m.startsWith('grok')) return 'xai';
  return 'unknown';
}

function readJson(file) {
  try {
    if (!fs.statSync(file).isFile()) return undefined;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined; // missing / unreadable / malformed
  }
}

function startMs(doc) {
  for (const v of [doc.startedAt, doc.started_at, doc.createdAt, doc.created_at, doc.startTime]) {
    if (Number.isFinite(v)) return Math.abs(v) < 1e11 ? v * 1000 : v; // < 1e11: epoch seconds
    const t = typeof v === 'string' ? Date.parse(v) : NaN;
    if (Number.isFinite(t)) return t;
  }
  return null;
}

const zeroTokens = { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 };

function toRecord(doc, usage, { sessionId, branch, date }) {
  const model = str(doc.model);
  return {
    harness: 'factory',
    sessionId,
    branch,
    provider: providerOf(doc, model),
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
    reportedCostUsd: null, // Factory credits are not USD
    measured: true,
  };
}

/**
 * Read one `<uuid>.settings.json`. A missing, unreadable or non-object file
 * yields a single `measured: false` record so pricing reports the session as
 * unmeasured; an object without any tokens yields no records.
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function readSession(file, { sessionId, branch = null, date } = {}) {
  const doc = file ? readJson(file) : undefined;
  if (!isObj(doc)) {
    return [
      {
        harness: 'factory',
        sessionId,
        branch,
        provider: 'unknown',
        date: date || todayUtc(),
        model: null,
        serviceTier: 'standard',
        granularity: 'session',
        tokens: { ...zeroTokens },
        reportedCostUsd: null,
        measured: false,
      },
    ];
  }
  const usage = usageOf(doc);
  if (!usage || total(usage) === 0) return [];
  return [toRecord(doc, usage, { sessionId, branch, date: date || todayUtc() })];
}

/**
 * @param {object} [opts]
 * @param {string} [opts.sinceDate]   YYYY-MM-DD
 * @param {string} [opts.cwd]         repo root for the repo filter (unless `repoRoot`)
 * @param {string} [opts.repoRoot]
 * @param {string[]} [opts.worktrees]
 * @param {string} [opts.sessionsDir] override of `~/.factory/sessions`
 * @param {string[]} [opts.warnings]  receives warning messages (also `stats.warnings`)
 * @param {object} [opts.stats]       filled with { sessions, skippedNoBranch, skippedOtherRepo, skippedNoCwd, warnings }
 * @returns {Promise<object[]>} UsageRecord[]
 */
async function read({ sinceDate, cwd, repoRoot, worktrees, sessionsDir, warnings, stats } = {}) {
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
  const dir = sessionsDir || sessionsRoot();

  let names;
  try {
    names = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(SUFFIX))
      .map((e) => e.name)
      .sort();
  } catch {
    names = [];
  }

  // One entry per session id: the largest running total wins (files are sorted, so ties keep the first).
  const byId = new Map();
  for (const name of names) {
    const file = path.join(dir, name);
    const doc = readJson(file);
    if (!isObj(doc)) {
      warn(`factory: could not parse ${file}; skipped`);
      continue;
    }
    const id = str(doc.sessionId) || str(doc.id) || name.slice(0, -SUFFIX.length);
    const usage = usageOf(doc);
    const size = usage ? total(usage) : 0;
    const prev = byId.get(id);
    if (prev && prev.size >= size) continue;
    let date;
    const start = startMs(doc);
    if (start !== null) date = dayOf(start);
    if (!date) {
      try {
        date = fs.statSync(file).mtime.toISOString().slice(0, 10);
      } catch {
        date = todayUtc();
      }
    }
    byId.set(id, {
      id,
      doc,
      usage,
      size,
      date,
      cwd: str(doc.cwd) || str(doc.workingDirectory),
      branch: [doc.gitBranch, doc.git_branch, doc.branch].map(str).find((b) => b && b !== 'HEAD') || null,
    });
  }

  const records = [];
  for (const s of byId.values()) {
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
    if (sinceDate && s.date < sinceDate) continue; // still seeds the parent lookup below
    st.sessions++;
    if (!s.usage) continue;
    const parentId = str(s.doc.parentSessionId) || str(s.doc.parent_session_id);
    const parent = parentId && parentId !== s.id ? byId.get(parentId) : null;
    const usage = parent && parent.usage ? minus(s.usage, parent.usage) : s.usage;
    if (total(usage) === 0) continue;
    records.push(toRecord(s.doc, usage, { sessionId: `factory:${s.id}`, branch: s.branch, date: s.date }));
  }
  return records;
}

module.exports = { name: 'factory', verified: false, detect, readSession, read };
