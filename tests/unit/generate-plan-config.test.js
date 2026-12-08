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
