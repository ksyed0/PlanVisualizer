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
});
