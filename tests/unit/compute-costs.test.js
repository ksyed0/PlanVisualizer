'use strict';
const {
  computeProjectedCost,
  attributeAICosts,
  attributeBugCosts,
  computeCostPerPoint,
  costPerPointByWeek,
  costPerPointByEpic,
  buildCostPerPoint,
  cacheHitRatio,
  computeCacheHitSeries,
  rollupCostByModel,
  rollupCostByHarness,
  tokenMix,
  effectiveCostMultiplier,
  DEFAULT_TOKEN_MIX,
  DEFAULT_TOKENIZER_FACTORS,
  resolveTokenizerFactors,
} = require('../../tools/lib/compute-costs');

const HOURS = { S: 4, M: 8, L: 16, XL: 32 };
const RATE = 100;

describe('computeProjectedCost', () => {
  it('S = $400', () => expect(computeProjectedCost('S', HOURS, RATE)).toBe(400));
  it('M = $800', () => expect(computeProjectedCost('M', HOURS, RATE)).toBe(800));
  it('L = $1600', () => expect(computeProjectedCost('L', HOURS, RATE)).toBe(1600));
  it('XL = $3200', () => expect(computeProjectedCost('XL', HOURS, RATE)).toBe(3200));
  it('unknown size returns 0', () => expect(computeProjectedCost('XXL', HOURS, RATE)).toBe(0));
  it('empty estimate returns 0', () => expect(computeProjectedCost('', HOURS, RATE)).toBe(0));
});

describe('attributeAICosts', () => {
  const stories = [
    { id: 'US-0001', branch: 'feature/US-0001-open-file' },
    { id: 'US-0002', branch: '' },
  ];
  const costByBranch = {
    'feature/US-0001-open-file': { costUsd: 0.47, inputTokens: 50000, outputTokens: 14000, sessions: 2 },
    main: { costUsd: 0.42, inputTokens: 45000, outputTokens: 12000, sessions: 1 },
  };

  it('attributes cost to matching story by branch', () => {
    const result = attributeAICosts(stories, costByBranch);
    expect(result['US-0001'].costUsd).toBeCloseTo(0.68);
  });

  it('story with no branch gets share of unattributed cost', () => {
    const result = attributeAICosts(stories, costByBranch);
    expect(result['US-0002'].costUsd).toBeCloseTo(0.21);
  });

  it('returns totalAiCost across all branches', () => {
    const result = attributeAICosts(stories, costByBranch);
    expect(result._totals.costUsd).toBeCloseTo(0.89);
  });
});

describe('attributeBugCosts', () => {
  const bugs = [
    { id: 'BUG-0001', fixBranch: 'bugfix/BUG-0001-crash' },
    { id: 'BUG-0002', fixBranch: '' },
    { id: 'BUG-0003', fixBranch: 'bugfix/BUG-0003-no-match' },
  ];
  const costByBranch = {
    'bugfix/BUG-0001-crash': { costUsd: 0.25, inputTokens: 30000, outputTokens: 8000, sessions: 3 },
    main: { costUsd: 0.1, inputTokens: 10000, outputTokens: 3000, sessions: 1 },
  };

  it('attributes cost to bug by fixBranch', () => {
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result['BUG-0001'].costUsd).toBeCloseTo(0.25);
    expect(result['BUG-0001'].inputTokens).toBe(30000);
    expect(result['BUG-0001'].outputTokens).toBe(8000);
    expect(result['BUG-0001'].sessions).toBe(3);
    expect(result['BUG-0001'].isEstimated).toBe(false);
  });

  it('returns zero cost for bug with no fixBranch', () => {
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result['BUG-0002'].costUsd).toBe(0);
    expect(result['BUG-0002'].inputTokens).toBe(0);
    expect(result['BUG-0002'].outputTokens).toBe(0);
    expect(result['BUG-0002'].sessions).toBe(0);
    expect(result['BUG-0002'].isEstimated).toBe(false);
  });

  it('returns zero cost for bug whose fixBranch is not in costByBranch', () => {
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result['BUG-0003'].costUsd).toBe(0);
    expect(result['BUG-0003'].sessions).toBe(0);
  });

  it('returns _totals summing only matched bug branches', () => {
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result._totals.costUsd).toBeCloseTo(0.25);
    expect(result._totals.inputTokens).toBe(30000);
    expect(result._totals.outputTokens).toBe(8000);
  });

  it('handles empty bugs array', () => {
    const result = attributeBugCosts([], costByBranch);
    expect(result._totals).toEqual({
      costUsd: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheHitRatio: null,
    });
  });

  it('uses estimatedCostUsd fallback when branch has no cost log entry', () => {
    const bugsWithEstimate = [{ id: 'BUG-0003', fixBranch: 'bugfix/BUG-0003-no-match', estimatedCostUsd: 0.3 }];
    const result = attributeBugCosts(bugsWithEstimate, costByBranch);
    expect(result['BUG-0003'].costUsd).toBeCloseTo(0.3);
    expect(result['BUG-0003'].isEstimated).toBe(true);
    expect(result._totals.costUsd).toBeCloseTo(0.3);
  });

  it('does not set isEstimated when estimatedCostUsd is 0', () => {
    const bugsNoEstimate = [{ id: 'BUG-0004', fixBranch: 'bugfix/BUG-0004-no-match' }];
    const result = attributeBugCosts(bugsNoEstimate, costByBranch);
    expect(result['BUG-0004'].isEstimated).toBe(false);
    expect(result['BUG-0004'].costUsd).toBe(0);
  });

  // BUG-0224: bugs sharing a fix branch must split the branch cost, not duplicate it.
  it('splits branch cost equally across bugs sharing the same fixBranch', () => {
    const sharedBugs = [
      { id: 'BUG-1001', fixBranch: 'bugfix/BUG-1001-1002-shared' },
      { id: 'BUG-1002', fixBranch: 'bugfix/BUG-1001-1002-shared' },
      { id: 'BUG-1003', fixBranch: 'bugfix/BUG-1001-1002-shared' },
      { id: 'BUG-1004', fixBranch: 'bugfix/BUG-1001-1002-shared' },
    ];
    const sharedByBranch = {
      'bugfix/BUG-1001-1002-shared': { costUsd: 4.0, inputTokens: 100000, outputTokens: 20000, sessions: 4 },
    };
    const result = attributeBugCosts(sharedBugs, sharedByBranch);
    expect(result['BUG-1001'].costUsd).toBeCloseTo(1.0);
    expect(result['BUG-1002'].costUsd).toBeCloseTo(1.0);
    expect(result['BUG-1003'].costUsd).toBeCloseTo(1.0);
    expect(result['BUG-1004'].costUsd).toBeCloseTo(1.0);
    // _totals must equal branch total exactly (no double-counting).
    expect(result._totals.costUsd).toBeCloseTo(4.0);
    // Tokens & sessions are also split.
    expect(result['BUG-1001'].inputTokens).toBe(25000);
    expect(result['BUG-1001'].outputTokens).toBe(5000);
    expect(result['BUG-1001'].sessions).toBe(1);
  });

  it('does not divide cost when only one bug claims a branch', () => {
    const oneBug = [{ id: 'BUG-2001', fixBranch: 'bugfix/BUG-2001-solo' }];
    const byBranch = {
      'bugfix/BUG-2001-solo': { costUsd: 3.0, inputTokens: 30000, outputTokens: 9000, sessions: 2 },
    };
    const result = attributeBugCosts(oneBug, byBranch);
    expect(result['BUG-2001'].costUsd).toBeCloseTo(3.0);
    expect(result['BUG-2001'].inputTokens).toBe(30000);
    expect(result['BUG-2001'].outputTokens).toBe(9000);
    expect(result['BUG-2001'].sessions).toBe(2);
  });
});

// BUG-0217: stories sharing a branch (e.g. multiple stories that all merged via develop)
// must split that branch's cost so a single $X cost is not double-counted across N stories.
describe('attributeAICosts — multi-story branch sharing (BUG-0217)', () => {
  it('splits a shared branch cost equally across all stories that claim it', () => {
    const stories = [
      { id: 'US-1001', branch: 'develop' },
      { id: 'US-1002', branch: 'develop' },
      { id: 'US-1003', branch: 'develop' },
      { id: 'US-1004', branch: 'develop' },
    ];
    const costByBranch = {
      develop: { costUsd: 4.0, inputTokens: 80000, outputTokens: 16000, sessions: 4 },
    };
    const result = attributeAICosts(stories, costByBranch);
    expect(result['US-1001'].costUsd).toBeCloseTo(1.0);
    expect(result['US-1002'].costUsd).toBeCloseTo(1.0);
    expect(result['US-1003'].costUsd).toBeCloseTo(1.0);
    expect(result['US-1004'].costUsd).toBeCloseTo(1.0);
    // _totals == branch total (no inflation).
    expect(result._totals.costUsd).toBeCloseTo(4.0);
  });

  it('keeps full branch cost on a story that uniquely claims it', () => {
    const stories = [
      { id: 'US-2001', branch: 'feature/US-2001-solo' },
      { id: 'US-2002', branch: 'feature/US-2002-other' },
    ];
    const costByBranch = {
      'feature/US-2001-solo': { costUsd: 2.0, inputTokens: 50000, outputTokens: 12000, sessions: 1 },
      'feature/US-2002-other': { costUsd: 1.5, inputTokens: 30000, outputTokens: 8000, sessions: 1 },
    };
    const result = attributeAICosts(stories, costByBranch);
    expect(result['US-2001'].costUsd).toBeCloseTo(2.0);
    expect(result['US-2002'].costUsd).toBeCloseTo(1.5);
    expect(result._totals.costUsd).toBeCloseTo(3.5);
  });

  it('still distributes truly-unattributed cost across all stories', () => {
    // Branch "main" is in cost log but no story claims it.
    const stories = [
      { id: 'US-3001', branch: 'feature/US-3001' },
      { id: 'US-3002', branch: 'feature/US-3002' },
    ];
    const costByBranch = {
      'feature/US-3001': { costUsd: 1.0, inputTokens: 10000, outputTokens: 2000, sessions: 1 },
      'feature/US-3002': { costUsd: 1.0, inputTokens: 10000, outputTokens: 2000, sessions: 1 },
      main: { costUsd: 0.4, inputTokens: 5000, outputTokens: 1000, sessions: 1 },
    };
    const result = attributeAICosts(stories, costByBranch);
    // Each story gets its own $1.00 + $0.20 share of orphan main cost.
    expect(result['US-3001'].costUsd).toBeCloseTo(1.2);
    expect(result['US-3002'].costUsd).toBeCloseTo(1.2);
    expect(result._totals.costUsd).toBeCloseTo(2.4);
  });
});

describe('cacheHitRatio (ENH-0005)', () => {
  it('computes cacheRead / (input + cacheRead)', () => {
    expect(cacheHitRatio(70, 30)).toBeCloseTo(0.7);
  });

  it('returns null when both inputs are zero', () => {
    expect(cacheHitRatio(0, 0)).toBeNull();
  });

  it('returns null when inputs are missing', () => {
    expect(cacheHitRatio(undefined, undefined)).toBeNull();
  });

  it('returns 1 when input is zero but cacheRead is positive', () => {
    expect(cacheHitRatio(100, 0)).toBe(1);
  });
});

describe('attributeAICosts — cacheHitRatio (ENH-0005)', () => {
  it('attaches per-story cacheHitRatio derived from the branch aggregate', () => {
    const stories = [{ id: 'US-0001', branch: 'feature/US-0001-open-file' }];
    const costByBranch = {
      'feature/US-0001-open-file': {
        costUsd: 0.47,
        inputTokens: 30000,
        outputTokens: 14000,
        cacheReadTokens: 70000,
        sessions: 2,
      },
    };
    const result = attributeAICosts(stories, costByBranch);
    expect(result['US-0001'].cacheReadTokens).toBe(70000);
    expect(result['US-0001'].cacheHitRatio).toBeCloseTo(0.7);
    expect(result._totals.cacheHitRatio).toBeCloseTo(0.7);
  });

  it('returns null cacheHitRatio for an unmatched story', () => {
    const stories = [{ id: 'US-0002', branch: '' }];
    const result = attributeAICosts(stories, {});
    expect(result['US-0002'].cacheHitRatio).toBeNull();
  });
});

describe('attributeBugCosts — cacheHitRatio (ENH-0005)', () => {
  it('attaches per-bug cacheHitRatio derived from the branch aggregate', () => {
    const bugs = [{ id: 'BUG-0001', fixBranch: 'bugfix/BUG-0001-crash' }];
    const costByBranch = {
      'bugfix/BUG-0001-crash': {
        costUsd: 0.25,
        inputTokens: 20000,
        outputTokens: 8000,
        cacheReadTokens: 80000,
        sessions: 3,
      },
    };
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result['BUG-0001'].cacheReadTokens).toBe(80000);
    expect(result['BUG-0001'].cacheHitRatio).toBeCloseTo(0.8);
  });

  it('zeroes cacheReadTokens and cacheHitRatio for an estimated branch', () => {
    const bugs = [{ id: 'BUG-9001', fixBranch: 'est/BUG-9001' }];
    const costByBranch = {
      'est/BUG-9001': { costUsd: 0.1, inputTokens: 1000, outputTokens: 100, cacheReadTokens: 9000, sessions: 1 },
    };
    const result = attributeBugCosts(bugs, costByBranch);
    expect(result['BUG-9001'].cacheReadTokens).toBe(0);
    expect(result['BUG-9001'].cacheHitRatio).toBeNull();
    expect(result['BUG-9001'].isEstimated).toBe(true);
  });
});

describe('computeCacheHitSeries (ENH-0005)', () => {
  const rows = [
    { date: '2026-06-01', sessionId: 's1', inputTokens: 100, cacheReadTokens: 100 }, // 0.5
    { date: '2026-06-02', sessionId: 's2', inputTokens: 25, cacheReadTokens: 75 }, // 0.75
    { date: '2026-06-03', sessionId: 's3', inputTokens: 50, cacheReadTokens: 50 }, // 0.5
  ];

  it('returns a chronological series with one ratio per session', () => {
    const result = computeCacheHitSeries(rows);
    expect(result.series.map((r) => r.sessionId)).toEqual(['s1', 's2', 's3']);
    expect(result.series[1].ratio).toBeCloseTo(0.75);
  });

  it('computes rollingAvg as the simple mean of per-session ratios within the window', () => {
    const result = computeCacheHitSeries(rows, { windowSize: 14 });
    expect(result.rollingAvg).toBeCloseTo((0.5 + 0.75 + 0.5) / 3);
    expect(result.sampleCount).toBe(3);
  });

  it('latest is the most recent session ratio', () => {
    expect(computeCacheHitSeries(rows).latest).toBeCloseTo(0.5);
  });

  it('windowSize smaller than sample count only averages the most recent N', () => {
    const result = computeCacheHitSeries(rows, { windowSize: 2 });
    expect(result.sampleCount).toBe(2);
    expect(result.rollingAvg).toBeCloseTo((0.75 + 0.5) / 2);
  });

  it('excludes "-est" sessionId rows from the series', () => {
    const withEst = rows.concat([
      { date: '2026-03-09', sessionId: 'sess_0001-est', inputTokens: 90000, cacheReadTokens: 45000 },
    ]);
    const result = computeCacheHitSeries(withEst);
    expect(result.series.map((r) => r.sessionId)).not.toContain('sess_0001-est');
  });

  it('excludes rows with zero input and zero cacheRead (no NaN in series)', () => {
    const withZero = rows.concat([{ date: '2026-06-04', sessionId: 's4', inputTokens: 0, cacheReadTokens: 0 }]);
    const result = computeCacheHitSeries(withZero);
    expect(result.series.map((r) => r.sessionId)).not.toContain('s4');
  });

  it('dedupes a session to its last row (highest cumulative totals)', () => {
    const cumulative = [
      { date: '2026-06-05', sessionId: 's5', inputTokens: 100, cacheReadTokens: 100 }, // 0.5
      { date: '2026-06-05', sessionId: 's5', inputTokens: 100, cacheReadTokens: 300 }, // 0.75, last wins
    ];
    const result = computeCacheHitSeries(cumulative);
    expect(result.series).toHaveLength(1);
    expect(result.series[0].ratio).toBeCloseTo(0.75);
  });

  it('returns nulls and empty series for no input', () => {
    const result = computeCacheHitSeries([]);
    expect(result.series).toEqual([]);
    expect(result.latest).toBeNull();
    expect(result.rollingAvg).toBeNull();
    expect(result.sampleCount).toBe(0);
  });

  it('defaults windowSize to 14', () => {
    expect(computeCacheHitSeries([]).windowSize).toBe(14);
  });
});

describe('per-model rows per session (US-0276)', () => {
  const {
    buildSessionTimeline,
    buildCostHistory,
    computeDeltaSpend,
    defaultModelTokenRates,
  } = require('../../tools/lib/compute-costs');
  const row = (o) => ({
    date: '2026-12-01',
    sessionId: 's1',
    branch: 'feature/a',
    inputTokens: 100,
    outputTokens: 10,
    cacheReadTokens: 100,
    costUsd: 1,
    model: 'm1',
    provider: 'anthropic',
    harness: 'claude-code',
    costSource: 'computed',
    ...o,
  });
  const twoModel = [row({}), row({ model: 'm2', inputTokens: 300, cacheReadTokens: 100, costUsd: 2 })];

  it('computeCacheHitSeries sums per-model rows into one point per session', () => {
    const r = computeCacheHitSeries(twoModel);
    expect(r.series).toHaveLength(1);
    // cacheRead 200 / (input 400 + cacheRead 200)
    expect(r.series[0].ratio).toBeCloseTo(200 / 600);
  });

  it('computeCacheHitSeries still excludes -est sessions and keeps last-row-wins per model', () => {
    const r = computeCacheHitSeries([
      row({ sessionId: 'x-est' }),
      row({ inputTokens: 50, cacheReadTokens: 50 }),
      row({ inputTokens: 100, cacheReadTokens: 300 }),
    ]);
    expect(r.series.map((e) => e.sessionId)).toEqual(['s1']);
    expect(r.series[0].ratio).toBeCloseTo(0.75);
  });

  it('computeCacheHitSeries drops a legacy snapshot subsumed by a measured new-format row', () => {
    const r = computeCacheHitSeries([
      row({ model: 'unknown (legacy)', costSource: 'legacy', inputTokens: 10, cacheReadTokens: 10 }),
      row({ inputTokens: 100, cacheReadTokens: 100 }),
    ]);
    expect(r.series[0].ratio).toBeCloseTo(0.5);
  });

  it('computeCacheHitSeries keeps measured tokens when a later unmeasured $0 row follows (same session+model)', () => {
    const r = computeCacheHitSeries([
      row({ inputTokens: 100, cacheReadTokens: 300 }),
      row({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0, costSource: 'unmeasured' }),
    ]);
    expect(r.series).toHaveLength(1);
    expect(r.series[0].ratio).toBeCloseTo(0.75);
  });

  it('aggregateBySession takes the first-listed branch and the latest date when a session switches branches', () => {
    const { aggregateBySession } = require('../../tools/lib/compute-costs');
    const out = aggregateBySession([
      row({ branch: 'feature/first', date: '2026-12-01', costUsd: 1 }),
      row({ model: 'm2', branch: 'feature/second', date: '2026-12-03', costUsd: 2 }),
    ]);
    expect(out).toEqual([{ date: '2026-12-03', branch: 'feature/first', costUsd: 3 }]);
  });

  it('timeline/history/delta emit one entry per session with summed cost', () => {
    const rows = twoModel.concat([row({ sessionId: 's2', date: '2026-12-02', costUsd: 4 })]);
    const tl = buildSessionTimeline(rows);
    expect(tl).toEqual([
      { date: '2026-12-01', cumCost: 3 },
      { date: '2026-12-02', cumCost: 7 },
    ]);
    expect(buildCostHistory(rows)).toEqual({
      'feature/a': [
        { date: '2026-12-01', costUsd: 3 },
        { date: '2026-12-02', costUsd: 4 },
      ],
    });
    expect(computeDeltaSpend(tl)).toBe(4);
  });

  it('single-model sessions behave as before; est/ branches excluded; delta null under 2 sessions', () => {
    const rows = [
      row({ sessionId: 'a', date: '2026-12-02', costUsd: 2 }),
      row({ sessionId: 'b', date: '2026-12-01', costUsd: 1.5 }),
      row({ sessionId: 'c', branch: 'est/old', costUsd: 9 }),
    ];
    expect(buildSessionTimeline(rows)).toEqual([
      { date: '2026-12-01', cumCost: 1.5 },
      { date: '2026-12-02', cumCost: 3.5 },
    ]);
    expect(computeDeltaSpend(buildSessionTimeline(rows.slice(0, 1)))).toBeNull();
    expect(computeDeltaSpend(undefined)).toBeNull();
  });

  it('defaultModelTokenRates matches the old TOKEN_RATES under default config (sonnet-4-6: 3 / 15)', () => {
    expect(defaultModelTokenRates({})).toEqual({ input: 3, output: 15 });
  });

  it('defaultModelTokenRates follows costs.defaultModel and picks the dated entry valid today', () => {
    const mk = (input, extra) => ({
      provider: 'anthropic',
      input,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheRead: 0,
      output: input * 2,
      ...extra,
    });
    const config = {
      costs: {
        defaultModel: 'my-model',
        modelRates: {
          'my-model': [mk(1, { validUntil: '2026-06-30' }), mk(2, { validFrom: '2026-07-01' })],
        },
      },
    };
    expect(defaultModelTokenRates(config, '2026-03-01')).toEqual({ input: 1, output: 2 });
    expect(defaultModelTokenRates(config, '2026-12-07')).toEqual({ input: 2, output: 4 });
  });
});

// ---------------------------------------------------------------------------
// ENH-0007 / US-0277: rollups and tokenizer multiplier
// ---------------------------------------------------------------------------
function mk(over) {
  return {
    date: '2026-12-01',
    sessionId: 's1',
    branch: 'main',
    inputTokens: 100,
    outputTokens: 50,
    cacheReadTokens: 300,
    costUsd: 1,
    model: 'claude-opus-5',
    provider: 'anthropic',
    harness: 'claude-code',
    costSource: 'computed',
    malformed: false,
    ...over,
  };
}

describe('rollupCostByModel: unknown-model bucket (ENH-0007 final review)', () => {
  it('shows an `unknown` model bucket with the fallback flag, separate from the default model', () => {
    const mk = (model, costSource) => ({
      date: '2026-12-07',
      sessionId: `s-${model}`,
      branch: 'b',
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 0,
      costUsd: 0.1,
      model,
      provider: 'anthropic',
      harness: 'pi',
      costSource,
      malformed: false,
    });
    const out = rollupCostByModel([mk('unknown', 'fallback'), mk('claude-sonnet-4-6', 'computed')], {});
    const unk = out.find((r) => r.key === 'unknown');
    expect(unk).toBeDefined();
    expect(unk.flags.fallback).toBe(true);
    expect(out.find((r) => r.key === 'claude-sonnet-4-6').flags.fallback).toBe(false);
  });
});

describe('rollupCostByModel / rollupCostByHarness', () => {
  it('rolls a Haiku subagent + Opus session into two model rows, sorted by cost desc', () => {
    const rows = [mk({ model: 'claude-haiku-4-5', costUsd: 0.2 }), mk({ model: 'claude-opus-5', costUsd: 3 })];
    const out = rollupCostByModel(rows);
    expect(out.map((r) => r.key)).toEqual(['claude-opus-5', 'claude-haiku-4-5']);
    expect(out[0]).toMatchObject({
      provider: 'anthropic',
      costUsd: 3,
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 300,
      sessions: 1,
    });
    expect(out[0].flags).toEqual({
      unverified: false,
      fallback: false,
      unmeasured: false,
      approximate: false,
      legacy: false,
    });
  });

  it('rolls legacy rows under unknown (legacy) with the legacy flag', () => {
    const rows = [
      mk({ sessionId: 'old1', model: 'unknown (legacy)', costSource: 'legacy', costUsd: 2 }),
      mk({ sessionId: 'old2-est', model: 'unknown (legacy)', costSource: 'estimated', costUsd: 1 }),
    ];
    const out = rollupCostByModel(rows);
    expect(out).toHaveLength(1);
    expect(out[0].key).toBe('unknown (legacy)');
    expect(out[0].flags.legacy).toBe(true);
    expect(out[0].costUsd).toBe(3);
    expect(out[0].sessions).toBe(2);
  });

  it('sets each flag from costSource when ANY row in the group has it', () => {
    const rows = [
      mk({ sessionId: 'a', costSource: 'computed' }),
      mk({ sessionId: 'b', costSource: 'computed-unverified' }),
      mk({ sessionId: 'c', costSource: 'fallback' }),
      mk({ sessionId: 'd', costSource: 'unmeasured', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 }),
      mk({ sessionId: 'e', costSource: 'computed-approx' }),
    ];
    const f = rollupCostByModel(rows)[0].flags;
    expect(f).toEqual({ unverified: true, fallback: true, unmeasured: true, approximate: true, legacy: false });
  });

  it('cacheHitRatio equals the ENH-0005 cacheHitRatio on the same rows', () => {
    const rows = [
      mk({ sessionId: 'a', inputTokens: 100, cacheReadTokens: 300 }),
      mk({ sessionId: 'b', inputTokens: 50, cacheReadTokens: 10 }),
    ];
    const r = rollupCostByModel(rows)[0];
    expect(r.cacheHitRatio).toBe(cacheHitRatio(310, 150));
  });

  it('cacheHitRatio is null when there is no token activity', () => {
    const r = rollupCostByModel([mk({ inputTokens: 0, cacheReadTokens: 0, costSource: 'unmeasured' })])[0];
    expect(r.cacheHitRatio).toBeNull();
  });

  it('counts distinct sessions and uses deduplicated rows (cumulative rows do not double count)', () => {
    const rows = [
      mk({ sessionId: 's1', costUsd: 1, inputTokens: 10 }),
      mk({ sessionId: 's1', costUsd: 2, inputTokens: 20 }),
      mk({ sessionId: 's2', costUsd: 4, inputTokens: 5 }),
    ];
    const r = rollupCostByModel(rows)[0];
    expect(r.sessions).toBe(2);
    expect(r.costUsd).toBe(6);
    expect(r.inputTokens).toBe(25);
  });

  it('excludes malformed rows and tolerates empty/undefined input', () => {
    expect(rollupCostByModel([mk({ malformed: true })])).toEqual([]);
    expect(rollupCostByModel([])).toEqual([]);
    expect(rollupCostByModel(undefined)).toEqual([]);
    expect(rollupCostByHarness(undefined)).toEqual([]);
  });

  it('rolls up by harness with provider', () => {
    const rows = [
      mk({ sessionId: 'a', harness: 'claude-code', costUsd: 5 }),
      mk({ sessionId: 'b', harness: 'codex', provider: 'openai', model: 'gpt-5', costUsd: 7 }),
    ];
    const out = rollupCostByHarness(rows);
    expect(out.map((r) => [r.key, r.provider, r.costUsd])).toEqual([
      ['codex', 'openai', 7],
      ['claude-code', 'anthropic', 5],
    ]);
  });
});

describe('tokenMix', () => {
  const now = '2026-12-07';
  it('returns shares summing to 1 from rows in the window', () => {
    const m = tokenMix([mk({ inputTokens: 100, cacheReadTokens: 700, outputTokens: 200 })], { now });
    expect(m).toEqual({ input: 0.1, cacheRead: 0.7, output: 0.2 });
    expect(m.input + m.cacheRead + m.output).toBeCloseTo(1, 10);
  });

  it('excludes rows older than the window and accepts a Date for now', () => {
    const rows = [
      mk({ sessionId: 'new', date: '2026-12-05', inputTokens: 100, cacheReadTokens: 0, outputTokens: 0 }),
      mk({ sessionId: 'old', date: '2026-01-01', inputTokens: 0, cacheReadTokens: 1000, outputTokens: 0 }),
    ];
    expect(tokenMix(rows, { now: new Date('2026-12-07T00:00:00Z'), days: 30 })).toEqual({
      input: 1,
      cacheRead: 0,
      output: 0,
    });
  });

  it('falls back to the documented default mix for empty, all-old or zero-total rows', () => {
    expect(DEFAULT_TOKEN_MIX).toEqual({ input: 0.03, cacheRead: 0.8, output: 0.17 });
    expect(tokenMix([], { now })).toEqual(DEFAULT_TOKEN_MIX);
    expect(tokenMix(undefined, { now })).toEqual(DEFAULT_TOKEN_MIX);
    expect(tokenMix([mk({ date: '2020-01-01' })], { now })).toEqual(DEFAULT_TOKEN_MIX);
    expect(tokenMix([mk({ inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 })], { now })).toEqual(DEFAULT_TOKEN_MIX);
  });

  it('ignores malformed rows', () => {
    expect(tokenMix([mk({ malformed: true })], { now })).toEqual(DEFAULT_TOKEN_MIX);
  });
});

describe('effectiveCostMultiplier', () => {
  const rates = {
    base: { input: 3, cacheRead: 0.3, output: 15, tokenizer: 'claude-4' },
    model: { input: 2, cacheRead: 0.1, output: 10, tokenizer: 'claude-5' },
  };
  const mix = { input: 1, cacheRead: 24, output: 2 };

  it('is mix-weighted across all rates times the tokenizer factor ratio (0.789)', () => {
    const v = effectiveCostMultiplier('model', 'base', mix, rates, { 'claude-4': 1, 'claude-5': 1.3 });
    expect(v).toBeCloseTo(0.789, 3);
  });

  it('is NOT the input-rate-only figure (0.867)', () => {
    const v = effectiveCostMultiplier('model', 'base', mix, rates);
    expect(v.toFixed(3)).not.toBe('0.867');
    expect(((2 / 3) * 1.3).toFixed(3)).toBe('0.867'); // documents the wrong answer
  });

  it('defaults factors to claude-4:1 / claude-5:1.3 and lets them be overridden', () => {
    expect(DEFAULT_TOKENIZER_FACTORS).toEqual({ 'claude-4': 1, 'claude-5': 1.3 });
    expect(effectiveCostMultiplier('model', 'base', mix, rates, { 'claude-5': 1 })).toBeCloseTo(0.607, 3);
  });

  it('treats an unknown or missing tokenizer as factor 1', () => {
    const r = { a: { input: 1, cacheRead: 1, output: 1 }, b: { input: 2, cacheRead: 2, output: 2, tokenizer: 'x' } };
    expect(effectiveCostMultiplier('b', 'a', mix, r)).toBeCloseTo(2, 10);
  });

  it('accepts loadRates-style Rate[] entries (entry valid today, else first)', () => {
    const r = {
      base: rates.base,
      model: [
        { ...rates.model, input: 99, validUntil: '2000-01-01' },
        { ...rates.model, validFrom: '2000-01-02' },
      ],
    };
    expect(effectiveCostMultiplier('model', 'base', mix, r)).toBeCloseTo(0.789, 3);
  });

  it('returns null for a missing model or baseline rate, never NaN', () => {
    expect(effectiveCostMultiplier('nope', 'base', mix, rates)).toBeNull();
    expect(effectiveCostMultiplier('model', 'nope', mix, rates)).toBeNull();
    expect(effectiveCostMultiplier('model', 'base', mix, undefined)).toBeNull();
  });

  it('returns null for a zero-weight mix or zero-cost baseline', () => {
    expect(effectiveCostMultiplier('model', 'base', { input: 0, cacheRead: 0, output: 0 }, rates)).toBeNull();
    const z = { ...rates, base: { input: 0, cacheRead: 0, output: 0 } };
    expect(effectiveCostMultiplier('model', 'base', mix, z)).toBeNull();
  });
});

describe('rollup tokenizer / determinism (review fixes)', () => {
  const rates = {
    'claude-opus-5': { provider: 'anthropic', tokenizer: 'claude-5' },
    'gpt-5': { provider: 'openai', tokenizer: 'openai' },
  };
  it('adds tokenizer and flags non-Anthropic tokenizers approximate when rates are given', () => {
    const out = rollupCostByModel(
      [
        mk({ sessionId: 'a', costUsd: 2 }),
        mk({ sessionId: 'b', model: 'gpt-5', provider: 'openai', costUsd: 1 }),
        mk({ sessionId: 'c', model: 'mystery', costUsd: 0.5 }),
      ],
      rates,
    );
    const by = Object.fromEntries(out.map((r) => [r.key, r]));
    expect(by['claude-opus-5'].tokenizer).toBe('claude-5');
    expect(by['claude-opus-5'].flags.approximate).toBe(false);
    expect(by['gpt-5'].tokenizer).toBe('openai');
    expect(by['gpt-5'].flags.approximate).toBe(true);
    expect(by.mystery.tokenizer).toBeNull();
    expect(by.mystery.flags.approximate).toBe(false);
  });
  it('omits tokenizer when no rates are passed (backward compatible)', () => {
    expect(rollupCostByModel([mk()])[0]).not.toHaveProperty('tokenizer');
  });
  it('breaks cost ties by key ascending', () => {
    const rows = [mk({ sessionId: 'a', model: 'zz', costUsd: 1 }), mk({ sessionId: 'b', model: 'aa', costUsd: 1 })];
    expect(rollupCostByModel(rows).map((r) => r.key)).toEqual(['aa', 'zz']);
    expect(rollupCostByModel(rows.reverse()).map((r) => r.key)).toEqual(['aa', 'zz']);
  });
  it('harness provider is alphabetically first; missing provider is unknown', () => {
    const rows = [
      mk({ sessionId: 'a', harness: 'h', provider: 'openai' }),
      mk({ sessionId: 'b', harness: 'h', provider: 'anthropic', model: 'm2' }),
      mk({ sessionId: 'c', harness: 'g', provider: undefined }),
    ];
    const by = Object.fromEntries(rollupCostByHarness(rows).map((r) => [r.key, r.provider]));
    expect(by).toEqual({ h: 'anthropic', g: 'unknown' });
  });
  it('tokenMix window is inclusive at both ends (UTC dates)', () => {
    const rows = [
      mk({ sessionId: 'edge', date: '2026-11-07', inputTokens: 1, cacheReadTokens: 0, outputTokens: 0 }),
      mk({ sessionId: 'out', date: '2026-11-06', inputTokens: 0, cacheReadTokens: 9, outputTokens: 0 }),
      mk({ sessionId: 'today', date: '2026-12-07', inputTokens: 0, cacheReadTokens: 0, outputTokens: 1 }),
    ];
    expect(tokenMix(rows, { now: '2026-12-07', days: 30 })).toEqual({ input: 0.5, cacheRead: 0, output: 0.5 });
  });
});

describe('effectiveCostMultiplier on shipped default-rates (DEFAULT_TOKEN_MIX)', () => {
  const { loadRates } = require('../../tools/lib/pricing');
  const { models } = loadRates({});
  const hand = (id) => {
    const r = [].concat(models[id]).slice(-1)[0];
    return (
      DEFAULT_TOKEN_MIX.input * r.input +
      DEFAULT_TOKEN_MIX.cacheRead * r.cacheRead +
      DEFAULT_TOKEN_MIX.output * r.output
    );
  };
  it('sonnet-4-6 -> sonnet-5-5 is about 0.831', () => {
    const v = effectiveCostMultiplier('claude-sonnet-5-5', 'claude-sonnet-4-6', DEFAULT_TOKEN_MIX, models);
    expect(v).toBeCloseTo((hand('claude-sonnet-5-5') / hand('claude-sonnet-4-6')) * 1.3, 10);
    expect(v.toFixed(3)).toBe('0.831');
  });
  it('sonnet-4-6 -> opus-4-8 is about 2.167', () => {
    const v = effectiveCostMultiplier('claude-opus-4-8', 'claude-sonnet-4-6', DEFAULT_TOKEN_MIX, models);
    expect(v).toBeCloseTo((hand('claude-opus-4-8') / hand('claude-sonnet-4-6')) * 1.3, 10);
    expect(v.toFixed(3)).toBe('2.167');
  });
});

describe('resolveTokenizerFactors', () => {
  it('returns defaults and merges valid costs.tokenizerFactors overrides', () => {
    expect(resolveTokenizerFactors({})).toEqual({ 'claude-4': 1, 'claude-5': 1.3 });
    expect(resolveTokenizerFactors({ costs: { tokenizerFactors: { 'claude-5': 1.2, bad: -1, other: 2 } } })).toEqual({
      'claude-4': 1,
      'claude-5': 1.2,
      other: 2,
    });
  });
});

describe('computeCostPerPoint (US-0290)', () => {
  const st = (id, o = {}) => ({
    id,
    epicId: 'EPIC-1',
    status: 'Done',
    estimate: 'M',
    branch: `feature/${id}`,
    doneDate: '2026-12-01',
    ...o,
  });
  const cost = (usd) => ({ costUsd: usd, sessions: 1 });

  it('qualifies one story and reports each exclusion reason exactly once', () => {
    const stories = [
      st('US-1'),
      st('US-2', { doneDate: null }),
      st('US-3', { estimate: 'XXL' }),
      st('US-4', { branch: '' }),
      st('US-5', { branch: 'feature/shared' }),
      st('US-6', { branch: 'feature/shared' }),
      st('US-7'),
      st('US-8', { status: 'In Progress' }),
    ];
    const direct = { 'feature/US-1': cost(12), 'feature/shared': cost(50), 'feature/other': cost(9) };
    const out = computeCostPerPoint(stories, direct, {});
    expect(out.perStory).toEqual([
      { storyId: 'US-1', epicId: 'EPIC-1', doneDate: '2026-12-01', points: 3, costUsd: 12, costPerPoint: 4 },
    ]);
    expect(out.excluded).toEqual([
      { storyId: 'US-2', reason: 'no-donedate' },
      { storyId: 'US-3', reason: 'no-points' },
      { storyId: 'US-4', reason: 'no-branch' },
      { storyId: 'US-5', reason: 'shared-branch' },
      { storyId: 'US-6', reason: 'shared-branch' },
      { storyId: 'US-7', reason: 'no-real-cost' },
    ]);
  });

  it('a Done story sharing a branch with a Retired/Superseded story is still shared-branch; the other is not listed', () => {
    const stories = [
      st('US-1', { branch: 'feature/x' }),
      st('US-2', { branch: 'feature/x', status: 'Retired' }),
      st('US-3', { branch: 'feature/y' }),
      st('US-4', { branch: 'feature/y', status: 'Superseded' }),
    ];
    const out = computeCostPerPoint(stories, { 'feature/x': cost(5), 'feature/y': cost(5) }, {});
    expect(out.perStory).toEqual([]);
    expect(out.excluded).toEqual([
      { storyId: 'US-1', reason: 'shared-branch' },
      { storyId: 'US-3', reason: 'shared-branch' },
    ]);
  });

  it('treats malformed or impossible doneDate as no-donedate (checked first)', () => {
    const stories = [
      st('US-1', { doneDate: '2026-02-30' }),
      st('US-2', { doneDate: '12/01/2026', estimate: '' }),
      st('US-3', { doneDate: '2026-12-01T10:00' }),
    ];
    const out = computeCostPerPoint(stories, {}, {});
    expect(out.excluded.map((e) => e.reason)).toEqual(['no-donedate', 'no-donedate', 'no-donedate']);
  });

  it('zero-cost branch is no-real-cost; override points apply; empty input is safe', () => {
    const zero = computeCostPerPoint([st('US-1')], { 'feature/US-1': cost(0) }, {});
    expect(zero.excluded).toEqual([{ storyId: 'US-1', reason: 'no-real-cost' }]);
    const o = computeCostPerPoint([st('US-1')], { 'feature/US-1': cost(12) }, { costs: { tshirtPoints: { M: 4 } } });
    expect(o.perStory[0].costPerPoint).toBe(3);
    expect(computeCostPerPoint([], {}, {})).toEqual({ perStory: [], excluded: [] });
  });
});

describe('costPerPointByWeek (US-0291)', () => {
  const ps = (doneDate, costPerPoint) => ({
    storyId: 'x',
    epicId: 'E',
    doneDate,
    points: 1,
    costUsd: costPerPoint,
    costPerPoint,
  });

  it('summarises one week of [1,2,3,4] as median 2.5, p25 1.75, p75 3.25', () => {
    const out = costPerPointByWeek([1, 2, 3, 4].map((v) => ps('2026-12-02', v)));
    expect(out.weeks).toEqual([{ week: '2026-W49', n: 4, median: 2.5, p25: 1.75, p75: 3.25, lowSample: false }]);
    expect(out.plottedWeeks).toBe(1);
  });

  it('marks n < 3 as lowSample, sorts chronologically across year end, counts plotted weeks', () => {
    const rows = [
      ps('2027-01-04', 5),
      ps('2027-01-04', 6),
      ps('2027-01-04', 7),
      ps('2026-12-28', 1),
      ps('2027-01-01', 2),
      ps('2026-12-29', 3),
    ];
    const out = costPerPointByWeek(rows);
    expect(out.weeks.map((w) => [w.week, w.n, w.lowSample])).toEqual([
      ['2026-W53', 3, false],
      ['2027-W01', 3, false],
    ]);
    expect(out.plottedWeeks).toBe(2);
    const thin = costPerPointByWeek([ps('2026-12-02', 1), ps('2026-12-03', 2)]);
    expect(thin.weeks[0].lowSample).toBe(true);
    expect(thin.plottedWeeks).toBe(0);
  });

  it('ignores malformed dates and returns empty for empty input', () => {
    expect(costPerPointByWeek([ps('bogus', 1), ps(null, 2)])).toEqual({ weeks: [], plottedWeeks: 0 });
    expect(costPerPointByWeek([])).toEqual({ weeks: [], plottedWeeks: 0 });
  });
});

describe('costPerPointByEpic (US-0291)', () => {
  const mk = (epicId, doneDate, costUsd, points = 1) => ({
    storyId: `${epicId}-${doneDate}-${costUsd}`,
    epicId,
    doneDate,
    points,
    costUsd,
    costPerPoint: costUsd / points,
  });
  const epics = [
    { id: 'E-A', title: 'A' },
    { id: 'E-B', title: 'B' },
    { id: 'E-C', title: 'C' },
    { id: 'E-D', title: 'D' },
    { id: 'E-EMPTY', title: 'Empty' },
  ];

  it('orders by latest doneDate and sets flat/up arrows vs the previous valued epic', () => {
    const per = [
      ...[2, 2, 2].map((c, i) => mk('E-A', `2026-11-0${i + 1}`, c)),
      ...[2.1, 2.1, 2.1].map((c, i) => mk('E-B', `2026-11-1${i}`, c)),
      ...[3, 3, 3].map((c, i) => mk('E-C', `2026-11-2${i}`, c)),
    ];
    const out = costPerPointByEpic(per, [epics[2], epics[0], epics[1], epics[4]]);
    expect(out.map((r) => [r.epicId, r.avgCostPerPoint, r.trend])).toEqual([
      ['E-A', 2, null],
      ['E-B', 2.1, 'flat'],
      ['E-C', 3, 'up'],
    ]);
    expect(out[2]).toMatchObject({ title: 'C', qualifying: 3, latestDoneDate: '2026-11-22' });
  });

  it('reports down arrows; thin epics are listed with null and do not break the arrow chain', () => {
    const per = [
      ...[4, 4, 4].map((c, i) => mk('E-A', `2026-11-0${i + 1}`, c)),
      mk('E-B', '2026-11-15', 9),
      mk('E-B', '2026-11-16', 9),
      ...[2, 2, 2].map((c, i) => mk('E-C', `2026-11-2${i}`, c)),
    ];
    const out = costPerPointByEpic(per, epics);
    expect(out.map((r) => [r.epicId, r.avgCostPerPoint, r.trend])).toEqual([
      ['E-A', 4, null],
      ['E-B', null, null],
      ['E-C', 2, 'down'],
    ]);
  });

  it('uses sum(cost)/sum(points), not a mean of ratios, and never emits NaN for zero points', () => {
    const out = costPerPointByEpic(
      [mk('E-A', '2026-11-01', 10, 5), mk('E-A', '2026-11-02', 1, 1), mk('E-A', '2026-11-03', 1, 1)],
      epics,
    );
    expect(out[0].avgCostPerPoint).toBeCloseTo(12 / 7, 5);
    const zero = costPerPointByEpic(
      [mk('E-A', '2026-11-01', 1, 0), mk('E-A', '2026-11-02', 1, 0), mk('E-A', '2026-11-03', 1, 0)],
      epics,
    );
    expect(zero[0].avgCostPerPoint).toBeNull();
    expect(JSON.stringify(zero)).not.toContain('NaN');
  });

  it('is empty with no qualifying stories or no epics; nulls-last ordering on missing dates', () => {
    expect(costPerPointByEpic([], epics)).toEqual([]);
    expect(costPerPointByEpic([mk('E-A', '2026-11-01', 1)], undefined)).toEqual([]);
    const out = costPerPointByEpic([mk('E-A', null, 1), mk('E-B', '2026-11-01', 1)], epics);
    expect(out.map((r) => r.epicId)).toEqual(['E-B', 'E-A']);
  });
});

describe('buildCostPerPoint (US-0291)', () => {
  const { parseCostLog } = require('../../tools/lib/parse-cost-log');
  const row = (sid, branch, cost, src = 'computed', tok = 100) =>
    `| 2026-12-01 | ${sid} | ${branch} | ${tok} | 10 | 0 | ${cost} | claude-opus-4-8 | anthropic | claude-code | ${src} |`;
  const st = (id, o = {}) => ({
    id,
    epicId: 'E-1',
    status: 'Done',
    estimate: 'M',
    branch: `feature/${id}`,
    doneDate: '2026-12-02',
    ...o,
  });
  const epics = [{ id: 'E-1', title: 'One' }];

  it('plotted plus excluded-by-reason always sums to the Done count; spread cost is never used', () => {
    const stories = [
      st('US-1'),
      st('US-2'),
      st('US-3'),
      st('US-4', { doneDate: null }),
      st('US-5', { estimate: '' }),
      st('US-6', { branch: '' }),
      st('US-7', { branch: 'feature/shared' }),
      st('US-8', { branch: 'feature/shared' }),
      st('US-9', { branch: 'feature/est-only' }),
      st('US-10', { status: 'In Progress' }),
    ];
    const costRows = parseCostLog(
      [
        row('a', 'feature/US-1', 6),
        row('b', 'feature/US-2', 9),
        row('c', 'feature/US-3', 12),
        row('d', 'feature/shared', 50),
        row('e-est', 'feature/est-only', 0.4, 'estimated'),
        row('f', 'feature/unclaimed', 300),
      ].join('\n'),
    );
    const out = buildCostPerPoint({ stories, epics, costRows, config: {} });
    expect(out.totals.done).toBe(9);
    expect(out.totals.plotted).toBe(3);
    expect(out.totals.excludedByReason).toEqual({
      'no-donedate': 1,
      'no-points': 1,
      'no-branch': 1,
      'shared-branch': 2,
      'no-real-cost': 1,
    });
    const sum = out.totals.plotted + Object.values(out.totals.excludedByReason).reduce((a, b) => a + b, 0);
    expect(sum).toBe(out.totals.done);
    expect(out.perStory.map((p) => p.costPerPoint)).toEqual([2, 3, 4]);
    expect(out.plottedWeeks).toBe(1);
    expect(out.weeks).toHaveLength(1);
    expect(out.epics[0]).toMatchObject({ epicId: 'E-1', qualifying: 3, avgCostPerPoint: 3 });
  });

  it('with no DoneDate values nothing is plotted and weeks are empty', () => {
    const stories = [st('US-1', { doneDate: null }), st('US-2', { doneDate: '' })];
    const out = buildCostPerPoint({ stories, epics, costRows: parseCostLog(row('a', 'feature/US-1', 5)), config: {} });
    expect(out.totals).toEqual({
      done: 2,
      plotted: 0,
      excludedByReason: { 'no-donedate': 2, 'no-points': 0, 'no-branch': 0, 'shared-branch': 0, 'no-real-cost': 0 },
    });
    expect(out.weeks).toEqual([]);
    expect(out.plottedWeeks).toBe(0);
    expect(out.epics).toEqual([]);
  });

  it('zero stories, zero rows and omitted args do not throw or produce NaN', () => {
    const out = buildCostPerPoint({ stories: [], epics: [], costRows: [], config: {} });
    expect(out.totals.done).toBe(0);
    expect(JSON.stringify(buildCostPerPoint())).not.toContain('NaN');
  });

  it('exactly one qualifying week yields a thin-data shape (plottedWeeks below 2) without NaN', () => {
    const stories = [st('US-1'), st('US-2'), st('US-3')];
    const costRows = parseCostLog(
      [row('a', 'feature/US-1', 3), row('b', 'feature/US-2', 3), row('c', 'feature/US-3', 3)].join('\n'),
    );
    const out = buildCostPerPoint({ stories, epics, costRows, config: {} });
    expect(out.plottedWeeks).toBe(1);
    expect(JSON.stringify(out)).not.toContain('NaN');
  });

  it('a story with only -est cost is excluded, while a real row on a branch also holding an -est row counts', () => {
    const stories = [st('US-1'), st('US-2')];
    const costRows = parseCostLog(
      [
        row('a-est', 'feature/US-1', 0.5, 'estimated'),
        row('b', 'feature/US-2', 6),
        row('b-est', 'feature/US-2', 0.5, 'estimated'),
      ].join('\n'),
    );
    const out = buildCostPerPoint({ stories, epics, costRows, config: {} });
    expect(out.excluded).toEqual([{ storyId: 'US-1', reason: 'no-real-cost' }]);
    expect(out.perStory[0].costUsd).toBe(6);
  });
});
