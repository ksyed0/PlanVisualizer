'use strict';

const { loadRates } = require('./pricing');
const { deduplicateSessions, aggregateDirectCostByBranch } = require('./parse-cost-log');
const { tshirtPoints } = require('./tshirt');
const { isValidDateString, isoWeekFromDateString, quantile } = require('./iso-week');

function computeProjectedCost(estimate, hoursMap, rate) {
  const hours = hoursMap[estimate];
  if (!hours) return 0;
  return hours * rate;
}

// Round to 6 decimals to keep small float-drift out of test totals.
function _r6(n) {
  return parseFloat((n || 0).toFixed(6));
}

// ENH-0005: cacheRead / (input + cacheRead). Input Tokens already folds in
// cache-write at capture time (tools/capture-cost.js), so no separate
// cache-write handling is needed here. Returns null on a zero denominator
// (no real token activity) rather than NaN/0, so callers can render an
// explicit empty state instead of a misleading "0%".
function cacheHitRatio(cacheReadTokens, inputTokens) {
  const denom = (inputTokens || 0) + (cacheReadTokens || 0);
  if (denom <= 0) return null;
  return _r6((cacheReadTokens || 0) / denom);
}

function attributeAICosts(stories, costByBranch) {
  const result = {};
  let totalCost = 0,
    totalInput = 0,
    totalOutput = 0,
    totalCacheRead = 0;

  // BUG-0217: a single branch may be claimed by N stories (e.g. 36 stories share
  // `Branch: develop`). Splitting equally avoids inflating each story's cost by
  // the full branch total.
  const branchClaimCount = {};
  for (const story of stories) {
    if (!story.branch) continue;
    branchClaimCount[story.branch] = (branchClaimCount[story.branch] || 0) + 1;
  }

  // First pass: exact branch-name match, share with siblings.
  let matchedCost = 0;
  for (const story of stories) {
    const match = story.branch ? costByBranch[story.branch] : null;
    if (match) {
      const n = branchClaimCount[story.branch] || 1;
      const inputTokens = Math.round((match.inputTokens || 0) / n);
      const cacheReadTokens = Math.round((match.cacheReadTokens || 0) / n);
      result[story.id] = {
        costUsd: _r6(match.costUsd / n),
        inputTokens,
        outputTokens: Math.round((match.outputTokens || 0) / n),
        cacheReadTokens,
        cacheHitRatio: cacheHitRatio(cacheReadTokens, inputTokens),
        sessions: Math.max(1, Math.round((match.sessions || 0) / n)),
      };
    } else {
      result[story.id] = {
        costUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheHitRatio: null,
        sessions: 0,
      };
    }
    matchedCost += result[story.id].costUsd;
  }

  // _totals includes ALL real branches (est/* branches are estimated bug costs,
  // excluded here so they don't inflate the story-level total).
  for (const [branch, v] of Object.entries(costByBranch)) {
    if (branch.startsWith('est/')) continue;
    totalCost += v.costUsd;
    totalInput += v.inputTokens;
    totalOutput += v.outputTokens;
    totalCacheRead += v.cacheReadTokens || 0;
  }

  // Second pass: distribute unattributed cost (branches that no story claimed)
  // proportionally across all stories so the chart never shows all-zero bars
  // when branches don't follow US-XXXX naming.
  const unattributed = _r6(totalCost - matchedCost);
  if (unattributed > 0 && stories.length > 0) {
    const perStory = unattributed / stories.length;
    for (const story of stories) {
      result[story.id].costUsd = _r6(result[story.id].costUsd + perStory);
    }
  }

  result._totals = {
    costUsd: totalCost,
    inputTokens: totalInput,
    outputTokens: totalOutput,
    cacheReadTokens: totalCacheRead,
    cacheHitRatio: cacheHitRatio(totalCacheRead, totalInput),
  };
  return result;
}

function attributeBugCosts(bugs, costByBranch) {
  const result = {};
  let totalCost = 0,
    totalInput = 0,
    totalOutput = 0,
    totalCacheRead = 0;

  // BUG-0224: many bugs share a single fix branch (e.g. 12 bugs on
  // `bugfix/BUG-0190-0197-ui-fixes`). Without splitting, every bug shows the
  // same full cost, so identical $X values appear across many bug rows. Split
  // the branch cost evenly across the bugs that name it.
  const branchClaimCount = {};
  for (const bug of bugs) {
    if (!bug.fixBranch) continue;
    branchClaimCount[bug.fixBranch] = (branchClaimCount[bug.fixBranch] || 0) + 1;
  }

  for (const bug of bugs) {
    const match = bug.fixBranch ? costByBranch[bug.fixBranch] : null;
    const estimated = bug.estimatedCostUsd || 0;
    if (match) {
      const n = branchClaimCount[bug.fixBranch] || 1;
      const isEstimatedBranch = (bug.fixBranch || '').startsWith('est/');
      const share = _r6(match.costUsd / n);
      const inShare = isEstimatedBranch ? 0 : Math.round((match.inputTokens || 0) / n);
      const outShare = isEstimatedBranch ? 0 : Math.round((match.outputTokens || 0) / n);
      const cacheReadShare = isEstimatedBranch ? 0 : Math.round((match.cacheReadTokens || 0) / n);
      const sessShare = isEstimatedBranch ? 0 : Math.max(1, Math.round((match.sessions || 0) / n));
      result[bug.id] = {
        costUsd: share,
        inputTokens: inShare,
        outputTokens: outShare,
        cacheReadTokens: cacheReadShare,
        cacheHitRatio: cacheHitRatio(cacheReadShare, inShare),
        sessions: sessShare,
        isEstimated: isEstimatedBranch,
      };
      totalCost += share;
      totalInput += inShare;
      totalOutput += outShare;
      totalCacheRead += cacheReadShare;
    } else {
      result[bug.id] = {
        costUsd: estimated,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheHitRatio: null,
        sessions: 0,
        isEstimated: estimated > 0,
      };
      totalCost += estimated;
    }
  }

  result._totals = {
    costUsd: _r6(totalCost),
    inputTokens: totalInput,
    outputTokens: totalOutput,
    cacheReadTokens: totalCacheRead,
    cacheHitRatio: cacheHitRatio(totalCacheRead, totalInput),
  };
  return result;
}

// ENH-0005: per-session cache-hit-ratio trend. Dedupes the Stop hook's
// cumulative per-turn rows down to one (the last/highest) row per session,
// excludes "-est" sessionId rows (pre-hook manual cost estimates with
// fabricated cache-read numbers — see docs/ENHANCEMENTS.md ENH-0005
// pre-work) and any row with zero input+cacheRead (degenerate/seed rows),
// then returns the chronological ratio series plus a rolling average of
// the last `windowSize` sessions (each session weighted equally).
function computeCacheHitSeries(costRows, { windowSize = 14 } = {}) {
  // A mixed-model session has one ledger row per (session, model); sum the
  // deduplicated winners so the session still yields one data point.
  const lastBySession = new Map();
  for (const row of deduplicateSessions((costRows || []).filter((r) => r && r.sessionId))) {
    const cur = lastBySession.get(row.sessionId);
    if (!cur) {
      lastBySession.set(row.sessionId, { ...row });
    } else {
      cur.inputTokens = (cur.inputTokens || 0) + (row.inputTokens || 0);
      cur.cacheReadTokens = (cur.cacheReadTokens || 0) + (row.cacheReadTokens || 0);
    }
  }

  const series = Array.from(lastBySession.values())
    .filter((row) => !String(row.sessionId).endsWith('-est'))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((row) => ({
      date: row.date,
      sessionId: row.sessionId,
      ratio: cacheHitRatio(row.cacheReadTokens, row.inputTokens),
    }))
    .filter((entry) => entry.ratio !== null);

  const windowed = series.slice(-windowSize);
  const rollingAvg = windowed.length ? _r6(windowed.reduce((s, e) => s + e.ratio, 0) / windowed.length) : null;

  return {
    series,
    latest: series.length ? series[series.length - 1].ratio : null,
    rollingAvg,
    windowSize,
    sampleCount: windowed.length,
  };
}

/**
 * Collapse deduplicated (session, model) rows to one entry per session:
 * summed cost, earliest-listed branch, latest date. Rows on `est/` branches are dropped.
 */
function aggregateBySession(costRows) {
  const bySession = new Map();
  for (const row of deduplicateSessions(costRows || [])) {
    const cur = bySession.get(row.sessionId);
    if (!cur) {
      bySession.set(row.sessionId, { date: row.date, branch: row.branch, costUsd: row.costUsd });
    } else {
      cur.costUsd += row.costUsd;
      if (row.date > cur.date) cur.date = row.date;
    }
  }
  return Array.from(bySession.values())
    .filter((s) => !s.branch.startsWith('est/'))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function buildSessionTimeline(costRows) {
  let cum = 0;
  return aggregateBySession(costRows).map((s) => {
    cum = parseFloat((cum + s.costUsd).toFixed(4));
    return { date: s.date, cumCost: cum };
  });
}

function buildCostHistory(costRows) {
  const history = {};
  for (const s of aggregateBySession(costRows)) {
    if (!history[s.branch]) history[s.branch] = [];
    history[s.branch].push({ date: s.date, costUsd: s.costUsd });
  }
  return history;
}

function computeDeltaSpend(timeline) {
  if (!timeline || timeline.length < 2) return null;
  return parseFloat((timeline[timeline.length - 1].cumCost - timeline[timeline.length - 2].cumCost).toFixed(2));
}

/**
 * Per-MTok input/output rates of config.costs.defaultModel (pricing module),
 * used to project the cost of not-yet-started stories. models[id] may be a Rate
 * or a dated Rate[]; pick the entry valid today, else the undated/first one.
 */
function defaultModelTokenRates(config, today = new Date().toISOString().slice(0, 10)) {
  const { models, defaultModel } = loadRates(config);
  const entries = [].concat(models[defaultModel]);
  const rate =
    entries.find((r) => (!r.validFrom || today >= r.validFrom) && (!r.validUntil || today <= r.validUntil)) ||
    entries.find((r) => !r.validUntil) ||
    entries[0];
  return { input: rate.input, output: rate.output };
}

// ---------------------------------------------------------------------------
// ENH-0007 / US-0277: model + harness rollups, token mix, tokenizer multiplier
// ---------------------------------------------------------------------------

const FLAG_BY_SOURCE = {
  'computed-unverified': 'unverified',
  fallback: 'fallback',
  unmeasured: 'unmeasured',
  'computed-approx': 'approximate',
  legacy: 'legacy',
  estimated: 'legacy',
};

function rollupBy(rows, field, rates) {
  const usable = (rows || []).filter((r) => r && !r.malformed);
  const groups = new Map();
  for (const row of deduplicateSessions(usable)) {
    const key = row[field];
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        providers: new Set(),
        costUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        sessionIds: new Set(),
        flags: { unverified: false, fallback: false, unmeasured: false, approximate: false, legacy: false },
      };
      groups.set(key, g);
    }
    g.costUsd += row.costUsd || 0;
    g.inputTokens += row.inputTokens || 0;
    g.outputTokens += row.outputTokens || 0;
    g.cacheReadTokens += row.cacheReadTokens || 0;
    g.sessionIds.add(row.sessionId);
    g.providers.add(row.provider || 'unknown');
    const flag = FLAG_BY_SOURCE[row.costSource];
    if (flag) g.flags[flag] = true;
  }
  const today = new Date().toISOString().slice(0, 10);
  return Array.from(groups.values())
    .map(({ sessionIds, providers, ...g }) => {
      const out = {
        ...g,
        // Several providers in one group: alphabetical first (deterministic).
        provider: Array.from(providers).sort()[0],
        costUsd: _r6(g.costUsd),
        sessions: sessionIds.size,
        cacheHitRatio: cacheHitRatio(g.cacheReadTokens, g.inputTokens),
      };
      if (rates) {
        const rate = pickRate(rates[g.key], today);
        out.tokenizer = (rate && rate.tokenizer) || null;
        // Spec §5: non-Anthropic tokenizers (factor 1) cannot be compared exactly.
        if (out.tokenizer && !out.tokenizer.startsWith('claude-')) out.flags.approximate = true;
      }
      return out;
    })
    .sort((a, b) => b.costUsd - a.costUsd || String(a.key).localeCompare(String(b.key)));
}

/**
 * Per-model rollup of deduplicated, non-malformed rows, sorted by cost desc then key asc.
 * Optional `rates` (= loadRates(config).models) adds `tokenizer` (null when unknown) and
 * sets flags.approximate for non-Anthropic (non `claude-*`) tokenizers.
 */
function rollupCostByModel(rows, rates) {
  return rollupBy(rows, 'model', rates);
}

/** Per-harness rollup (same shape as rollupCostByModel without tokenizer; provider = alphabetically first provider seen, 'unknown' if none). */
function rollupCostByHarness(rows) {
  return rollupBy(rows, 'harness');
}

const DEFAULT_DRIFT_TOLERANCE = 0.1;
const DRIFT_MIN_ABS_USD = 0.05;

/**
 * Per-model drift of computed ledger cost vs harness-reported cost (US-0281, AC-1119).
 * Compares, over deduplicated non-malformed rows whose "<sessionId>|<model>" appears in
 * `reported`, the sum of computed cost with the sum of reported cost. `drifted` requires
 * BOTH |computed - reported| / reported > tolerance (Infinity when reported is 0 and
 * computed > 0) AND an absolute difference > minAbsUsd. Models with no reported
 * session get no entry. `groupBy` is 'model' (default) or 'harness'; the sidecar
 * key stays "<sessionId>|<model>" either way.
 * @returns {Map<string,{computedUsd:number,reportedUsd:number,sessions:number,relDiff:number|null,drifted:boolean}>}
 */
function computeDrift(
  rows,
  reported,
  { tolerance = DEFAULT_DRIFT_TOLERANCE, minAbsUsd = DRIFT_MIN_ABS_USD, groupBy = 'model' } = {},
) {
  const out = new Map();
  if (!reported || typeof reported !== 'object') return out;
  const tol = Number.isFinite(tolerance) && tolerance >= 0 ? tolerance : DEFAULT_DRIFT_TOLERANCE;
  const usable = (rows || []).filter((r) => r && !r.malformed);
  for (const row of deduplicateSessions(usable)) {
    const entry = reported[`${row.sessionId}|${row.model}`];
    if (!entry || !Number.isFinite(entry.reportedCostUsd)) continue;
    const group = groupBy === 'harness' ? row.harness : row.model;
    const cur = out.get(group) || { computedUsd: 0, reportedUsd: 0, sessions: 0 };
    cur.computedUsd += row.costUsd || 0;
    cur.reportedUsd += entry.reportedCostUsd;
    cur.sessions += 1;
    out.set(group, cur);
  }
  for (const [model, d] of out) {
    const computedUsd = _r6(d.computedUsd);
    const reportedUsd = _r6(d.reportedUsd);
    const abs = Math.abs(computedUsd - reportedUsd);
    const rel = reportedUsd > 0 ? abs / reportedUsd : computedUsd > 0 ? Infinity : 0;
    const relDiff = Number.isFinite(rel) ? _r6(rel) : rel; // _r6 keeps float noise at exactly the tolerance from flagging
    out.set(model, {
      computedUsd,
      reportedUsd,
      sessions: d.sessions,
      relDiff: Number.isFinite(relDiff) ? relDiff : null,
      drifted: relDiff > tol && abs > minAbsUsd,
    });
  }
  return out;
}

// Used when there is no measured token activity in the window.
const DEFAULT_TOKEN_MIX = Object.freeze({ input: 0.03, cacheRead: 0.8, output: 0.17 });
// Relative tokens-per-text of each tokenizer family (claude-4 is the reference).
const DEFAULT_TOKENIZER_FACTORS = Object.freeze({ 'claude-4': 1, 'claude-5': 1.3 });

/** Defaults merged with config.costs.tokenizerFactors (finite positive numbers only). */
function resolveTokenizerFactors(config) {
  const over = config && config.costs && config.costs.tokenizerFactors;
  const out = { ...DEFAULT_TOKENIZER_FACTORS };
  if (over && typeof over === 'object' && !Array.isArray(over)) {
    for (const [k, v] of Object.entries(over)) if (Number.isFinite(v) && v > 0) out[k] = v;
  }
  return out;
}

/**
 * Share of tokens by kind over the last `days` days (rows dated within the
 * window, non-malformed, deduplicated). `input` = uncached input + cache writes
 * (the ledger's Input meaning); cache writes are therefore priced at the input
 * rate in the multiplier (an approximation). The window is a UTC date compare,
 * inclusive at both ends: [now-days, now]. Shares sum to 1; DEFAULT_TOKEN_MIX when the
 * window holds no tokens. `now` may be a Date or ISO string.
 */
function tokenMix(rows, opts) {
  return tokenMixWithSource(rows, opts).mix;
}

/** As tokenMix, but returns { mix, source } where source is 'ledger' or 'default' (no usage in window). */
function tokenMixWithSource(rows, { days = 30, now = new Date() } = {}) {
  const nowMs = new Date(now).getTime();
  const cutoff = new Date(nowMs - days * 86400000).toISOString().slice(0, 10);
  const t = { input: 0, cacheRead: 0, output: 0 };
  for (const row of deduplicateSessions((rows || []).filter((r) => r && !r.malformed))) {
    const d = String(row.date).slice(0, 10);
    if (d < cutoff || d > new Date(nowMs).toISOString().slice(0, 10)) continue;
    t.input += row.inputTokens || 0;
    t.cacheRead += row.cacheReadTokens || 0;
    t.output += row.outputTokens || 0;
  }
  const total = t.input + t.cacheRead + t.output;
  if (!(total > 0)) return { mix: { ...DEFAULT_TOKEN_MIX }, source: 'default' };
  return {
    mix: { input: t.input / total, cacheRead: t.cacheRead / total, output: t.output / total },
    source: 'ledger',
  };
}

// Rate valid today for a models[id] entry (Rate | Rate[]), else undated/first.
function pickRate(entry, today) {
  if (!entry) return null;
  const list = [].concat(entry);
  return (
    list.find((r) => (!r.validFrom || today >= r.validFrom) && (!r.validUntil || today <= r.validUntil)) ||
    list.find((r) => !r.validUntil) ||
    list[0] ||
    null
  );
}

/**
 * Mix-weighted cost of `model` relative to `baseline`:
 *   (sum w*rate(model) / sum w*rate(baseline)) * (factor(model) / factor(baseline))
 * over the input / cacheRead / output rates (using only the input rate would
 * misstate cache-heavy workloads). `rates` is a modelId -> Rate | Rate[] map,
 * i.e. `loadRates(config).models`; `factors` defaults to DEFAULT_TOKENIZER_FACTORS
 * (use resolveTokenizerFactors(config) to honour costs.tokenizerFactors); a
 * model's `tokenizer` key selects its factor (unknown/absent = 1). Returns null
 * when a rate is missing or the baseline weighted cost is not positive.
 */
function effectiveCostMultiplier(model, baseline, mix, rates, factors = DEFAULT_TOKENIZER_FACTORS) {
  if (!rates || !mix) return null;
  const today = new Date().toISOString().slice(0, 10);
  const m = pickRate(rates[model], today);
  const b = pickRate(rates[baseline], today);
  if (!m || !b) return null;
  const weighted = (r) =>
    (mix.input || 0) * r.input + (mix.cacheRead || 0) * r.cacheRead + (mix.output || 0) * r.output;
  const wm = weighted(m);
  const wb = weighted(b);
  const factor = (r) => {
    const f = factors && r.tokenizer !== undefined ? factors[r.tokenizer] : undefined;
    return Number.isFinite(f) && f > 0 ? f : 1;
  };
  const out = (wm / wb) * (factor(m) / factor(b));
  return Number.isFinite(out) ? out : null;
}

// US-0290 (ENH-0008): $/story-point for Done stories with real, directly
// attributed cost. `directCostByBranch` is aggregateDirectCostByBranch output
// (never the spread cost from attributeAICosts). Exclusion precedence:
// no-donedate -> no-points -> no-branch -> shared-branch -> no-real-cost.
function computeCostPerPoint(stories, directCostByBranch, config) {
  // Same claim counting as attributeAICosts (BUG-0217): over ALL stories, any status.
  const claims = {};
  for (const s of stories) {
    if (s.branch) claims[s.branch] = (claims[s.branch] || 0) + 1;
  }
  const perStory = [];
  const excluded = [];
  for (const s of stories) {
    if (s.status !== 'Done') continue;
    const reason = (() => {
      if (!isValidDateString(s.doneDate)) return 'no-donedate';
      if (!(tshirtPoints(s.estimate, config) > 0)) return 'no-points';
      if (!s.branch) return 'no-branch';
      if (claims[s.branch] > 1) return 'shared-branch';
      const cost = directCostByBranch && directCostByBranch[s.branch];
      if (!cost || !(cost.costUsd > 0)) return 'no-real-cost';
      return null;
    })();
    if (reason) {
      excluded.push({ storyId: s.id, reason });
      continue;
    }
    const points = tshirtPoints(s.estimate, config);
    const costUsd = directCostByBranch[s.branch].costUsd;
    perStory.push({
      storyId: s.id,
      epicId: s.epicId,
      doneDate: s.doneDate,
      points,
      costUsd,
      costPerPoint: _r6(costUsd / points),
    });
  }
  return { perStory, excluded };
}

// US-0291: weekly median and interquartile band of costPerPoint, bucketed by
// ISO week of doneDate. Weeks with n < 3 are lowSample (no band is drawn).
function costPerPointByWeek(perStory) {
  const byWeek = new Map();
  for (const s of perStory) {
    const week = isoWeekFromDateString(s.doneDate);
    if (!week || !Number.isFinite(s.costPerPoint)) continue;
    if (!byWeek.has(week)) byWeek.set(week, []);
    byWeek.get(week).push(s.costPerPoint);
  }
  const weeks = Array.from(byWeek.keys())
    .sort()
    .map((week) => {
      const v = byWeek.get(week).sort((a, b) => a - b);
      return {
        week,
        n: v.length,
        median: _r6(quantile(v, 0.5)),
        p25: _r6(quantile(v, 0.25)),
        p75: _r6(quantile(v, 0.75)),
        lowSample: v.length < 3,
      };
    });
  return { weeks, plottedWeeks: weeks.filter((w) => !w.lowSample).length };
}

// US-0291: per-epic $/point = sum(cost)/sum(points) over qualifying stories
// (not a mean of ratios). null below 3 qualifying stories or zero points.
// trend compares with the previous (by latest doneDate) epic that has a value;
// flat within +/-10%.
function costPerPointByEpic(perStory, epics) {
  const rows = [];
  for (const epic of epics || []) {
    const mine = perStory.filter((s) => s.epicId === epic.id);
    if (mine.length === 0) continue;
    const cost = mine.reduce((a, s) => a + s.costUsd, 0);
    const points = mine.reduce((a, s) => a + s.points, 0);
    const avg = mine.length >= 3 && points > 0 ? _r6(cost / points) : null;
    const dates = mine.map((s) => s.doneDate).filter(Boolean);
    rows.push({
      epicId: epic.id,
      title: epic.title,
      qualifying: mine.length,
      avgCostPerPoint: avg,
      latestDoneDate: dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null,
      trend: null,
    });
  }
  rows.sort((a, b) => {
    if (a.latestDoneDate === b.latestDoneDate) return 0;
    if (a.latestDoneDate === null) return 1;
    if (b.latestDoneDate === null) return -1;
    return a.latestDoneDate < b.latestDoneDate ? -1 : 1;
  });
  let prev = null;
  for (const row of rows) {
    if (row.avgCostPerPoint === null) continue;
    if (prev !== null) {
      const ratio = row.avgCostPerPoint / prev;
      row.trend = Math.abs(ratio - 1) <= 0.1 ? 'flat' : ratio > 1 ? 'up' : 'down';
    }
    prev = row.avgCostPerPoint;
  }
  return rows;
}

const EXCLUSION_REASONS = ['no-donedate', 'no-points', 'no-branch', 'shared-branch', 'no-real-cost'];

// US-0291: everything the Costs tab needs for the $/point trend. Reads only
// the plan, the live ledger rows and config (never snapshots/.history).
function buildCostPerPoint({ stories = [], epics = [], costRows = [], config = {} } = {}) {
  const direct = aggregateDirectCostByBranch(costRows);
  const { perStory, excluded } = computeCostPerPoint(stories, direct, config);
  const { weeks, plottedWeeks } = costPerPointByWeek(perStory);
  const excludedByReason = Object.fromEntries(EXCLUSION_REASONS.map((r) => [r, 0]));
  for (const e of excluded) excludedByReason[e.reason] += 1;
  return {
    perStory,
    excluded,
    weeks,
    plottedWeeks,
    epics: costPerPointByEpic(perStory, epics),
    totals: {
      done: stories.filter((s) => s.status === 'Done').length,
      plotted: perStory.length,
      excludedByReason,
    },
  };
}

module.exports = {
  buildCostPerPoint,
  costPerPointByEpic,
  isValidDateString,
  computeCostPerPoint,
  costPerPointByWeek,
  aggregateBySession,
  buildSessionTimeline,
  buildCostHistory,
  computeDeltaSpend,
  defaultModelTokenRates,
  computeProjectedCost,
  attributeAICosts,
  attributeBugCosts,
  cacheHitRatio,
  computeCacheHitSeries,
  rollupCostByModel,
  rollupCostByHarness,
  computeDrift,
  DEFAULT_DRIFT_TOLERANCE,
  tokenMix,
  tokenMixWithSource,
  effectiveCostMultiplier,
  resolveTokenizerFactors,
  DEFAULT_TOKEN_MIX,
  DEFAULT_TOKENIZER_FACTORS,
};
