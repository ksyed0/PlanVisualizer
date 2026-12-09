'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const rc = require('../../tools/lib/reported-cost');
const { ingest } = require('../../tools/ingest-usage');
const { rollupCostByModel, computeDrift } = require('../../tools/lib/compute-costs');
const { buildModelCost } = require('../../tools/lib/model-cost');

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reported-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const rec = (o = {}) => ({
  harness: 'pi',
  provider: 'openai',
  sessionId: 's1',
  date: '2026-12-01',
  branch: 'feature/x',
  model: 'gpt-5',
  serviceTier: 'standard',
  reportedCostUsd: 0.5,
  granularity: 'request',
  tokens: { input: 10, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 5, output: 20 },
  measured: true,
  ...o,
});

describe('collectReported', () => {
  it('sums per (session, model) and keeps only finite values >= 0', () => {
    const m = rc.collectReported([
      rec({ reportedCostUsd: 0.25 }),
      rec({ reportedCostUsd: 0.5 }),
      rec({ sessionId: 's2', reportedCostUsd: NaN }),
      rec({ sessionId: 's3', reportedCostUsd: -1 }),
      rec({ sessionId: 's4', reportedCostUsd: Infinity }),
      rec({ sessionId: 's5', reportedCostUsd: '1' }),
      rec({ sessionId: 's6', model: null, reportedCostUsd: 1 }),
      rec({ sessionId: 's7', reportedCostUsd: 0 }),
    ]);
    expect([...m.keys()]).toEqual(['s1|gpt-5', 's7|gpt-5']);
    expect(m.get('s1|gpt-5')).toEqual({ reportedCostUsd: 0.75, harness: 'pi' });
    expect(m.get('s7|gpt-5').reportedCostUsd).toBe(0);
  });

  it('records no entry when only some records of a (session, model) carry a reported cost', () => {
    const m = rc.collectReported([
      rec({ reportedCostUsd: 0.25 }),
      rec({ reportedCostUsd: null }),
      rec({ sessionId: 'full', reportedCostUsd: 0.1 }),
      rec({ sessionId: 'full', reportedCostUsd: 0.2 }),
    ]);
    expect([...m.keys()]).toEqual(['full|gpt-5']);
    expect(m.get('full|gpt-5').reportedCostUsd).toBeCloseTo(0.3, 6);
  });

  it('uses the ledger-safe session id', () => {
    const m = rc.collectReported([rec({ sessionId: 'a|b c' })]);
    expect([...m.keys()][0]).toBe(`${require('../../tools/lib/ledger-writer').safeSessionId('a|b c')}|gpt-5`);
  });

  it('tolerates non-array input', () => {
    expect(rc.collectReported(undefined).size).toBe(0);
  });
});

describe('updateSidecar / loadReported', () => {
  const file = () => path.join(dir, 'sub', '.cost-reported.json');
  const NOW1 = new Date('2026-12-07T00:00:00Z');
  const NOW2 = new Date('2026-12-08T00:00:00Z');
  const collected = (o) => new Map(Object.entries(o));

  it('writes sorted keys, creates the directory, and is idempotent', () => {
    const c = collected({ 'b|m': { reportedCostUsd: 2, harness: 'pi' }, 'a|m': { reportedCostUsd: 1, harness: 'pi' } });
    expect(rc.updateSidecar(file(), c, NOW1)).toEqual({ written: true, changed: 2 });
    const first = fs.readFileSync(file(), 'utf8');
    expect(Object.keys(JSON.parse(first))).toEqual(['a|m', 'b|m']);
    expect(JSON.parse(first)['a|m']).toEqual({ reportedCostUsd: 1, harness: 'pi', updatedAt: NOW1.toISOString() });
    expect(rc.updateSidecar(file(), c, NOW2)).toEqual({ written: false, changed: 0 });
    expect(fs.readFileSync(file(), 'utf8')).toBe(first);
  });

  it('merges: updates changed values, keeps others, adds new', () => {
    rc.updateSidecar(file(), collected({ 'a|m': { reportedCostUsd: 1, harness: 'pi' } }), NOW1);
    rc.updateSidecar(
      file(),
      collected({ 'a|m': { reportedCostUsd: 3, harness: 'pi' }, 'c|m': { reportedCostUsd: 4, harness: 'pi' } }),
      NOW2,
    );
    rc.updateSidecar(file(), collected({ 'z|m': { reportedCostUsd: 9, harness: 'x' } }), NOW2);
    const j = JSON.parse(fs.readFileSync(file(), 'utf8'));
    expect(Object.keys(j)).toEqual(['a|m', 'c|m', 'z|m']);
    expect(j['a|m']).toEqual({ reportedCostUsd: 3, harness: 'pi', updatedAt: NOW2.toISOString() });
  });

  it('leaves no temp file behind and the target parses', () => {
    rc.updateSidecar(file(), collected({ 'a|m': { reportedCostUsd: 1, harness: 'pi' } }), NOW1);
    expect(fs.readdirSync(path.dirname(file()))).toEqual(['.cost-reported.json']);
    expect(() => JSON.parse(fs.readFileSync(file(), 'utf8'))).not.toThrow();
  });

  it('does nothing for an empty collection and does not create the file', () => {
    expect(rc.updateSidecar(file(), new Map(), NOW1)).toEqual({ written: false, changed: 0 });
    expect(fs.existsSync(file())).toBe(false);
  });

  it('refuses to overwrite a corrupt sidecar and throws', () => {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), '{not json');
    expect(() => rc.updateSidecar(file(), collected({ 'a|m': { reportedCostUsd: 1, harness: 'pi' } }), NOW1)).toThrow();
    expect(fs.readFileSync(file(), 'utf8')).toBe('{not json');
  });

  it('loadReported: missing file is silent and empty', () => {
    const warn = jest.fn();
    expect(rc.loadReported(path.join(dir, 'none.json'), warn)).toEqual({});
    expect(warn).not.toHaveBeenCalled();
  });

  it('loadReported: corrupt or wrong-shaped sidecar warns once and degrades to empty', () => {
    const warn = jest.fn();
    fs.writeFileSync(path.join(dir, 'bad.json'), '{oops');
    expect(rc.loadReported(path.join(dir, 'bad.json'), warn)).toEqual({});
    fs.writeFileSync(path.join(dir, 'arr.json'), '[1]');
    expect(rc.loadReported(path.join(dir, 'arr.json'), warn)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(2); // one per bad file read, never throws
  });

  it('loadReported: drops invalid entries, keeps valid ones', () => {
    fs.writeFileSync(
      path.join(dir, 'r.json'),
      JSON.stringify({
        ok: { reportedCostUsd: 1.5, harness: 'pi', updatedAt: 't' },
        neg: { reportedCostUsd: -1 },
        str: { reportedCostUsd: '2' },
        nul: null,
      }),
    );
    expect(Object.keys(rc.loadReported(path.join(dir, 'r.json'), jest.fn()))).toEqual(['ok']);
  });
});

describe('ingest writes the sidecar', () => {
  const adapter = (records) => ({ name: 'pi', verified: false, read: async () => records });
  const run = (records, extra = {}) =>
    ingest({
      root: dir,
      config: {},
      logPath: path.join(dir, 'log.md'),
      adapters: [adapter(records)],
      now: new Date('2026-12-07T00:00:00Z'),
      reportedPath: path.join(dir, 'reported.json'),
      ...extra,
    });

  it('records reported cost and is idempotent across runs', async () => {
    await run([rec({ reportedCostUsd: 0.25 }), rec({ reportedCostUsd: 0.25 })]);
    const first = fs.readFileSync(path.join(dir, 'reported.json'), 'utf8');
    expect(JSON.parse(first)['s1|gpt-5']).toMatchObject({ reportedCostUsd: 0.5, harness: 'pi' });
    await run([rec({ reportedCostUsd: 0.25 }), rec({ reportedCostUsd: 0.25 })], {
      now: new Date('2027-01-01T00:00:00Z'),
    });
    expect(fs.readFileSync(path.join(dir, 'reported.json'), 'utf8')).toBe(first);
  });

  it('a partially reported session writes no entry and leaves a prior one alone', async () => {
    await run([rec({ reportedCostUsd: 0.5 })]);
    const first = fs.readFileSync(path.join(dir, 'reported.json'), 'utf8');
    await run([rec({ reportedCostUsd: 0.5 }), rec({ reportedCostUsd: null })]);
    expect(fs.readFileSync(path.join(dir, 'reported.json'), 'utf8')).toBe(first);
  });

  it('writes nothing when reportedPath is not given or nothing is reported', async () => {
    await run([rec()], { reportedPath: undefined });
    await run([rec({ reportedCostUsd: null })]);
    expect(fs.existsSync(path.join(dir, 'reported.json'))).toBe(false);
  });

  it('a sidecar write failure is a warning, not a throw', async () => {
    fs.writeFileSync(path.join(dir, 'reported.json'), '{bad');
    const r = await run([rec()]);
    expect(r.warnings.join('\n')).toMatch(/reported/i);
  });
});

describe('computeDrift', () => {
  const lrow = (o = {}) => ({
    date: '2026-12-01',
    sessionId: 's1',
    model: 'gpt-5',
    provider: 'openai',
    harness: 'pi',
    costSource: 'computed-unverified',
    costUsd: 1,
    inputTokens: 10,
    cacheReadTokens: 0,
    outputTokens: 10,
    ...o,
  });
  const rep = (o) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { reportedCostUsd: v, harness: 'pi', updatedAt: 't' }]));
  const T = { tolerance: 0.1, minAbsUsd: 0.05 };

  it('flags when relative diff > tolerance AND absolute diff > $0.05', () => {
    const d = computeDrift([lrow({ costUsd: 1.5 })], rep({ 's1|gpt-5': 1 }), T);
    expect(d.get('gpt-5')).toMatchObject({ computedUsd: 1.5, reportedUsd: 1, drifted: true, sessions: 1 });
  });

  it('does not flag at exactly the tolerance or the absolute floor', () => {
    expect(computeDrift([lrow({ costUsd: 1.1 })], rep({ 's1|gpt-5': 1 }), T).get('gpt-5').drifted).toBe(false);
    // 50% relative but only $0.05 absolute
    expect(computeDrift([lrow({ costUsd: 0.15 })], rep({ 's1|gpt-5': 0.1 }), T).get('gpt-5').drifted).toBe(false);
  });

  it('does not flag below the relative tolerance even when the dollar gap is large', () => {
    expect(computeDrift([lrow({ costUsd: 105 })], rep({ 's1|gpt-5': 100 }), T).get('gpt-5').drifted).toBe(false);
  });

  it('handles reported = 0 (relative diff is Infinity when computed > 0)', () => {
    expect(computeDrift([lrow({ costUsd: 1 })], rep({ 's1|gpt-5': 0 }), T).get('gpt-5').drifted).toBe(true);
    expect(computeDrift([lrow({ costUsd: 0 })], rep({ 's1|gpt-5': 0 }), T).get('gpt-5').drifted).toBe(false);
  });

  it('compares only sessions that have a reported value', () => {
    const rows = [lrow({ costUsd: 1 }), lrow({ sessionId: 's2', costUsd: 50 })];
    const d = computeDrift(rows, rep({ 's1|gpt-5': 1 }), T).get('gpt-5');
    expect(d).toMatchObject({ computedUsd: 1, reportedUsd: 1, sessions: 1, drifted: false });
  });

  it('has no entry for models without reported values, and ignores malformed and superseded rows', () => {
    const rows = [lrow({ model: 'other', costUsd: 9 }), lrow({ malformed: true, costUsd: 99 })];
    expect(computeDrift(rows, rep({ 's1|gpt-5': 1 }), T).size).toBe(0);
    const twice = [lrow({ costUsd: 1, outputTokens: 10 }), lrow({ costUsd: 2, outputTokens: 20 })];
    expect(computeDrift(twice, rep({ 's1|gpt-5': 2 }), T).get('gpt-5').computedUsd).toBe(2);
  });

  it('empty or missing sidecar yields nothing', () => {
    expect(computeDrift([lrow()], {}, T).size).toBe(0);
    expect(computeDrift([lrow()], undefined, T).size).toBe(0);
  });

  it('defaults to a tolerance of 0.10', () => {
    const d = computeDrift([lrow({ costUsd: 1.08 })], rep({ 's1|gpt-5': 1 }));
    expect(d.get('gpt-5').drifted).toBe(false);
    expect(computeDrift([lrow({ costUsd: 1.12 })], rep({ 's1|gpt-5': 1 })).get('gpt-5').drifted).toBe(true);
  });
});

describe('computeDrift grouped by harness', () => {
  const row = (o = {}) => ({
    date: '2026-12-01',
    sessionId: 's1',
    model: 'gpt-5',
    provider: 'openai',
    harness: 'pi',
    costSource: 'computed-unverified',
    costUsd: 2,
    inputTokens: 10,
    cacheReadTokens: 0,
    outputTokens: 10,
    ...o,
  });
  const rep = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { reportedCostUsd: v }]));
  const T = { tolerance: 0.1, minAbsUsd: 0.05, groupBy: 'harness' };

  it('sums computed vs reported across a harness models and keys the result by harness', () => {
    const rows = [row({ sessionId: 's1', model: 'a', costUsd: 2 }), row({ sessionId: 's2', model: 'b', costUsd: 1 })];
    const d = computeDrift(rows, rep({ 's1|a': 1, 's2|b': 1 }), T);
    expect([...d.keys()]).toEqual(['pi']);
    expect(d.get('pi')).toMatchObject({ computedUsd: 3, reportedUsd: 2, sessions: 2, drifted: true });
  });

  it('keeps different harnesses apart and ignores harnesses with no reported session', () => {
    const rows = [row({ harness: 'pi', costUsd: 2 }), row({ sessionId: 's2', harness: 'codex', model: 'c' })];
    const d = computeDrift(rows, rep({ 's1|gpt-5': 1 }), T);
    expect([...d.keys()]).toEqual(['pi']);
  });
});

describe('buildModelCost drift wiring', () => {
  const lrow = (o = {}) => ({
    date: '2026-12-01',
    sessionId: 's1',
    model: 'gpt-5',
    provider: 'openai',
    harness: 'pi',
    costSource: 'computed-unverified',
    costUsd: 2,
    inputTokens: 10,
    cacheReadTokens: 0,
    outputTokens: 10,
    ...o,
  });
  const reported = { 's1|gpt-5': { reportedCostUsd: 1, harness: 'pi', updatedAt: 't' } };

  it('attaches drift to the matching rollup only; none without a sidecar', () => {
    const rows = [lrow(), lrow({ sessionId: 's9', model: 'm2' })];
    const m = buildModelCost(rows, { costs: { driftTolerance: 0.1 } }, new Date('2026-12-07'), reported);
    const byKey = Object.fromEntries(m.rollups.map((r) => [r.key, r]));
    expect(byKey['gpt-5'].drift).toMatchObject({ drifted: true, computedUsd: 2, reportedUsd: 1 });
    expect(byKey.m2.drift).toBeUndefined();
    const none = buildModelCost(rows, {}, new Date('2026-12-07'));
    expect(none.rollups.every((r) => r.drift === undefined)).toBe(true);
    expect(rollupCostByModel(rows)[0].drift).toBeUndefined();
  });

  it('also attaches drift to the matching harness rollup', () => {
    const rows = [lrow(), lrow({ sessionId: 's9', model: 'm2', harness: 'codex' })];
    const m = buildModelCost(rows, { costs: { driftTolerance: 0.1 } }, new Date('2026-12-07'), reported);
    const byKey = Object.fromEntries(m.byHarness.map((r) => [r.key, r]));
    expect(byKey.pi.drift).toMatchObject({ drifted: true, computedUsd: 2, reportedUsd: 1 });
    expect(byKey.codex.drift).toBeUndefined();
  });
});
