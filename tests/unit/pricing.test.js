'use strict';

const { loadRates, priceRecord, priceRecords } = require('../../tools/lib/pricing');

const M = 1e6;
function rec(over = {}) {
  return {
    harness: 'claude-code',
    provider: 'anthropic',
    model: 'claude-sonnet-4-6',
    sessionId: 's1',
    date: '2026-12-07',
    branch: 'main',
    serviceTier: 'standard',
    reportedCostUsd: null,
    measured: true,
    granularity: 'request',
    ...over,
    tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, ...(over.tokens || {}) },
  };
}

describe('loadRates', () => {
  test('works with no costs key and defaults defaultModel', () => {
    const r = loadRates({});
    expect(r.defaultModel).toBe('claude-sonnet-4-6');
    expect(r.serviceTierMultipliers).toEqual({ fast: 2, batch: 0.5 });
    expect(r.models['claude-sonnet-4-6']).toMatchObject({
      provider: 'anthropic',
      input: 3,
      cacheWrite5m: 3.75,
      cacheWrite1h: 6,
      cacheRead: 0.3,
      output: 15,
    });
  });

  test('tolerates undefined config', () => {
    expect(loadRates(undefined).defaultModel).toBe('claude-sonnet-4-6');
  });

  test('config.costs.modelRates overrides one model and adds another', () => {
    const cfg = {
      costs: {
        defaultModel: 'my-model',
        serviceTierMultipliers: { fast: 3 },
        modelRates: {
          'claude-sonnet-4-6': {
            provider: 'anthropic',
            input: 1,
            cacheWrite5m: 1,
            cacheWrite1h: 1,
            cacheRead: 1,
            output: 1,
          },
          'my-model': { provider: 'x', input: 2, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 4 },
        },
      },
    };
    const r = loadRates(cfg);
    expect(r.defaultModel).toBe('my-model');
    expect(r.serviceTierMultipliers).toEqual({ fast: 3, batch: 0.5 });
    expect(r.models['claude-sonnet-4-6'].input).toBe(1);
    expect(r.models['my-model'].output).toBe(4);
    expect(r.models['claude-opus-5-5']).toBeDefined();
  });

  test('default rates cover all providers and explicit cache columns', () => {
    const { models } = loadRates({});
    expect(models['claude-opus-5-5']).toMatchObject({
      input: 4,
      cacheRead: 0.2,
      cacheWrite5m: 5,
      cacheWrite1h: 8,
      output: 20,
    });
    expect(models['claude-fable-5-2'].cacheRead).toBe(0.2);
    expect(models['gpt-6.2-sol'].provider).toBe('openai');
    expect(models['gemini-4-carbon'].provider).toBe('google');
    expect(models['gemini-4-argon'].deprecatesOn).toBe('2026-12-15');
    expect(models['claude-haiku-5-5'].longContext.overTokens).toBe(100000);
  });
});

describe('priceRecord basics', () => {
  test('sonnet 4.6 all four categories', () => {
    const out = priceRecord(rec({ tokens: { input: M, cacheWrite5m: M, cacheRead: M, output: M } }), {});
    expect(out.costUsd).toBeCloseTo(22.05, 9);
    expect(out.source).toBe('computed');
  });

  test('1h cache write priced at 6.00', () => {
    const out = priceRecord(rec({ tokens: { cacheWrite1h: M } }), {});
    expect(out.costUsd).toBeCloseTo(6, 9);
  });

  test('unknown model priced at defaultModel with fallback', () => {
    const out = priceRecord(rec({ model: 'mystery-1', tokens: { input: M } }), {});
    expect(out).toEqual({ costUsd: 3, source: 'fallback' });
  });

  test.each([[null], [undefined]])('model %s priced at default with fallback, never 0', (model) => {
    const out = priceRecord(rec({ model, tokens: { output: M } }), {});
    expect(out.costUsd).toBe(15);
    expect(out.source).toBe('fallback');
  });

  test('fallback honours config defaultModel', () => {
    const out = priceRecord(rec({ model: 'nope', tokens: { input: M } }), {
      costs: { defaultModel: 'claude-haiku-4-5-20251001' },
    });
    expect(out).toEqual({ costUsd: 1, source: 'fallback' });
  });

  test('measured:false is unmeasured zero', () => {
    expect(priceRecord(rec({ measured: false, tokens: { input: M } }), {})).toEqual({
      costUsd: 0,
      source: 'unmeasured',
    });
  });

  test.each([[-1], [NaN], [Infinity], ['3'], [undefined]])('invalid token %p is unmeasured', (bad) => {
    const r = rec({ tokens: { input: 100 } });
    r.tokens.output = bad;
    expect(priceRecord(r, {})).toEqual({ costUsd: 0, source: 'unmeasured' });
  });

  test('missing tokens object is unmeasured', () => {
    const r = rec();
    delete r.tokens;
    expect(priceRecord(r, {})).toEqual({ costUsd: 0, source: 'unmeasured' });
  });

  test('session granularity -> base tier, computed-approx', () => {
    const out = priceRecord(rec({ model: 'claude-haiku-5-5', granularity: 'session', tokens: { input: 150000 } }), {});
    expect(out.source).toBe('computed-approx');
    expect(out.costUsd).toBeCloseTo(0.015, 9);
  });

  test('verified:false -> computed-unverified', () => {
    expect(priceRecord(rec({ tokens: { input: M } }), {}, { verified: false }).source).toBe('computed-unverified');
  });

  test('least-trusted source wins within one record', () => {
    const out = priceRecord(
      rec({ model: 'nope', granularity: 'session', tokens: { input: M } }),
      {},
      { verified: false },
    );
    expect(out.source).toBe('fallback');
    const out2 = priceRecord(rec({ granularity: 'session', tokens: { input: M } }), {}, { verified: false });
    expect(out2.source).toBe('computed-approx');
  });

  test('serviceTier multipliers', () => {
    const base = { tokens: { input: M } };
    expect(priceRecord(rec({ ...base, serviceTier: 'fast' }), {}).costUsd).toBeCloseTo(6, 9);
    expect(priceRecord(rec({ ...base, serviceTier: 'batch' }), {}).costUsd).toBeCloseTo(1.5, 9);
    expect(
      priceRecord(rec({ ...base, serviceTier: 'fast' }), { costs: { serviceTierMultipliers: { fast: 3 } } }).costUsd,
    ).toBeCloseTo(9, 9);
    expect(priceRecord(rec({ ...base, serviceTier: undefined }), {}).costUsd).toBeCloseTo(3, 9);
  });
});

describe('long-context tiers (per request)', () => {
  test('forty 80K haiku-5-5 requests each priced at base rate', () => {
    const records = Array.from({ length: 40 }, () => rec({ model: 'claude-haiku-5-5', tokens: { input: 80000 } }));
    const total = records.reduce((s, r) => s + priceRecord(r, {}).costUsd, 0);
    expect(total).toBeCloseTo(40 * 80000 * (0.1 / M), 9);
  });

  test('single 150K haiku-5-5 request uses long-context rates', () => {
    const out = priceRecord(rec({ model: 'claude-haiku-5-5', tokens: { input: 150000 } }), {});
    expect(out.costUsd).toBeCloseTo(150000 * (0.5 / M), 9);
  });

  test('haiku threshold counts cache reads and writes; boundary is strictly greater', () => {
    const at = priceRecord(rec({ model: 'claude-haiku-5-5', tokens: { input: 100000 } }), {});
    expect(at.costUsd).toBeCloseTo(0.01, 9);
    const over = priceRecord(
      rec({ model: 'claude-haiku-5-5', tokens: { input: 50000, cacheRead: 40000, cacheWrite5m: 10001 } }),
      {},
    );
    expect(over.costUsd).toBeCloseTo((50000 * 0.5) / M + (40000 * 0.05) / M + (10001 * 0.625) / M, 9);
  });

  test('long-context output rate applies', () => {
    const out = priceRecord(rec({ model: 'claude-haiku-5-5', tokens: { input: 150000, output: M } }), {});
    expect(out.costUsd).toBeCloseTo(0.075 + 2.5, 9);
  });

  test('openai >272K', () => {
    const base = priceRecord(rec({ provider: 'openai', model: 'gpt-6.2-sol', tokens: { input: 272000 } }), {});
    expect(base.costUsd).toBeCloseTo((272000 * 2) / M, 9);
    const lc = priceRecord(rec({ provider: 'openai', model: 'gpt-6.2-sol', tokens: { input: 272001, output: M } }), {});
    expect(lc.costUsd).toBeCloseTo((272001 * 4) / M + 15, 9);
  });

  test('gemini 3.1 pro >200K', () => {
    const base = priceRecord(
      rec({ provider: 'google', model: 'gemini-3.1-pro-preview', tokens: { input: 200000 } }),
      {},
    );
    expect(base.costUsd).toBeCloseTo(0.4, 9);
    const lc = priceRecord(
      rec({
        provider: 'google',
        model: 'gemini-3.1-pro-preview',
        tokens: { input: 150000, cacheRead: 50001, output: M },
      }),
      {},
    );
    expect(lc.costUsd).toBeCloseTo((150000 * 4) / M + (50001 * 0.4) / M + 18, 9);
  });
});

describe('date validity windows', () => {
  test('gemini 3.8 flash price doubles on 2027-01-01', () => {
    const t = { input: M, cacheRead: M, output: M };
    const before = priceRecord(
      rec({ provider: 'google', model: 'gemini-3.8-flash', date: '2026-12-31', tokens: t }),
      {},
    );
    const after = priceRecord(
      rec({ provider: 'google', model: 'gemini-3.8-flash', date: '2027-01-01', tokens: t }),
      {},
    );
    expect(before.costUsd).toBeCloseTo(0.75 + 0.075 + 3.75, 9);
    expect(before.source).toBe('computed');
    expect(after.costUsd).toBeCloseTo(1.5 + 0.15 + 7.5, 9);
    expect(after.source).toBe('computed');
    const f36 = priceRecord(rec({ provider: 'google', model: 'gemini-3.6-flash', date: '2027-03-01', tokens: t }), {});
    expect(f36.costUsd).toBeCloseTo(9.15, 9);
  });

  test('record outside validFrom/validUntil window falls back to default', () => {
    const cfg = {
      costs: {
        modelRates: {
          'win-model': {
            provider: 'x',
            input: 100,
            cacheWrite5m: 0,
            cacheWrite1h: 0,
            cacheRead: 0,
            output: 0,
            validFrom: '2026-06-01',
            validUntil: '2026-06-30',
          },
        },
      },
    };
    const inside = priceRecord(rec({ model: 'win-model', date: '2026-06-15', tokens: { input: M } }), cfg);
    expect(inside).toEqual({ costUsd: 100, source: 'computed' });
    for (const date of ['2026-05-31', '2026-07-01']) {
      expect(priceRecord(rec({ model: 'win-model', date, tokens: { input: M } }), cfg)).toEqual({
        costUsd: 3,
        source: 'fallback',
      });
    }
  });

  test('config array entries support custom time-bounded prices', () => {
    const cfg = {
      costs: {
        modelRates: {
          x: [
            {
              provider: 'x',
              input: 1,
              cacheWrite5m: 0,
              cacheWrite1h: 0,
              cacheRead: 0,
              output: 0,
              validUntil: '2026-12-31',
            },
            {
              provider: 'x',
              input: 2,
              cacheWrite5m: 0,
              cacheWrite1h: 0,
              cacheRead: 0,
              output: 0,
              validFrom: '2027-01-01',
            },
          ],
        },
      },
    };
    expect(priceRecord(rec({ model: 'x', date: '2027-02-01', tokens: { input: M } }), cfg).costUsd).toBe(2);
  });

  test('deprecatesOn does not change pricing', () => {
    const out = priceRecord(
      rec({ provider: 'google', model: 'gemini-4-argon', date: '2027-02-01', tokens: { input: M } }),
      {},
    );
    expect(out).toEqual({ costUsd: 4, source: 'computed' });
  });
});

describe('priceRecords', () => {
  test('mixed models in one session yield two rows with summed tokens', () => {
    const rows = priceRecords(
      [
        rec({ tokens: { input: M, output: 1000 } }),
        rec({ tokens: { input: M, output: 1000 } }),
        rec({ model: 'claude-haiku-4-5-20251001', tokens: { input: M } }),
        rec({ sessionId: 's2', tokens: { input: M } }),
      ],
      {},
    );
    expect(rows).toHaveLength(3);
    const s1 = rows.find((r) => r.sessionId === 's1' && r.model === 'claude-sonnet-4-6');
    expect(s1.tokens).toEqual({ input: 2 * M, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 2000 });
    expect(s1.costUsd).toBeCloseTo(6.03, 6);
    expect(s1).toMatchObject({
      provider: 'anthropic',
      harness: 'claude-code',
      date: '2026-12-07',
      branch: 'main',
      source: 'computed',
    });
    const h = rows.find((r) => r.model === 'claude-haiku-4-5-20251001');
    expect(h.costUsd).toBe(1);
  });

  test('long-context priced per request before aggregation', () => {
    const rows = priceRecords(
      Array.from({ length: 40 }, () => rec({ model: 'claude-haiku-5-5', tokens: { input: 80000 } })),
      {},
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].costUsd).toBeCloseTo(0.32, 6);
  });

  test('aggregated source is least trusted', () => {
    const rows = priceRecords(
      [rec({ tokens: { input: 1 } }), rec({ granularity: 'session', tokens: { input: 1 } }), rec({ measured: false })],
      {},
    );
    expect(rows[0].source).toBe('unmeasured');
    const rows2 = priceRecords(
      [rec({ tokens: { input: 1 } }), rec({ granularity: 'session', tokens: { input: 1 } })],
      {},
      { verified: false },
    );
    expect(rows2[0].source).toBe('computed-approx');
    const rows3 = priceRecords([rec({ tokens: { input: 1 } })], {}, { verified: false });
    expect(rows3[0].source).toBe('computed-unverified');
  });

  test('unmeasured record adds no tokens or cost but marks the row', () => {
    const rows = priceRecords([rec({ measured: false, tokens: { input: 999 } }), rec({ tokens: { input: M } })], {});
    expect(rows).toHaveLength(1);
    expect(rows[0].tokens.input).toBe(M);
    expect(rows[0].costUsd).toBe(3);
    expect(rows[0].source).toBe('unmeasured');
  });

  test('null model is priced at defaultModel rates but labelled "unknown" (ENH-0007 final review)', () => {
    const rows = priceRecords([rec({ model: null, tokens: { input: M } })], {});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ model: 'unknown', costUsd: 3, source: 'fallback' });
    const undef = priceRecords([rec({ model: undefined, tokens: { input: M } })], {});
    expect(undef[0]).toMatchObject({ model: 'unknown', costUsd: 3, source: 'fallback' });
  });

  test('a null-model record never shares a key with a real default-model record', () => {
    const rows = priceRecords([rec({ model: null }), rec({ model: 'claude-sonnet-4-6' })], {});
    expect(rows.map((r) => r.model).sort()).toEqual(['claude-sonnet-4-6', 'unknown']);
  });

  test('non-integer token counts are rounded, not treated as unmeasured', () => {
    const rows = priceRecords([rec({ tokens: { input: 1.6, output: 0.4, cacheRead: 2.5 } })], {});
    expect(rows[0].tokens).toMatchObject({ input: 2, output: 0, cacheRead: 3 });
    expect(rows[0].source).not.toBe('unmeasured');
    expect(Number.isInteger(rows[0].tokens.input)).toBe(true);
    // negative / non-finite remain invalid
    expect(priceRecords([rec({ tokens: { input: -1 } })], {})[0].source).toBe('unmeasured');
    expect(priceRecords([rec({ tokens: { input: NaN } })], {})[0].source).toBe('unmeasured');
  });

  test('empty / non-array input returns []', () => {
    expect(priceRecords([], {})).toEqual([]);
    expect(priceRecords(undefined, {})).toEqual([]);
  });

  test('costUsd rounded to 6 decimals', () => {
    const rows = priceRecords(
      [rec({ tokens: { input: 1 } }), rec({ tokens: { input: 1 } }), rec({ tokens: { input: 1 } })],
      {},
    );
    expect(rows[0].costUsd).toBe(0.000009);
  });
});

describe('hardening: partial and malformed config', () => {
  const partial = { provider: 'openai', input: 2, cacheRead: 0.1, output: 10 };

  test('documented partial override (no cacheWrite fields) prices without NaN', () => {
    const cfg = { costs: { modelRates: { 'gpt-x': partial } } };
    const out = priceRecord(
      rec({ provider: 'openai', model: 'gpt-x', tokens: { input: M, cacheRead: M, output: M } }),
      cfg,
    );
    expect(out.costUsd).toBeCloseTo(12.1, 9);
    expect(out.source).toBe('computed');
  });

  test('anthropic entry missing cacheWrite fields is unknown -> fallback, not NaN', () => {
    const cfg = { costs: { modelRates: { 'a-x': { provider: 'anthropic', input: 1, cacheRead: 1, output: 1 } } } };
    const out = priceRecord(rec({ model: 'a-x', tokens: { input: M } }), cfg);
    expect(out).toEqual({ costUsd: 3, source: 'fallback' });
  });

  test.each([
    ['NaN', NaN],
    ['string', '2'],
    ['negative', -1],
  ])('non-finite/invalid rate (%s) -> fallback', (_n, bad) => {
    const cfg = { costs: { modelRates: { bad: { ...partial, input: bad } } } };
    const out = priceRecord(rec({ model: 'bad', tokens: { input: M } }), cfg);
    expect(out).toEqual({ costUsd: 3, source: 'fallback' });
    expect(Number.isNaN(out.costUsd)).toBe(false);
  });

  test('invalid longContext block is ignored, base rate used', () => {
    const cfg = { costs: { modelRates: { lc: { ...partial, longContext: { overTokens: 'x', input: 5 } } } } };
    const out = priceRecord(rec({ provider: 'openai', model: 'lc', tokens: { input: 500000 } }), cfg);
    expect(out.costUsd).toBeCloseTo(1, 9);
  });

  test('null modelRates entry is skipped without throwing', () => {
    const cfg = { costs: { modelRates: { nothing: null, 'claude-opus-5-5': null } } };
    expect(() => loadRates(cfg)).not.toThrow();
    expect(loadRates(cfg).models['claude-opus-5-5']).toBeDefined();
    expect(priceRecord(rec({ model: 'nothing', tokens: { input: M } }), cfg).source).toBe('fallback');
  });

  test.each([
    ['unknown id', 'does-not-exist'],
    ['non-string', 42],
  ])('defaultModel %s falls back to claude-sonnet-4-6 without throwing', (_n, dm) => {
    const cfg = { costs: { defaultModel: dm } };
    expect(loadRates(cfg).defaultModel).toBe('claude-sonnet-4-6');
    expect(priceRecord(rec({ model: 'nope', tokens: { input: M } }), cfg)).toEqual({
      costUsd: 3,
      source: 'fallback',
    });
  });

  test('malformed costs / modelRates containers do not throw', () => {
    expect(() => loadRates({ costs: 'oops' })).not.toThrow();
    expect(() => loadRates({ costs: { modelRates: [1, 2], serviceTierMultipliers: 5 } })).not.toThrow();
  });

  test('overriding the shipped default model with garbage still prices', () => {
    const cfg = { costs: { modelRates: { 'claude-sonnet-4-6': { input: 'x' } } } };
    expect(priceRecord(rec({ model: 'nope', tokens: { input: M } }), cfg)).toEqual({
      costUsd: 3,
      source: 'fallback',
    });
  });
});

describe('openai long-context cached rate (inferred 2x)', () => {
  test('gpt-6.2-sol long-context cacheRead is 2x base (0.2)', () => {
    const { models } = loadRates({});
    expect(models['gpt-6.2-sol'].longContext.cacheRead).toBeCloseTo(0.2, 9);
    expect(models['gpt-6.2-sol'].longContext._note).toMatch(/inferred/);
    const out = priceRecord(
      rec({ provider: 'openai', model: 'gpt-6.2-sol', tokens: { input: 100000, cacheRead: 200000 } }),
      {},
    );
    expect(out.costUsd).toBeCloseTo((100000 * 4 + 200000 * 0.2) / M, 9);
  });

  test('models without a published cached rate use long-context input rate', () => {
    const { models } = loadRates({});
    expect(models['gpt-5.5-pro'].longContext.cacheRead).toBe(60);
  });

  test('every openai long-context block has cacheRead = 2x base cacheRead or input', () => {
    const { models } = loadRates({});
    for (const [id, r] of Object.entries(models)) {
      if (r.provider !== 'openai' || !r.longContext) continue;
      const expected = r.cacheRead === r.input ? r.longContext.input : r.cacheRead * 2;
      expect(r.longContext.cacheRead).toBeCloseTo(expected, 9);
      expect(id).toBeTruthy();
    }
  });

  test('flash-lite guessed ids are marked unverified', () => {
    const { models } = loadRates({});
    expect(models['gemini-3.5-flash-lite']._note).toBe('id unverified');
    expect(models['gemini-3.1-flash-lite']._note).toBe('id unverified');
  });
});

describe('date handling and robustness', () => {
  const t = { input: M };
  const g = (date) => priceRecord(rec({ provider: 'google', model: 'gemini-3.8-flash', date, tokens: t }), {});

  test('ISO timestamp date is normalised to YYYY-MM-DD', () => {
    expect(g('2027-01-01T05:00:00Z').costUsd).toBeCloseTo(1.5, 9);
    expect(g('2026-12-31T23:59:59Z').costUsd).toBeCloseTo(0.75, 9);
  });

  test.each([[undefined], [null], ['garbage'], ['']])('unusable date %p uses current (no validUntil) price', (d) => {
    const out = g(d);
    expect(out.costUsd).toBeCloseTo(1.5, 9);
    expect(out.source).toBe('computed');
  });

  test('priceRecords skips null / non-object elements', () => {
    const rows = priceRecords([null, undefined, 5, 'x', rec({ tokens: { input: M } })], {});
    expect(rows).toHaveLength(1);
    expect(rows[0].costUsd).toBe(3);
  });

  test('priceRecords loads rates once for the whole batch', () => {
    const cfg = {};
    let reads = 0;
    Object.defineProperty(cfg, 'costs', { get: () => (reads++, {}) });
    priceRecords([rec({ tokens: { input: 1 } }), rec({ tokens: { input: 2 } }), rec({ tokens: { input: 3 } })], cfg);
    expect(reads).toBeLessThanOrEqual(2); // loadRates reads config.costs a bounded number of times, not per record
  });
});

describe('verifiedAt validation', () => {
  const base = { provider: 'openai', input: 1, cacheRead: 0.1, output: 2 };
  const load = (v) => loadRates({ costs: { modelRates: { x: { ...base, ...v } } } }).models.x;

  test('keeps a valid verifiedAt', () => {
    expect(load({ verifiedAt: '2026-12-01' }).verifiedAt).toBe('2026-12-01');
  });

  test.each(['2026-13-45', '2026-02-30', '12/01/2026', 20261201, null, '2026-12-01T00:00:00Z'])(
    'strips invalid verifiedAt %p but keeps the entry',
    (bad) => {
      const r = load({ verifiedAt: bad });
      expect(r).toBeDefined();
      expect(r.input).toBe(1);
      expect('verifiedAt' in r).toBe(false);
    },
  );
});
