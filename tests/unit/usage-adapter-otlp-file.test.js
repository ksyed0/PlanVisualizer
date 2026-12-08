'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const otlp = require('../../tools/lib/usage-adapters/otlp-file');
const gemini = require('../../tools/lib/usage-adapters/gemini-cli');
const { PROFILES } = require('../../tools/lib/usage-adapters/otlp-profiles');
const { priceRecords } = require('../../tools/lib/pricing');
const { enabledAdapters, resolveAdapters } = require('../../tools/lib/usage-adapters');

const FIX = path.join(__dirname, '..', 'fixtures', 'usage', 'otlp');
const REPO = '/example/repo';
const cc = otlp.forHarness('claude-code');
const fx = (...p) => path.join(FIX, ...p);
const tok = (input, cacheWrite5m, cacheRead, output) => ({ input, cacheWrite5m, cacheWrite1h: 0, cacheRead, output });
const run = (adapter, files, extra = {}) =>
  adapter.read({ repoRoot: REPO, worktrees: [], files, sinceDate: '2026-01-01', ...extra });
const byId = (recs) => Object.fromEntries(recs.map((r) => [r.sessionId, r]));

let tmp;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-otlp-'));
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(tmp, { recursive: true, force: true });
});

/** Build one OTLP line. */
const pt = (session, type, ms, v, { model = 'claude-sonnet-4-6', attr = 'type' } = {}) => ({
  attributes: [
    { key: 'session.id', value: { stringValue: session } },
    { key: 'model', value: { stringValue: model } },
    { key: attr, value: { stringValue: type } },
  ],
  timeUnixNano: String(BigInt(ms) * 1000000n),
  asInt: String(v),
});
const line = (points, { temporality = 1, res = true, metric = 'claude_code.token.usage', kind = 'sum' } = {}) =>
  JSON.stringify({
    resourceMetrics: [
      {
        resource: {
          attributes: res
            ? [
                { key: 'cwd', value: { stringValue: REPO } },
                { key: 'git.branch', value: { stringValue: 'feature/x' } },
              ]
            : [],
        },
        scopeMetrics: [
          {
            metrics: [
              {
                name: metric,
                [kind]:
                  kind === 'sum' ? { aggregationTemporality: temporality, dataPoints: points } : { dataPoints: points },
              },
            ],
          },
        ],
      },
    ],
  });
const T0 = Date.parse('2026-05-06T10:00:00Z');
const put = (name, ...lines) => {
  const f = path.join(tmp, name);
  fs.writeFileSync(f, lines.join('\n') + '\n');
  return f;
};

describe('otlp-file adapter', () => {
  it('exposes the contract (unverified, otlp source, off by default)', () => {
    expect(cc.name).toBe('claude-code');
    expect(cc.verified).toBe(false);
    expect(cc.source).toBe('otlp');
    expect(typeof cc.detect).toBe('function');
    expect(typeof cc.readSession).toBe('function');
    expect(gemini).toMatchObject({ name: 'gemini-cli', verified: false, source: 'otlp' });
    expect(enabledAdapters({}).map((a) => a.name)).not.toContain('gemini-cli');
    expect(() => otlp.forHarness('nope')).toThrow(/no mapping profile/);
  });

  it('has a profile for each harness with the spec metric names', () => {
    expect(Object.keys(PROFILES).sort()).toEqual(['claude-code', 'codex', 'factory', 'gemini-cli', 'grok-build']);
    expect(PROFILES['claude-code'].metrics).toContain('claude_code.token.usage');
    expect(PROFILES['grok-build'].metrics).toContain('grok_code.token.usage');
    expect(PROFILES['gemini-cli'].metrics).toContain('gen_ai.client.token.usage');
  });

  it('every fixture starts with a SYNTHETIC marker line', () => {
    const files = [
      ...fs.readdirSync(fx('claude-code')).map((f) => fx('claude-code', f)),
      fx('gemini-cli', 'telemetry.jsonl'),
    ];
    expect(files.length).toBeGreaterThan(8);
    for (const f of files) {
      expect(JSON.parse(fs.readFileSync(f, 'utf8').split('\n')[0])._synthetic).toBe(true);
    }
  });

  describe('temporality', () => {
    it('sums DELTA points (normal session)', async () => {
      const recs = await run(cc, [fx('claude-code', 'delta.jsonl')]);
      expect(recs).toHaveLength(1);
      expect(recs[0]).toMatchObject({
        harness: 'claude-code',
        sessionId: 'cc-delta',
        branch: 'feature/x',
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        date: '2026-05-06',
        granularity: 'session',
        measured: true,
        reportedCostUsd: null,
      });
      expect(recs[0].tokens).toEqual(tok(1500, 800, 4000, 300));
    });

    it('differences CUMULATIVE points per series (latest total, not the sum of snapshots)', async () => {
      const [r] = await run(cc, [fx('claude-code', 'cumulative.jsonl')]);
      expect(r.sessionId).toBe('cc-cum');
      expect(r.tokens).toEqual(tok(3000, 0, 0, 600)); // 1000 + 1500 + 500, 200 + 250 + 150; NOT 6500 / 1250
    });

    it('treats a cumulative drop as a counter reset (new total counts in full)', async () => {
      const [r] = await run(cc, [fx('claude-code', 'cumulative-reset.jsonl')]);
      expect(r.tokens.input).toBe(5000 + 800 + 500);
    });

    it('orders cumulative points by time, not file order', async () => {
      const f = put(
        'ooo.jsonl',
        line([pt('s', 'input', T0 + 60000, 300)], { temporality: 2 }),
        line([pt('s', 'input', T0, 100)], { temporality: 2 }),
      );
      const [r] = await run(cc, [f]);
      expect(r.tokens.input).toBe(300);
    });

    it('accepts enum-string temporality and treats a gauge as a cumulative snapshot', async () => {
      const f = put(
        'enum.jsonl',
        line([pt('s1', 'input', T0, 10)], { temporality: 'AGGREGATION_TEMPORALITY_DELTA' }),
        line([pt('s1', 'input', T0 + 1000, 5)], { temporality: 'AGGREGATION_TEMPORALITY_DELTA' }),
        line([pt('s2', 'input', T0, 10)], { temporality: 'AGGREGATION_TEMPORALITY_CUMULATIVE' }),
        line([pt('s2', 'input', T0 + 1000, 30)], { temporality: 'AGGREGATION_TEMPORALITY_CUMULATIVE' }),
        line([pt('s3', 'input', T0, 10)], { kind: 'gauge' }),
        line([pt('s3', 'input', T0 + 1000, 40)], { kind: 'gauge' }),
      );
      const m = byId(await run(cc, [f]));
      expect(m.s1.tokens.input).toBe(15);
      expect(m.s2.tokens.input).toBe(30);
      expect(m.s3.tokens.input).toBe(40);
    });

    it('warns when a profile metric carries histogram data instead of skipping silently', async () => {
      const hist = JSON.stringify({
        resourceMetrics: [
          { scopeMetrics: [{ metrics: [{ name: 'claude_code.token.usage', histogram: { dataPoints: [{}] } }] }] },
        ],
      });
      const warnings = [];
      expect(await run(cc, [put('hist.jsonl', hist)], { warnings })).toEqual([]);
      expect(warnings[0]).toMatch(/histogram.*confirm the real export shape/);
    });

    it('skips points with unspecified temporality and warns, never guessing', async () => {
      const f = put('unspec.jsonl', line([pt('s', 'input', T0, 10)], { temporality: 0 }));
      const stats = {};
      const warnings = [];
      expect(await run(cc, [f], { stats, warnings })).toEqual([]);
      expect(warnings[0]).toMatch(/unspecified aggregation temporality/);
      expect(stats.warnings).toEqual(warnings);
    });

    it('reads asDouble values and ignores negative or non-numeric ones (counted)', async () => {
      const dbl = { ...pt('s', 'input', T0, 0), asInt: undefined, asDouble: 12.4 };
      const bad = pt('s', 'output', T0, -5);
      const nan = { ...pt('s', 'output', T0 + 1, 0), asInt: 'abc' };
      const noTime = { ...pt('s', 'output', 0, 1), timeUnixNano: undefined };
      const stats = {};
      const [r] = await run(cc, [put('d.jsonl', line([dbl, bad, nan, noTime]))], { stats });
      expect(r.tokens).toEqual(tok(12, 0, 0, 0));
      expect(stats.skippedInvalid).toBe(3);
    });
  });

  describe('normalisation and pricing', () => {
    it('prices a delta session literally (computed-approx, default-rates model)', async () => {
      const recs = await run(cc, [fx('claude-code', 'delta.jsonl')]);
      const [row] = priceRecords(recs, {}, { verified: false });
      // 1500*3 + 800*3.75 + 4000*0.3 + 300*15 = 13200 per 1M
      expect(row.costUsd).toBeCloseTo(0.0132, 10);
      expect(row.source).toBe('computed-approx');
    });

    it('cache-heavy session prices literally with no long-context tier', async () => {
      const [r] = await run(cc, [fx('claude-code', 'cache-heavy.jsonl')]);
      expect(r.tokens).toEqual(tok(100, 20000, 400000, 500));
      const [row] = priceRecords([r], {}, { verified: false });
      // 100*3 + 20000*3.75 + 400000*0.3 + 500*15 = 202800 per 1M
      expect(row.costUsd).toBeCloseTo(0.2028, 10);
      expect(row.source).toBe('computed-approx');
    });

    it('a >100K-input haiku session is priced at the base tier (would fail if session records were tiered)', async () => {
      const m = { model: 'claude-haiku-5-5' };
      const f = put(
        'h.jsonl',
        line([
          pt('hk', 'input', T0, 100, m),
          pt('hk', 'cacheRead', T0, 400000, m),
          pt('hk', 'cacheCreation', T0, 20000, m),
          pt('hk', 'output', T0, 500, m),
        ]),
      );
      const [row] = priceRecords(await run(cc, [f]), {}, { verified: false });
      // base tier: 100*0.1 + 20000*0.125 + 400000*0.01 + 500*0.5 = 6760 per 1M
      expect(row.costUsd).toBeCloseTo(0.00676, 10);
    });

    it('an unknown model prices as fallback', async () => {
      const f = put('u.jsonl', line([pt('s', 'input', T0, 1000, { model: 'mystery-model-9' })]));
      const recs = await run(cc, [f]);
      const [row] = priceRecords(recs, {}, { verified: false });
      expect(row.source).toBe('fallback');
    });

    it('splits a mixed-model session into one record per model; missing model -> null', async () => {
      const f = put(
        'mm.jsonl',
        line([pt('s', 'input', T0, 10), pt('s', 'input', T0, 20, { model: 'claude-haiku-5-5' })]),
        line([
          {
            ...pt('s', 'output', T0 + 1, 7),
            attributes: [
              { key: 'session.id', value: { stringValue: 's' } },
              { key: 'type', value: { stringValue: 'output' } },
            ],
          },
        ]),
      );
      const recs = await run(cc, [f]);
      expect(recs.map((r) => r.model).sort((a, b) => String(a).localeCompare(String(b)))).toEqual([
        'claude-haiku-5-5',
        'claude-sonnet-4-6',
        null,
      ]);
    });

    it('ignores other metrics and unlisted token types', async () => {
      const f = put(
        'o.jsonl',
        line([pt('s', 'input', T0, 10), pt('s', 'total', T0, 999)]),
        line([pt('s', 'input', T0, 999)], { metric: 'something.else' }),
      );
      const [r] = await run(cc, [f]);
      expect(r.tokens).toEqual(tok(10, 0, 0, 0));
    });
  });

  describe('Gemini profile', () => {
    it('adds thinking tokens to output and maps cache to cacheRead', async () => {
      const recs = await run(gemini, [fx('gemini-cli', 'telemetry.jsonl')]);
      expect(recs).toHaveLength(1);
      expect(recs[0]).toMatchObject({
        harness: 'gemini-cli',
        sessionId: 'gemini-cli:g1',
        provider: 'google',
        model: 'gemini-4-neon',
        granularity: 'session',
      });
      expect(recs[0].tokens).toEqual(tok(1000, 0, 1000, 500 + 300)); // cached 1000 subtracted from input 2000
      const [row] = priceRecords(recs, {}, { verified: false });
      // 1000*3 + 1000*0.15 + 800*15 = 15150 per 1M
      expect(row.costUsd).toBeCloseTo(0.01515, 10);
      expect(row.source).toBe('computed-approx');
    });

    it('accepts the "thinking" label too', async () => {
      const f = put(
        'g.jsonl',
        line(
          [
            pt('g', 'output', T0, 10, { model: 'gemini-4-neon', attr: 'gen_ai.token.type' }),
            pt('g', 'thinking', T0, 5, { model: 'gemini-4-neon', attr: 'gen_ai.token.type' }),
          ],
          {
            metric: 'gen_ai.client.token.usage',
          },
        ),
      );
      const [r] = await run(gemini, [f]);
      expect(r.tokens.output).toBe(15);
    });
  });

  describe('other profiles', () => {
    it('codex: namespaced id, openai provider, cached subtracted from input', async () => {
      const codex = otlp.forHarness('codex');
      const f = put(
        'c.jsonl',
        line(
          [
            pt('cx1', 'input', T0, 1000, { model: 'gpt-5.5' }),
            pt('cx1', 'cached_input', T0, 400, { model: 'gpt-5.5' }),
            pt('cx1', 'output', T0, 50, { model: 'gpt-5.5' }),
          ],
          { metric: 'codex.token.usage' },
        ),
      );
      const [r] = await run(codex, [f]);
      expect(r).toMatchObject({ sessionId: 'codex:cx1', provider: 'openai' });
      expect(r.tokens).toEqual(tok(600, 0, 400, 50));
    });

    it('grok-build: cached subtracted from input (matches the native adapter)', async () => {
      const f = put(
        'gc.jsonl',
        line([pt('gc', 'input', T0, 100), pt('gc', 'cacheRead', T0, 30)], { metric: 'grok_code.token.usage' }),
      );
      const [r] = await run(otlp.forHarness('grok-build'), [f]);
      expect(r.tokens).toEqual(tok(70, 0, 30, 0));
    });

    it('grok-build: reasoning added to output; factory: provider from model', async () => {
      const grok = otlp.forHarness('grok-build');
      const fg = put(
        'g.jsonl',
        line([pt('gk', 'output', T0, 10), pt('gk', 'reasoning', T0, 4)], { metric: 'grok_code.token.usage' }),
      );
      const [g] = await run(grok, [fg]);
      expect(g).toMatchObject({ sessionId: 'grok-build:gk', provider: 'xai' });
      expect(g.tokens.output).toBe(14);
      const factory = otlp.forHarness('factory');
      const ff = put('f.jsonl', line([pt('fx', 'input', T0, 9)], { metric: 'factory.token.usage' }));
      const [f] = await run(factory, [ff]);
      expect(f).toMatchObject({ sessionId: 'factory:fx', provider: 'anthropic' });
    });

    it('claude-code keeps un-namespaced session ids', async () => {
      const [r] = await run(cc, [fx('claude-code', 'delta.jsonl')]);
      expect(r.sessionId).toBe('cc-delta');
    });
  });

  describe('robustness', () => {
    it('tolerates null / empty first events and malformed lines', async () => {
      const warnings = [];
      const f = put(
        'm.jsonl',
        'not json {',
        ...fs.readFileSync(fx('claude-code', 'null-first.jsonl'), 'utf8').trim().split('\n'),
      );
      const [r] = await run(cc, [f], { warnings });
      expect(r.sessionId).toBe('cc-null');
      expect(r.tokens).toEqual(tok(70, 0, 0, 30));
      expect(warnings.join('\n')).toMatch(/1 malformed line/);
    });

    it('null-first fixture alone yields its session', async () => {
      const recs = await run(cc, [fx('claude-code', 'null-first.jsonl')]);
      expect(recs.map((r) => r.sessionId)).toEqual(['cc-null']);
    });

    it('missing file in read() warns and yields nothing; readSession gives one measured:false record', async () => {
      const warnings = [];
      expect(await run(cc, [path.join(tmp, 'nope.jsonl')], { warnings })).toEqual([]);
      expect(warnings[0]).toMatch(/could not read/);
      const recs = await cc.readSession(path.join(tmp, 'nope.jsonl'), {
        sessionId: 's9',
        branch: 'b',
        date: '2026-05-06',
      });
      expect(recs).toEqual([
        {
          harness: 'claude-code',
          sessionId: 's9',
          branch: 'b',
          provider: 'anthropic',
          date: '2026-05-06',
          model: null,
          serviceTier: 'standard',
          granularity: 'session',
          tokens: tok(0, 0, 0, 0),
          reportedCostUsd: null,
          measured: false,
        },
      ]);
      const [row] = priceRecords(recs, {}, { verified: false });
      expect(row.costUsd).toBe(0);
      expect(row.source).toBe('unmeasured');
      expect((await cc.readSession(undefined, {}))[0].measured).toBe(false);
    });

    it('readSession of an existing file returns its records without the repo filter', async () => {
      const recs = await cc.readSession(fx('claude-code', 'other-repo.jsonl'), {});
      expect(recs).toHaveLength(1);
      expect(recs[0].tokens.input).toBe(999);
      expect(await cc.readSession(put('empty.jsonl', ''), {})).toEqual([]);
    });

    it('skips duplicated points once (same series + timestamp), within and across files', async () => {
      const stats = {};
      const [r] = await run(cc, [fx('claude-code', 'duplicated.jsonl')], { stats });
      expect(r.tokens).toEqual(tok(400, 0, 0, 100));
      expect(stats.skippedDuplicate).toBe(2);
      const copy = put('copy.jsonl', ...fs.readFileSync(fx('claude-code', 'delta.jsonl'), 'utf8').trim().split('\n'));
      const recs = await run(cc, [fx('claude-code', 'delta.jsonl'), copy]);
      expect(recs[0].tokens).toEqual(tok(1500, 800, 4000, 300));
    });
  });

  describe('repo filter', () => {
    it('excludes other-repo sessions and counts them', async () => {
      const stats = {};
      const recs = await run(cc, [fx('claude-code', 'delta.jsonl'), fx('claude-code', 'other-repo.jsonl')], { stats });
      expect(recs.map((r) => r.sessionId)).toEqual(['cc-delta']);
      expect(stats).toMatchObject({ sessions: 1, skippedOtherRepo: 1, skippedNoBranch: 0, skippedNoCwd: 0 });
    });

    it('skips unknown-branch sessions (counted), and cwd-less sessions are never ingested unfiltered', async () => {
      const stats = {};
      const recs = await run(cc, [fx('claude-code', 'no-branch.jsonl'), fx('claude-code', 'no-cwd.jsonl')], { stats });
      expect(recs).toEqual([]);
      expect(stats).toMatchObject({ skippedNoBranch: 1, skippedNoCwd: 1, skippedOtherRepo: 0 });
    });

    it('treats a HEAD branch as unknown and prefers data-point cwd/branch over resource attrs', async () => {
      const headPt = {
        ...pt('h', 'input', T0, 5),
        attributes: [...pt('h', 'input', T0, 5).attributes, { key: 'git.branch', value: { stringValue: 'HEAD' } }],
      };
      const stats = {};
      expect(await run(cc, [put('h.jsonl', line([headPt], { res: false }))], { stats })).toEqual([]);
      expect(stats.skippedNoCwd).toBe(1);
      const dp = {
        ...pt('p', 'input', T0, 5),
        attributes: [
          ...pt('p', 'input', T0, 5).attributes,
          { key: 'cwd', value: { stringValue: REPO } },
          { key: 'git.branch', value: { stringValue: 'feature/dp' } },
        ],
      };
      const [r] = await run(cc, [put('dp.jsonl', line([dp], { res: false }))]);
      expect(r.branch).toBe('feature/dp');
    });

    it('counts points without a session id', async () => {
      const noSess = { ...pt('x', 'input', T0, 5), attributes: [{ key: 'type', value: { stringValue: 'input' } }] };
      const stats = {};
      expect(await run(cc, [put('ns.jsonl', line([noSess]))], { stats })).toEqual([]);
      expect(stats.skippedNoSession).toBe(1);
    });

    it('defaults the root to the current repo when none is given', async () => {
      const stats = {};
      await cc.read({ files: [fx('claude-code', 'delta.jsonl')], sinceDate: '2026-01-01', stats });
      expect(stats.skippedOtherRepo).toBe(1); // /example/repo is not this repo
    });
  });

  describe('sinceDate and incremental ingest', () => {
    it('skips a session that started before sinceDate; its points still dedupe and never leak into others', async () => {
      const old = fx('claude-code', 'old-session.jsonl');
      const delta = fx('claude-code', 'delta.jsonl');
      expect(await run(cc, [old], { sinceDate: '2026-05-01' })).toEqual([]);
      const wide = byId(await run(cc, [old, delta], { sinceDate: '2026-01-01' }));
      const narrow = byId(await run(cc, [old, delta], { sinceDate: '2026-05-01' }));
      expect(wide['cc-old'].tokens.input).toBe(1000); // 700 baseline + 300 increment
      expect(narrow['cc-old']).toBeUndefined();
      expect(narrow['cc-delta']).toEqual(wide['cc-delta']);
    });

    it('a later export seeds from earlier points: the session total is the same whichever file order', async () => {
      const a = put('a.jsonl', line([pt('s', 'input', T0, 100)], { temporality: 2 }));
      const b = put('b.jsonl', line([pt('s', 'input', T0 + 5000, 250)], { temporality: 2 }));
      const [r1] = await run(cc, [a, b]);
      const [r2] = await run(cc, [b, a]);
      expect(r1.tokens.input).toBe(250);
      expect(r2.tokens.input).toBe(250);
    });
  });

  describe('file discovery', () => {
    it('reads <otlpDir>/<harness>/*.jsonl and detects the dir via PV_OTLP_DIR', async () => {
      const dir = path.join(tmp, 'claude-code');
      fs.mkdirSync(dir);
      fs.copyFileSync(fx('claude-code', 'delta.jsonl'), path.join(dir, 'a.jsonl'));
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'ignored');
      const recs = await cc.read({ repoRoot: REPO, worktrees: [], otlpDir: tmp, sinceDate: '2026-01-01' });
      expect(recs.map((r) => r.sessionId)).toEqual(['cc-delta']);
      const saved = process.env.PV_OTLP_DIR;
      process.env.PV_OTLP_DIR = tmp;
      try {
        expect(cc.detect()).toBe(true);
        expect(otlp.forHarness('codex').detect()).toBe(false);
        expect((await cc.read({ repoRoot: REPO, worktrees: [], sinceDate: '2026-01-01' })).length).toBe(1);
      } finally {
        if (saved === undefined) delete process.env.PV_OTLP_DIR;
        else process.env.PV_OTLP_DIR = saved;
      }
    });

    it('falls back to ~/.plan-visualizer/otlp (mocked home) and tolerates a missing dir', async () => {
      jest.spyOn(os, 'homedir').mockReturnValue(tmp);
      const saved = process.env.PV_OTLP_DIR;
      delete process.env.PV_OTLP_DIR;
      try {
        expect(cc.detect()).toBe(false);
        expect(await cc.read({ repoRoot: REPO, worktrees: [], sinceDate: '2026-01-01' })).toEqual([]);
      } finally {
        if (saved !== undefined) process.env.PV_OTLP_DIR = saved;
      }
    });
  });

  describe('registry: one source per harness', () => {
    const names = (l) => l.map((a) => `${a.name}:${a.source || 'native'}`);

    it('otlp mode selects the OTLP profile adapter instead of the native one', () => {
      const l = enabledAdapters({
        costs: { adapters: { 'claude-code': 'otlp', codex: 'otlp', 'gemini-cli': 'otlp' } },
      });
      expect(names(l).sort()).toEqual(['claude-code:otlp', 'codex:otlp', 'gemini-cli:otlp']);
      expect(l.every((a) => a.verified === false)).toBe(true);
    });

    it('rejects enabling both native and otlp for one harness (array and string forms)', () => {
      for (const both of [['native', 'otlp'], ['otlp', 'native'], 'native+otlp', 'native, otlp', 'otlp|native']) {
        const { adapters, warnings } = resolveAdapters({
          costs: { adapters: { 'claude-code': both, codex: 'native' } },
        });
        expect(names(adapters)).toEqual(['codex:native']);
        expect(warnings).toEqual([expect.stringMatching(/claude-code: .*both native and otlp.*none is enabled/)]);
      }
    });

    it('other multi-valued or malformed modes are off without a both-sources warning', () => {
      const { adapters, warnings } = resolveAdapters({
        costs: { adapters: { 'claude-code': ['native'], codex: 'native,native', factory: 42 } },
      });
      expect(adapters).toEqual([]);
      expect(warnings).toHaveLength(3);
      expect(warnings.every((w) => /invalid costs\.adapters value/.test(w))).toBe(true);
    });

    it('normalises mode strings (trim, case-fold)', () => {
      const { adapters, warnings } = resolveAdapters({
        costs: { adapters: { 'claude-code': ' OTLP ', codex: 'Native', 'Grok-Build': 'otlp' } },
      });
      expect(adapters.map((a) => `${a.name}:${a.source || 'native'}`)).toEqual(['claude-code:otlp', 'codex:native']);
      expect(warnings).toEqual([]);
    });

    it('never returns two adapters with the same harness name', () => {
      const l = enabledAdapters({
        costs: { adapters: { 'claude-code': 'otlp', codex: 'native', 'grok-build': 'otlp' } },
      });
      expect(new Set(l.map((a) => a.name)).size).toBe(l.length);
    });

    it('gemini-cli has no native source: native warns and enables nothing', () => {
      const { adapters, warnings } = resolveAdapters({
        costs: { adapters: { 'claude-code': 'off', 'gemini-cli': 'native' } },
      });
      expect(adapters).toEqual([]);
      expect(warnings[0]).toMatch(/gemini-cli: .*no native adapter/);
    });

    it('a harness without an OTLP profile warns and enables nothing for mode otlp', () => {
      const { adapters, warnings } = resolveAdapters({ costs: { adapters: { 'claude-code': 'off', pi: 'otlp' } } });
      expect(adapters).toEqual([]);
      expect(warnings[0]).toMatch(/pi: .*no OTLP mapping profile/);
    });
  });
});
