'use strict';

/**
 * otlp-file.js - generic OTLP/JSON-lines metric-export adapter
 * (ENH-0007 / US-0286).
 *
 * UNVERIFIED: written from the spec's description (no real export was
 * available). Mapping profiles live in `otlp-profiles.js`; `forHarness(h)`
 * builds the adapter for one harness, so a harness is read through exactly one
 * profile and one source (native OR otlp, never both - see index.js).
 *
 * Input: files of OTLP/JSON `ExportMetricsServiceRequest` objects, one per
 * line (`resourceMetrics[].scopeMetrics[].metrics[]`). A metric named in the
 * profile with `sum` (or `gauge`) `dataPoints` carries `attributes`
 * (`[{key, value:{stringValue|intValue|doubleValue}}]`), `timeUnixNano` and
 * `asInt` / `asDouble`. Resource attributes are merged under the data point's.
 *
 * Temporality is handled EXPLICITLY, per point's metric:
 *  - DELTA (1 / `AGGREGATION_TEMPORALITY_DELTA`): each point is an increment and is summed.
 *  - CUMULATIVE (2 / `AGGREGATION_TEMPORALITY_CUMULATIVE`): a running total, so points of one
 *    series (session, model, token type) are ordered by time and DIFFERENCED. The first point
 *    counts in full; a value below its predecessor is a counter reset and counts in full
 *    (the new total since the reset). A `gauge` is treated as a cumulative snapshot (assumed).
 *  - unspecified/missing on a `sum`: the points are skipped and a warning is added, never guessed.
 * A point repeating a series + `timeUnixNano` (overlapping or repeated exports) is skipped.
 *
 * Records: ONE per (session, model) with the session's token totals, `granularity: 'session'`
 * (priced `computed-approx`; the spec says session granularity cannot be long-context tiered).
 * The record is the whole-session total, a cumulative snapshot: incremental ingest compares it
 * with the ledger's current winner, so points before `sinceDate` still count toward their
 * session's total but a session whose FIRST point is before `sinceDate` is not emitted
 * (matches the Claude adapter). Date = UTC date of the session's first point.
 *
 * Series identity is (session, model, token label) only, narrower than OTel's full attribute set,
 * and `startTimeUnixNano` is ignored (a reset is detected only by a value drop). A session that
 * started before `sinceDate` and is still running is not re-emitted.
 * Histogram / exponentialHistogram metrics are skipped with a warning.
 *
 * Repo filter (mandatory): `cwd` and git branch must come from resource / data-point attributes
 * (names in `otlp-profiles.js`, ASSUMED). Sessions without a cwd, outside the repo, or without a
 * branch are skipped and counted (`stats.skippedNoCwd/skippedOtherRepo/skippedNoBranch`).
 *
 * Thinking tokens (profile bucket `thinking`, e.g. Gemini `thought`) are ADDED to output.
 *
 * Source location (ASSUMED; the spec names none): `<otlpDir>/<harness>/*.{jsonl,ndjson,json}`
 * with `otlpDir` = option, else env `PV_OTLP_DIR`, else `~/.plan-visualizer/otlp`; the `files`
 * option replaces discovery.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { PROFILES, CWD_ATTRS, BRANCH_ATTRS } = require('./otlp-profiles');
const { listWorktrees, belongsToRepo, repoRootFor } = require('./repo-filter');

const EXTS = ['.jsonl', '.ndjson', '.json'];
const DELTA = new Set([1, 'AGGREGATION_TEMPORALITY_DELTA', 'DELTA']);
const CUMULATIVE = new Set([2, 'AGGREGATION_TEMPORALITY_CUMULATIVE', 'CUMULATIVE']);

const baseDir = (otlpDir) => otlpDir || process.env.PV_OTLP_DIR || path.join(os.homedir(), '.plan-visualizer', 'otlp');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const todayUtc = () => new Date().toISOString().slice(0, 10);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/** OTLP attribute list (or a plain object) -> plain map. */
function attrMap(list) {
  const out = {};
  if (Array.isArray(list)) {
    for (const a of list) {
      if (!isObj(a) || typeof a.key !== 'string' || !isObj(a.value)) continue;
      const v = a.value;
      const val = v.stringValue ?? v.intValue ?? v.doubleValue ?? v.boolValue;
      if (val !== undefined) out[a.key] = val;
    }
  } else if (isObj(list)) Object.assign(out, list);
  return out;
}
const firstOf = (attrs, keys) => {
  for (const k of keys) if (typeof attrs[k] === 'string' && attrs[k]) return attrs[k];
  return null;
};

function pointValue(p) {
  const raw = p.asInt ?? p.asDouble;
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function nanoToMs(v) {
  try {
    if (v === undefined || v === null || v === '') return null;
    return Number(BigInt(v) / 1000000n);
  } catch {
    return null;
  }
}

function providerOf(profile, model) {
  if (profile.provider) return profile.provider;
  const m = (model || '').toLowerCase();
  if (m.startsWith('claude')) return 'anthropic';
  if (m.startsWith('gpt') || /^o\d/.test(m)) return 'openai';
  if (m.startsWith('gemini')) return 'google';
  if (m.startsWith('grok')) return 'xai';
  return 'unknown';
}

/** Parse one file into raw points. Returns null when unreadable. */
function parseFile(file, profile, ctx, fileIdx) {
  let text;
  try {
    if (!fs.statSync(file).isFile()) return null;
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  let malformed = 0;
  const lines = text.split('\n');
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln].trim();
    if (!line) continue;
    let doc;
    try {
      doc = JSON.parse(line);
    } catch {
      malformed++;
      continue;
    }
    if (!isObj(doc)) continue;
    for (const rm of Array.isArray(doc.resourceMetrics) ? doc.resourceMetrics : []) {
      const resAttrs = attrMap(isObj(rm) && isObj(rm.resource) ? rm.resource.attributes : null);
      for (const sm of isObj(rm) && Array.isArray(rm.scopeMetrics) ? rm.scopeMetrics : []) {
        for (const metric of isObj(sm) && Array.isArray(sm.metrics) ? sm.metrics : []) {
          if (!isObj(metric) || !profile.metrics.includes(metric.name)) continue;
          let temporality;
          let dataPoints;
          if (isObj(metric.sum)) {
            const t = metric.sum.aggregationTemporality;
            temporality = DELTA.has(t) ? 'delta' : CUMULATIVE.has(t) ? 'cumulative' : null;
            dataPoints = metric.sum.dataPoints;
          } else if (isObj(metric.gauge)) {
            temporality = 'cumulative'; // assumed: a gauge of token counts is a running snapshot
            dataPoints = metric.gauge.dataPoints;
          } else {
            if (isObj(metric.histogram) || isObj(metric.exponentialHistogram)) ctx.histograms++;
            continue;
          }
          for (const p of Array.isArray(dataPoints) ? dataPoints : []) {
            if (!isObj(p)) continue;
            if (!temporality) {
              ctx.noTemporality++;
              continue;
            }
            const attrs = { ...resAttrs, ...attrMap(p.attributes) };
            const label = attrs[profile.tokenTypeAttr];
            const bucket = typeof label === 'string' ? profile.tokenTypes[label] : undefined;
            if (!bucket) continue; // other / unlisted token type
            const value = pointValue(p);
            const ms = nanoToMs(p.timeUnixNano);
            if (value === null || ms === null) {
              ctx.invalidPoints++;
              continue;
            }
            const session = firstOf(attrs, profile.sessionAttrs);
            if (!session) {
              ctx.noSession++;
              continue;
            }
            ctx.points.push({
              session,
              model: firstOf(attrs, profile.modelAttrs),
              label,
              bucket,
              temporality,
              value,
              ms,
              timeNs: String(p.timeUnixNano),
              cwd: firstOf(attrs, CWD_ATTRS),
              branch: firstOf(attrs, BRANCH_ATTRS),
              order: fileIdx * 1e9 + ln,
            });
          }
        }
      }
    }
  }
  if (malformed) ctx.warn(`otlp: ${malformed} malformed line(s) in ${file} ignored`);
  return true;
}

/** Fold points into per-(session, model) bucket totals; dedupe and difference across the whole read. */
function aggregate(points) {
  const seen = new Set();
  const uniq = [];
  let duplicates = 0;
  for (const p of points) {
    const key = `${p.session}\u0000${p.model}\u0000${p.label}\u0000${p.timeNs}`;
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    uniq.push(p);
  }
  // Deterministic: time, then file/line order.
  uniq.sort((a, b) => a.ms - b.ms || a.order - b.order);

  const prev = new Map(); // cumulative series -> last value
  const sessions = new Map(); // session -> { cwd, branch, firstMs, models: Map }
  for (const p of uniq) {
    let inc = p.value;
    if (p.temporality === 'cumulative') {
      const sk = `${p.session}\u0000${p.model}\u0000${p.label}`;
      const last = prev.get(sk);
      inc = last === undefined || p.value < last ? p.value : p.value - last; // first point / counter reset: full value
      prev.set(sk, p.value);
    }
    let s = sessions.get(p.session);
    if (!s) {
      s = { cwd: null, branch: null, firstMs: p.ms, models: new Map() };
      sessions.set(p.session, s);
    }
    s.cwd = s.cwd || p.cwd;
    s.branch = s.branch || (p.branch !== 'HEAD' ? p.branch : null);
    const mk = p.model === null ? '' : p.model;
    let t = s.models.get(mk);
    if (!t) {
      t = { model: p.model, input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, thinking: 0 };
      s.models.set(mk, t);
    }
    t[p.bucket] += inc;
  }
  return { sessions, duplicates };
}

function toRecord(profile, harness, sessionId, branch, date, t) {
  const input = profile.inputIncludesCache ? Math.max(0, t.input - t.cacheRead) : t.input;
  return {
    harness,
    sessionId: profile.namespaceSession ? `${harness}:${sessionId}` : sessionId,
    branch,
    provider: providerOf(profile, t.model),
    model: t.model,
    date,
    serviceTier: 'standard',
    granularity: 'session',
    tokens: {
      input,
      cacheWrite5m: t.cacheWrite5m,
      cacheWrite1h: 0,
      cacheRead: t.cacheRead,
      output: t.output + t.thinking, // thinking tokens are billed as output
    },
    reportedCostUsd: null,
    measured: true,
  };
}

const totalOf = (r) => r.tokens.input + r.tokens.cacheRead + r.tokens.cacheWrite5m + r.tokens.output;

function newCtx(warn) {
  return { points: [], histograms: 0, noTemporality: 0, invalidPoints: 0, noSession: 0, warn };
}

function listFiles(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && EXTS.includes(path.extname(e.name)))
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch {
    return [];
  }
}

/** Build the adapter for one harness profile. */
function forHarness(harness) {
  const profile = PROFILES[harness];
  if (!profile) throw new Error(`otlp-file: no mapping profile for "${harness}"`);

  function detect() {
    try {
      return fs.statSync(path.join(baseDir(), harness)).isDirectory();
    } catch {
      return false;
    }
  }

  function finish(ctx, warn) {
    if (ctx.histograms) {
      warn(
        `otlp: ${ctx.histograms} ${harness} metric(s) are histograms (no sum/gauge points) and were skipped; ` +
          'GenAI semconv may export token usage as a Histogram, confirm the real export shape',
      );
    }
    if (ctx.noTemporality) {
      warn(`otlp: ${ctx.noTemporality} ${harness} point(s) with unspecified aggregation temporality skipped`);
    }
    return aggregate(ctx.points);
  }

  /**
   * Read one OTLP file (no repo filter). A missing or unreadable file yields a
   * single `measured: false` record so pricing reports the session as unmeasured.
   * @returns {Promise<object[]>} UsageRecord[]
   */
  async function readSession(file, { sessionId, branch = null, date } = {}) {
    const ctx = newCtx(() => {});
    if (!file || !parseFile(file, profile, ctx, 0)) {
      return [
        {
          harness,
          sessionId,
          branch,
          provider: providerOf(profile, null),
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
    const { sessions } = finish(ctx, () => {});
    const out = [];
    for (const [id, s] of sessions) {
      for (const t of s.models.values()) {
        const rec = toRecord(profile, harness, id, s.branch || branch, date || dayOf(s.firstMs), t);
        if (totalOf(rec) > 0) out.push(rec);
      }
    }
    return out;
  }

  /**
   * @param {object} [opts]
   * @param {string} [opts.sinceDate]  YYYY-MM-DD
   * @param {string} [opts.cwd]        repo root for the repo filter (unless `repoRoot`)
   * @param {string} [opts.repoRoot]
   * @param {string[]} [opts.worktrees]
   * @param {string} [opts.otlpDir]    override of the OTLP base dir (files live in `<otlpDir>/<harness>/`)
   * @param {string[]} [opts.files]    explicit export files (replaces discovery)
   * @param {string[]} [opts.warnings] receives warning messages (also `stats.warnings`)
   * @param {object} [opts.stats]      filled with { sessions, skippedNoBranch, skippedOtherRepo, skippedNoCwd,
   *                                   skippedNoSession, skippedDuplicate, skippedInvalid, warnings }
   * @returns {Promise<object[]>} UsageRecord[]
   */
  async function read({ sinceDate, cwd, repoRoot, worktrees, otlpDir, files, warnings, stats } = {}) {
    const st = stats || {};
    Object.assign(st, {
      sessions: 0,
      skippedNoBranch: 0,
      skippedOtherRepo: 0,
      skippedNoCwd: 0,
      skippedNoSession: 0,
      skippedDuplicate: 0,
      skippedInvalid: 0,
      warnings: [],
    });
    const warn = (msg) => {
      st.warnings.push(msg);
      if (Array.isArray(warnings)) warnings.push(msg);
    };

    const root = repoRoot || cwd || repoRootFor(process.cwd());
    const trees = worktrees || listWorktrees(root);
    const list = Array.isArray(files) ? files : listFiles(path.join(baseDir(otlpDir), harness));

    const ctx = newCtx(warn);
    list.forEach((file, i) => {
      if (!parseFile(file, profile, ctx, i)) warn(`otlp: could not read ${file}; skipped`);
    });
    const { sessions, duplicates } = finish(ctx, warn);
    st.skippedDuplicate = duplicates;
    st.skippedNoSession = ctx.noSession;
    st.skippedInvalid = ctx.invalidPoints;

    const records = [];
    for (const [id, s] of sessions) {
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
      const date = dayOf(s.firstMs);
      if (sinceDate && date < sinceDate) continue;
      st.sessions++;
      for (const t of s.models.values()) {
        const rec = toRecord(profile, harness, id, s.branch, date, t);
        if (totalOf(rec) > 0) records.push(rec);
      }
    }
    return records;
  }

  return { name: harness, verified: false, source: 'otlp', detect, readSession, read };
}

module.exports = { forHarness, PROFILES };
