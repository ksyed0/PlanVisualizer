'use strict';

// render-html reads chart.js from node_modules at require time; it is irrelevant
// to what these tests exercise, so stub it to keep the suite independent of an
// installed chart.js.
jest.mock('../../tools/lib/render-html', () => ({ renderHtml: jest.fn() }));

const fs = require('fs');
const os = require('os');
const path = require('path');

describe('generate-plan.js is importable (US-0288)', () => {
  test('requiring the module does not run main()', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.isolateModules(() => {
      const gp = require('../../tools/generate-plan');
      expect(typeof gp.loadConfig).toBe('function');
      expect(typeof gp.computeCompletion).toBe('function');
    });
    const generated = logSpy.mock.calls.filter((c) => String(c[0]).includes('[generate-plan]'));
    expect(generated).toHaveLength(0);
    logSpy.mockRestore();
  });
});

describe('computeCompletion', () => {
  const { computeCompletion } = require('../../tools/generate-plan');
  const trends = { dates: ['2026-01-05', '2026-02-16'] };
  const st = (id, status, estimate) => ({ id, status, estimate });
  const stories = [
    st('a', 'Done', 'XS'),
    st('b', 'Done', 'S'),
    st('c', 'Done', 'M'),
    st('d', 'Done', 'l'),
    st('e', 'Done', 'XL'),
    st('f', 'Planned', 'M'),
    st('g', 'In Progress', 'L'),
    st('h', 'Planned', 'S'),
    st('i', 'Retired', 'XL'),
  ];

  test('output on valid sizes is identical to the pre-refactor value', () => {
    // Captured with the pre-change inline TSHIRT table (17.5 done pts over 6 weeks).
    const r = computeCompletion(stories, trends);
    expect(r).toMatchObject({ velocityWeeks: 6, storiesPerWeek: 0.8, pointsPerWeek: 2.9 });
    expect(r.likelyDate).toMatch(/^[A-Z][a-z]{2} \d{1,2}$/);
  });

  test('costs.tshirtPoints override changes the result', () => {
    const base = computeCompletion(stories, trends);
    const over = computeCompletion(stories, trends, { costs: { tshirtPoints: { M: 10 } } });
    expect(over.pointsPerWeek).toBeGreaterThan(base.pointsPerWeek);
  });

  test('an M story counts as 4 points with {M:4}', () => {
    const two = [st('a', 'Done', 'M'), st('b', 'Done', 'M'), st('c', 'Planned', 'S')];
    // 8 points done over 6 weeks = 1.3/wk with M:4; 6 over 6 weeks = 1.0/wk by default
    expect(computeCompletion(two, trends, { costs: { tshirtPoints: { M: 4 } } }).pointsPerWeek).toBe(1.3);
    expect(computeCompletion(two, trends).pointsPerWeek).toBe(1);
  });

  test('unknown size contributes 0 points (was 1)', () => {
    const s = [st('a', 'Done', 'M'), st('b', 'Done', 'XXL'), st('c', 'Planned', 'S')];
    expect(computeCompletion(s, trends).pointsPerWeek).toBe(0.5);
  });
});

describe('loadConfig', () => {
  const { loadConfig } = require('../../tools/generate-plan');
  const mk = (cfg) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-cfg-'));
    if (cfg) fs.writeFileSync(path.join(dir, 'plan-visualizer.config.json'), JSON.stringify(cfg));
    return dir;
  };

  test('root without a config file returns defaults including tshirtPoints {}', () => {
    const c = loadConfig(mk(null));
    expect(c.costs.tshirtPoints).toEqual({});
    expect(c.costs.hourlyRate).toBe(100);
  });

  test('no costs.tshirtPoints yields {}', () => {
    expect(loadConfig(mk({ costs: { hourlyRate: 50 } })).costs.tshirtPoints).toEqual({});
  });

  test('tshirtPoints, modelRates and adapters all survive; tshirtHours merged with defaults', () => {
    const c = loadConfig(
      mk({
        costs: {
          tshirtPoints: { M: 4 },
          modelRates: { x: {} },
          adapters: { pi: 'native' },
          tshirtHours: { M: 9 },
        },
      }),
    );
    expect(c.costs.tshirtPoints).toEqual({ M: 4 });
    expect(c.costs.modelRates).toEqual({ x: {} });
    expect(c.costs.adapters).toEqual({ pi: 'native' });
    expect(c.costs.tshirtHours).toEqual({ XS: 2, S: 4, M: 9, L: 16, XL: 32 });
  });

  test('non-object costs.tshirtPoints is replaced with {}', () => {
    expect(loadConfig(mk({ costs: { tshirtPoints: 'x' } })).costs.tshirtPoints).toEqual({});
    expect(loadConfig(mk({ costs: { tshirtPoints: [1] } })).costs.tshirtPoints).toEqual({});
  });

  test('rate currency defaults (US-0295)', () => {
    for (const c of [loadConfig(mk(null)), loadConfig(mk({}))]) {
      expect(c.costs.ratesMaxAgeDays).toBe(30);
      expect(c.costs.ratesVerified).toEqual({});
    }
  });

  test('ratesMaxAgeDays: valid kept; non-finite or <=0 falls back to 30', () => {
    expect(loadConfig(mk({ costs: { ratesMaxAgeDays: 14 } })).costs.ratesMaxAgeDays).toBe(14);
    for (const v of ['x', 0, -5, null, Infinity, [], {}]) {
      expect(loadConfig(mk({ costs: { ratesMaxAgeDays: v } })).costs.ratesMaxAgeDays).toBe(30);
    }
  });

  test('ratesVerified: non-date entries dropped; non-object becomes {}', () => {
    const c = loadConfig(mk({ costs: { ratesVerified: { a: '2026-12-01', b: 'nope', c: '2026-02-30', d: 5 } } }));
    expect(c.costs.ratesVerified).toEqual({ a: '2026-12-01' });
    expect(loadConfig(mk({ costs: { ratesVerified: 'x' } })).costs.ratesVerified).toEqual({});
    expect(loadConfig(mk({ costs: { ratesVerified: ['2026-12-01'] } })).costs.ratesVerified).toEqual({});
  });

  test('unknown costs keys pass through', () => {
    expect(loadConfig(mk({ costs: { futureKey: 7 } })).costs.futureKey).toBe(7);
  });

  test('ENH-0007 defaults are retained when keys are absent', () => {
    const c = loadConfig(mk({ costs: {} }));
    expect(c.costs.autoIngest).toBe(false);
    expect(c.costs.driftTolerance).toBe(0.1);
    expect(c.costs.hourlyRate).toBe(100);
  });
});
