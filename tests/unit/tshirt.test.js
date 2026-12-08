'use strict';

const { tshirtPoints, DEFAULT_TSHIRT_POINTS } = require('../../tools/lib/tshirt');

describe('tshirtPoints (US-0288)', () => {
  test('maps default sizes case-insensitively', () => {
    expect(tshirtPoints('xs')).toBe(0.5);
    expect(tshirtPoints('S')).toBe(1);
    expect(tshirtPoints('M')).toBe(3);
    expect(tshirtPoints('l')).toBe(5);
    expect(tshirtPoints('XL')).toBe(8);
  });

  test('missing or unknown size is 0', () => {
    expect(tshirtPoints(null)).toBe(0);
    expect(tshirtPoints(undefined)).toBe(0);
    expect(tshirtPoints('')).toBe(0);
    expect(tshirtPoints('XXL')).toBe(0);
    expect(tshirtPoints(5)).toBe(0);
  });

  test('config override applies per key and keeps other defaults', () => {
    const cfg = { costs: { tshirtPoints: { M: 4 } } };
    expect(tshirtPoints('M', cfg)).toBe(4);
    expect(tshirtPoints('S', cfg)).toBe(1);
  });

  test('invalid override values are ignored, defaults kept', () => {
    const cfg = { costs: { tshirtPoints: { S: 'x', L: -1, M: NaN, XL: Infinity } } };
    expect(tshirtPoints('S', cfg)).toBe(1);
    expect(tshirtPoints('L', cfg)).toBe(5);
    expect(tshirtPoints('M', cfg)).toBe(3);
    expect(tshirtPoints('XL', cfg)).toBe(8);
  });

  test('override of an unknown size key is ignored', () => {
    const cfg = { costs: { tshirtPoints: { XXL: 13 } } };
    expect(tshirtPoints('XXL', cfg)).toBe(0);
  });

  test('zero is a valid override', () => {
    expect(tshirtPoints('M', { costs: { tshirtPoints: { M: 0 } } })).toBe(0);
  });

  test('tolerates absent or malformed config', () => {
    expect(tshirtPoints('M', {})).toBe(3);
    expect(tshirtPoints('M', { costs: null })).toBe(3);
    expect(tshirtPoints('M', { costs: { tshirtPoints: null } })).toBe(3);
    expect(tshirtPoints('M', null)).toBe(3);
  });

  test('exports frozen defaults', () => {
    expect(DEFAULT_TSHIRT_POINTS).toEqual({ XS: 0.5, S: 1, M: 3, L: 5, XL: 8 });
    expect(Object.isFrozen(DEFAULT_TSHIRT_POINTS)).toBe(true);
  });
});
