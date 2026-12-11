'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { lintRates, ACTION_PREFIX, actionLine } = require('../../tools/lib/repository/validators/rates');
const { classify } = require('../../tools/lib/repository/validation');
const { staleModels } = require('../../tools/lib/rates-currency');
const { loadRates } = require('../../tools/lib/pricing');
const DEFAULT_RATES = require('../../tools/lib/default-rates.json');

const NOW = new Date('2026-12-09T12:00:00Z');
const r = (over = {}) => ({
  provider: 'openai',
  input: 1,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  cacheRead: 0.1,
  output: 2,
  ...over,
});
const row = (date, id, model) =>
  `| ${date} | ${id} | feature/x | 100 | 50 | 10 | 0.5 | ${model} | openai | codex | computed |`;

function makeProject({ modelRates = {}, rows = [], ledger = true, extraCosts = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rates-lint-'));
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'plan-visualizer.config.json'),
    JSON.stringify({ costs: { modelRates, ...extraCosts } }),
  );
  if (ledger) fs.writeFileSync(path.join(root, 'docs', 'AI_COST_LOG.md'), `# Log\n\n${rows.join('\n')}\n`);
  return root;
}

describe('lintRates', () => {
  test('one aggregated rates-stale violation listing every stale used model', () => {
    const root = makeProject({
      modelRates: {
        'old-a': r({ verifiedAt: '2026-01-01' }),
        'old-b': r({ verifiedAt: '2026-02-01' }),
        fresh: r({ verifiedAt: '2026-12-01' }),
      },
      rows: [row('2026-12-08', 's1', 'old-a'), row('2026-12-08', 's2', 'old-b'), row('2026-12-08', 's3', 'fresh')],
    });
    const v = lintRates({ root, now: NOW });
    const stale = v.filter((x) => x.code === 'rates-stale');
    expect(stale).toHaveLength(1);
    expect(stale[0].models.map((m) => m.id).sort()).toEqual(['old-a', 'old-b']);
    expect(stale[0].models[0]).toEqual(
      expect.objectContaining({ ageDays: expect.any(Number), verifiedAt: expect.any(String) }),
    );
    expect(typeof stale[0].message).toBe('string');
  });

  test('no violations when everything in use is fresh', () => {
    const root = makeProject({
      modelRates: { fresh: r({ verifiedAt: '2026-12-01' }) },
      rows: [row('2026-12-08', 's1', 'fresh')],
    });
    expect(lintRates({ root, now: NOW })).toEqual([]);
  });

  test('ledger rows older than ratesMaxAgeDays and legacy rows do not count as used', () => {
    const root = makeProject({
      modelRates: { 'old-a': r({ verifiedAt: '2026-01-01' }) },
      rows: [row('2026-01-05', 's1', 'old-a'), '| 2026-12-08 | s9 | feature/x | 1 | 1 | 1 | 0.1 |'],
    });
    expect(lintRates({ root, now: NOW })).toEqual([]);
  });

  test('an in-use "id unverified" shipped model raises no rates-stale', () => {
    const root = makeProject({ rows: [row('2026-12-08', 's1', 'gemini-3.5-flash-lite')] });
    expect(lintRates({ root, now: NOW }).filter((x) => x.code === 'rates-stale')).toEqual([]);
  });

  test('missing ledger file does not crash', () => {
    const root = makeProject({ ledger: false });
    expect(lintRates({ root, now: NOW })).toEqual([]);
  });

  test('missing or invalid config does not crash', () => {
    const root = makeProject({ ledger: false });
    fs.writeFileSync(path.join(root, 'plan-visualizer.config.json'), '{not json');
    expect(() => lintRates({ root, now: NOW })).not.toThrow();
  });

  test('rates-override-superseded: one per id when an unverified config override differs from the shipped rate', () => {
    const shippedId = Object.keys(DEFAULT_RATES.models)[0];
    const shipped = loadRates({}).models[shippedId];
    const entry = Array.isArray(shipped) ? shipped[shipped.length - 1] : shipped;
    const unstamped = { ...entry };
    delete unstamped.verifiedAt;
    const root = makeProject({
      modelRates: { [shippedId]: { ...unstamped, input: entry.input + 1 } },
      rows: [row('2026-12-08', 's1', shippedId)],
    });
    const v = lintRates({ root, now: NOW });
    expect(v.filter((x) => x.code === 'rates-override-superseded')).toEqual([
      { code: 'rates-override-superseded', id: shippedId },
    ]);
  });

  test('rates-override-superseded: not raised for a differing override verified after the shipped entry', () => {
    const shippedId = Object.keys(DEFAULT_RATES.models)[0];
    const shipped = loadRates({}).models[shippedId];
    const entry = Array.isArray(shipped) ? shipped[shipped.length - 1] : shipped;
    const root = makeProject({
      modelRates: { [shippedId]: { ...entry, input: entry.input + 1, verifiedAt: '2026-12-01' } },
      rows: [row('2026-12-08', 's1', shippedId)],
    });
    expect(lintRates({ root, now: NOW }).filter((x) => x.code === 'rates-override-superseded')).toEqual([]);
  });

  test('rates-history-invalid: raw config history with a gap is reported with source config', () => {
    const root = makeProject({
      modelRates: {
        hist: [
          r({ validFrom: '2026-01-01', validUntil: '2026-03-31', verifiedAt: '2026-12-01' }),
          r({ validFrom: '2026-05-01', verifiedAt: '2026-12-01' }),
        ],
      },
    });
    const v = lintRates({ root, now: NOW });
    expect(v.filter((x) => x.code === 'rates-history-invalid')).toContainEqual({
      code: 'rates-history-invalid',
      id: 'hist',
      problem: 'gap',
      source: 'config',
    });
  });

  test('the repo shipped defaults produce no rates-history-invalid', () => {
    const root = makeProject({});
    expect(lintRates({ root, now: NOW }).filter((x) => x.code === 'rates-history-invalid')).toEqual([]);
  });
});

describe('lint / caption parity and window', () => {
  const { buildModelCost } = require('../../tools/lib/model-cost');
  const { parseCostLog } = require('../../tools/lib/parse-cost-log');
  test('unmeasured placeholder under another model counts identically in lint and caption', () => {
    const rows = [
      row('2026-12-08', 's1', 'real'),
      '| 2026-12-08 | s1 | feature/x | 0 | 0 | 0 | 0 | placeholder | openai | codex | unmeasured |',
    ];
    const modelRates = { real: r({ verifiedAt: '2026-01-01' }), placeholder: r({ verifiedAt: '2026-01-01' }) };
    const root = makeProject({ modelRates, rows });
    const stale = lintRates({ root, now: NOW }).find((v) => v.code === 'rates-stale');
    const cur = buildModelCost(parseCostLog(rows.join('\n')), { costs: { modelRates } }, NOW).currency;
    expect(stale.models.map((m) => m.id)).toEqual(['real']);
    expect(cur.staleCount).toBe(1);
  });
  test('ledger window boundary: maxAgeDays old counts, maxAgeDays+1 does not, future counts', () => {
    const modelRates = Object.fromEntries(['edge', 'out', 'future'].map((m) => [m, r({ verifiedAt: '2026-01-01' })]));
    const root = makeProject({
      modelRates,
      rows: [row('2026-11-09', 's1', 'edge'), row('2026-11-08', 's2', 'out'), row('2027-01-01', 's3', 'future')],
    });
    const stale = lintRates({ root, now: NOW }).find((v) => v.code === 'rates-stale');
    expect(stale.models.map((m) => m.id).sort()).toEqual(['edge', 'future']);
  });
});

describe('classification and action line', () => {
  test('all three codes are WARNING tier', () => {
    for (const code of ['rates-stale', 'rates-override-superseded', 'rates-history-invalid']) {
      expect(classify({ code })).toBe('warning');
    }
  });

  test('action line has the exact imperative prefix and ask-user suffix', () => {
    expect(ACTION_PREFIX).toBe('ACTION: rates are stale for');
    expect(actionLine(['a', 'b'])).toBe(
      'ACTION: rates are stale for a, b; ask the user whether to refresh now (see docs/RATE_REFRESH.md)',
    );
  });
});

describe('staleModels verified lookup is own-property guarded', () => {
  test('ids like __proto__ / constructor never read inherited values', () => {
    const rates = { constructor: r(), toString: r() };
    const verified = Object.create({ constructor: '2026-12-08', toString: '2026-12-08' });
    const res = staleModels(rates, NOW, {
      maxAgeDays: 30,
      usedIds: new Set(['constructor', 'toString']),
      shipped: {},
      verified,
    });
    expect(res.stale.map((s) => s.id).sort()).toEqual(['constructor', 'toString']);
  });
});
