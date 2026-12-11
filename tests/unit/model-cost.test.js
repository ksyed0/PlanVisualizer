'use strict';
const { buildModelCost } = require('../../tools/lib/model-cost');
const { tokenMixWithSource, tokenMix, DEFAULT_TOKEN_MIX } = require('../../tools/lib/compute-costs');

const NOW = new Date('2026-12-07T00:00:00Z');
const row = (o = {}) => ({
  date: '2026-12-01',
  sessionId: 's1',
  model: 'claude-sonnet-4-6',
  provider: 'anthropic',
  harness: 'claude-code',
  costSource: 'computed',
  costUsd: 1,
  inputTokens: 100,
  cacheReadTokens: 700,
  outputTokens: 200,
  ...o,
});

describe('buildModelCost', () => {
  it('empty ledger: no rollups, default mix flagged, baseline present', () => {
    const m = buildModelCost([], {}, NOW);
    expect(m.rollups).toEqual([]);
    expect(m.byHarness).toEqual([]);
    expect(m.basis.mixSource).toBe('default');
    expect(m.basis.mix).toEqual(DEFAULT_TOKEN_MIX);
    expect(typeof m.basis.baseline).toBe('string');
  });

  it('legacy-only ledger outside the window: one legacy row, default mix', () => {
    const m = buildModelCost(
      [row({ date: '2026-06-30', model: 'unknown (legacy)', costSource: 'legacy', harness: 'claude-code' })],
      {},
      NOW,
    );
    expect(m.rollups).toHaveLength(1);
    expect(m.rollups[0].key).toBe('unknown (legacy)');
    expect(m.rollups[0].flags.legacy).toBe(true);
    expect(m.basis.mixSource).toBe('default');
  });

  it('mixed models: ledger mix, per-model and per-harness rollups, config baseline', () => {
    const rows = [row(), row({ sessionId: 's2', model: 'claude-opus-4-7', costUsd: 5, harness: 'pi' })];
    const m = buildModelCost(rows, { costs: { defaultModel: 'claude-opus-4-7' } }, NOW);
    expect(m.rollups.map((r) => r.key).sort()).toEqual(['claude-opus-4-7', 'claude-sonnet-4-6']);
    expect(m.byHarness.map((r) => r.key).sort()).toEqual(['claude-code', 'pi']);
    expect(m.basis.mixSource).toBe('ledger');
    expect(m.basis.baseline).toBe('claude-opus-4-7');
    const sum = m.basis.mix.input + m.basis.mix.cacheRead + m.basis.mix.output;
    expect(sum).toBeCloseTo(1, 10);
  });

  it('ignores malformed rows', () => {
    const m = buildModelCost([row({ malformed: true }), row({ sessionId: 's9', model: 'claude-opus-4-7' })], {}, NOW);
    expect(m.rollups.map((r) => r.key)).toEqual(['claude-opus-4-7']);
  });
});

describe('tokenMixWithSource', () => {
  it('reports ledger vs default and keeps tokenMix shape', () => {
    expect(tokenMixWithSource([row()], { now: NOW }).source).toBe('ledger');
    expect(tokenMixWithSource([], { now: NOW }).source).toBe('default');
    expect(tokenMix([], { now: NOW })).toEqual(DEFAULT_TOKEN_MIX);
  });

  describe('currency (US-0295)', () => {
    const cfg = {
      costs: {
        modelRates: { 'claude-sonnet-4-6': { input: 3, cacheRead: 0.3, output: 15, verifiedAt: '2026-11-20' } },
      },
    };
    it('null when no in-use models (only legacy / outside window)', () => {
      expect(buildModelCost([], {}, NOW).currency).toBeNull();
      expect(buildModelCost([row({ date: '2026-01-01' })], {}, NOW).currency).toBeNull();
      expect(buildModelCost([row({ model: 'unknown (legacy)' })], {}, NOW).currency).toBeNull();
    });
    it('shape over in-use models; unverified -> null oldest', () => {
      const m = buildModelCost([row()], {}, NOW);
      expect(m.currency).toEqual({ oldestVerifiedAt: null, staleCount: 1, superseded: [] });
    });
    const SHIPPED = require('../../tools/lib/default-rates.json').models['claude-sonnet-4-6'];
    const one = (cfg) => buildModelCost([row()], cfg, NOW).currency;
    it('same values, different key order is not an override: not superseded; ratesVerified stamp honoured', () => {
      const reordered = Object.fromEntries(Object.entries(SHIPPED).reverse());
      const c = one({
        costs: { modelRates: { 'claude-sonnet-4-6': reordered }, ratesVerified: { 'claude-sonnet-4-6': '2026-12-01' } },
      });
      expect(c.oldestVerifiedAt).toBe('2026-12-01');
      expect(c.staleCount).toBe(0);
      expect(c.superseded).toEqual([]);
    });
    it('ratesVerified alone marks an unchanged shipped model current', () => {
      const c = one({ costs: { ratesVerified: { 'claude-sonnet-4-6': '2026-12-05' } } });
      expect(c.staleCount).toBe(0);
      expect(c.oldestVerifiedAt).toBe('2026-12-05');
    });
    it('real superseded override shows in superseded', () => {
      const c = one({ costs: { modelRates: { 'claude-sonnet-4-6': { ...SHIPPED, input: SHIPPED.input + 1 } } } });
      expect(c.superseded).toEqual(['claude-sonnet-4-6']);
    });
    it('valid ratesVerified stamp on a differing override is honoured', () => {
      const c = one({
        costs: {
          modelRates: { 'claude-sonnet-4-6': { ...SHIPPED, input: SHIPPED.input + 1 } },
          ratesVerified: { 'claude-sonnet-4-6': '2026-12-02' },
        },
      });
      expect(c.oldestVerifiedAt).toBe('2026-12-02');
      expect(c.staleCount).toBe(0);
    });
    it('malformed ratesVerified and missing costs do not throw', () => {
      expect(() => one({ costs: { ratesVerified: 'nope' } })).not.toThrow();
      expect(() => one({ costs: { ratesVerified: { 'claude-sonnet-4-6': 5 } } })).not.toThrow();
      expect(() => one({})).not.toThrow();
    });
    it('oldest verifiedAt among in-use models; no config.costs tolerated', () => {
      const m = buildModelCost([row()], cfg, NOW);
      expect(m.currency.oldestVerifiedAt).toBe('2026-11-20');
      expect(m.currency.staleCount).toBe(0);
      expect(m.currency.superseded).toEqual(expect.any(Array));
    });
  });
});
