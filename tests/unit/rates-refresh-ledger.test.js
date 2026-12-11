'use strict';

/**
 * ENH-0016 / US-0296 (TASK-0114): a rate refresh never re-prices ledger rows.
 * A rate change applies from its validFrom forward: records dated before it keep the old price,
 * records dated on or after it use the new one, and rollups of stored rows do not move.
 * Pure: no clock, no network, no files.
 */

const { priceRecord, resolveRate, loadRates } = require('../../tools/lib/pricing');
const { rollupCostByModel, rollupCostByHarness } = require('../../tools/lib/compute-costs');
const { validateProposal, deriveTokenizers } = require('../../tools/lib/rates-proposal');
const { applyProposal } = require('../../tools/lib/rates-apply');

const ID = 'claude-ledger-test-1';
const FETCHED = '2026-12-10';
const EFFECTIVE = '2026-12-10';
const OLD = { input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75, cacheWrite1h: 6 };
const NEW = { input: 4, output: 20, cacheRead: 0.4, cacheWrite5m: 5, cacheWrite1h: 8 };
const TOKENS = { input: 1_000_000, output: 100_000, cacheRead: 2_000_000, cacheWrite5m: 0, cacheWrite1h: 0 };

// Installer config: the model is an override with a single bare (undated) entry.
const CONFIG = {
  costs: {
    modelRates: {
      [ID]: { provider: 'anthropic', tokenizer: 'claude-4', ...OLD, verifiedAt: '2026-11-01' },
    },
  },
};

const record = (date, sessionId) => ({
  sessionId,
  model: ID,
  provider: 'anthropic',
  harness: 'claude-code',
  date,
  tokens: TOKENS,
});

/** Ledger rows as stored today: priced once, at write time, under the old table. */
function ledgerRow(rec) {
  const { costUsd, source } = priceRecord(rec, CONFIG);
  return {
    date: rec.date,
    sessionId: rec.sessionId,
    branch: 'main',
    model: rec.model,
    provider: rec.provider,
    harness: rec.harness,
    inputTokens: rec.tokens.input,
    outputTokens: rec.tokens.output,
    cacheReadTokens: rec.tokens.cacheRead,
    costUsd,
    costSource: source,
    malformed: false,
  };
}

function refreshedConfig() {
  const overrides = CONFIG.costs.modelRates;
  const table = loadRates(CONFIG).models;
  const v = validateProposal(
    {
      fetchedAt: FETCHED,
      models: [
        {
          id: ID,
          provider: 'anthropic',
          rates: NEW,
          effectiveDate: EFFECTIVE,
          sources: [{ url: 'https://platform.claude.com/docs/en/about-claude/pricing', snippet: 'Input $4 / MTok' }],
        },
      ],
    },
    { table, today: '2026-12-11', tokenizers: deriveTokenizers(table) },
  );
  expect(v.errors || []).toEqual([]);
  expect(v.ok).toBe(true);
  const result = applyProposal(overrides, v.models, { fetchedAt: FETCHED, target: 'config', shipped: {} });
  return { costs: { modelRates: { ...overrides, ...result.table } } };
}

// 1M in * $3 + 100k out * $15 + 2M cacheRead * $0.3 = 3 + 1.5 + 0.6 = 5.1 under OLD
// 1M in * $4 + 100k out * $20 + 2M cacheRead * $0.4 = 4 + 2 + 0.8 = 6.8 under NEW
const OLD_COST = 5.1;
const NEW_COST = 6.8;

describe('rate refresh never re-prices the ledger (ENH-0016)', () => {
  const rows = [
    ledgerRow(record('2026-12-08', 's-1')),
    ledgerRow(record('2026-12-09', 's-2')),
    ledgerRow(record('2026-12-09', 's-3')),
  ];

  it('prices the fixture rows at the old rate', () => {
    expect(rows.map((r) => r.costUsd)).toEqual([OLD_COST, OLD_COST, OLD_COST].map((c) => expect.closeTo(c, 9)));
  });

  // Structural check: rollups read the stored row costs, so they cannot change by construction.
  // The re-pricing guard itself is the three tests after this one (historical records, new records, before D).
  it('structural: rollups sum stored row costs, so they are identical after a refresh', () => {
    const beforeModel = rollupCostByModel(rows, loadRates(CONFIG).models);
    const beforeHarness = rollupCostByHarness(rows);
    const next = refreshedConfig();

    const afterModel = rollupCostByModel(rows, loadRates(next).models);
    expect(afterModel).toEqual(beforeModel);
    expect(rollupCostByHarness(rows)).toEqual(beforeHarness);
    expect(afterModel).toHaveLength(1);
    expect(afterModel[0].costUsd).toBeCloseTo(3 * OLD_COST, 6);
  });

  it('would price the same historical records identically under the refreshed table (history closed at D-1)', () => {
    const next = refreshedConfig();
    for (const row of rows) {
      const rec = record(row.date, row.sessionId);
      expect(priceRecord(rec, next).costUsd).toBeCloseTo(row.costUsd, 9);
    }
    expect(resolveRate(loadRates(next).models, ID, '2026-12-09')).toMatchObject({ ...OLD, validUntil: '2026-12-09' });
  });

  it('prices a NEW record dated on or after the effective date at the new rate', () => {
    const next = refreshedConfig();
    expect(priceRecord(record(EFFECTIVE, 's-new'), next).costUsd).toBeCloseTo(NEW_COST, 9);
    expect(priceRecord(record('2026-12-20', 's-new2'), next).costUsd).toBeCloseTo(NEW_COST, 9);
  });

  it('prices a record dated before the effective date at the old rate', () => {
    const next = refreshedConfig();
    expect(priceRecord(record('2026-12-09', 's-old'), next).costUsd).toBeCloseTo(OLD_COST, 9);
  });

  it('leaves the pre-refresh config untouched (the apply engine does not mutate its input)', () => {
    const snapshot = JSON.stringify(CONFIG);
    refreshedConfig();
    expect(JSON.stringify(CONFIG)).toBe(snapshot);
  });
});
