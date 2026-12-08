'use strict';
const { isoWeekFromDateString, isValidDateString, quantile } = require('../../tools/lib/iso-week');

describe('isoWeekFromDateString (US-0291)', () => {
  it('maps year-boundary dates by ISO week', () => {
    expect(isoWeekFromDateString('2026-12-28')).toBe('2026-W53');
    expect(isoWeekFromDateString('2027-01-01')).toBe('2026-W53');
    expect(isoWeekFromDateString('2027-01-03')).toBe('2026-W53');
    expect(isoWeekFromDateString('2027-01-04')).toBe('2027-W01');
    expect(isoWeekFromDateString('2026-01-01')).toBe('2026-W01');
  });

  it('returns null for invalid or malformed dates', () => {
    for (const s of ['2026-02-30', '2026-13-45', '2026-1-1', '', null, undefined, '2026-12-01T00:00:00Z']) {
      expect(isoWeekFromDateString(s)).toBeNull();
      expect(isValidDateString(s)).toBe(false);
    }
    expect(isValidDateString('2028-02-29')).toBe(true);
  });

  it('is independent of the process timezone (negative UTC offset)', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      expect(isoWeekFromDateString('2026-12-28')).toBe('2026-W53');
      expect(isoWeekFromDateString('2027-01-01')).toBe('2026-W53');
      expect(isoWeekFromDateString('2027-01-04')).toBe('2027-W01');
    } finally {
      if (prev === undefined) delete process.env.TZ;
      else process.env.TZ = prev;
    }
  });
});

describe('quantile (type 7)', () => {
  it('interpolates linearly', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([1, 2, 3, 4], 0.75)).toBe(3.25);
  });
  it('handles a single value and empty input', () => {
    expect(quantile([7], 0.25)).toBe(7);
    expect(quantile([], 0.5)).toBeNaN();
  });
});
