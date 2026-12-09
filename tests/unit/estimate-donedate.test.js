'use strict';
const { estimateDoneDate } = require('../../tools/lib/estimate-donedate');

describe('estimateDoneDate', () => {
  test('uses the last commit mention when it is on or before the plan was marked Done', () => {
    expect(estimateDoneDate({ firstDonePlanDate: '2026-04-14', mentionDates: ['2026-04-01', '2026-04-08'] })).toEqual({
      doneDate: '2026-04-08',
      method: 'last-commit-mention',
    });
  });

  test('a mention on the plan-done date itself still counts as a mention', () => {
    expect(estimateDoneDate({ firstDonePlanDate: '2026-04-13', mentionDates: ['2026-04-13'] }).method).toBe(
      'last-commit-mention',
    );
  });

  test('ignores mentions later than the plan-done date (later fixes, not completion)', () => {
    expect(estimateDoneDate({ firstDonePlanDate: '2026-04-19', mentionDates: ['2026-04-19', '2026-05-23'] })).toEqual({
      doneDate: '2026-04-19',
      method: 'last-commit-mention',
    });
  });

  test('falls back to the plan-done date when nothing mentions the story', () => {
    expect(estimateDoneDate({ firstDonePlanDate: '2026-03-10', mentionDates: [] })).toEqual({
      doneDate: '2026-03-10',
      method: 'plan-marked-done',
    });
  });

  test('uses the latest mention when the plan never recorded the story as Done', () => {
    expect(estimateDoneDate({ firstDonePlanDate: null, mentionDates: ['2026-05-02', '2026-05-09'] })).toEqual({
      doneDate: '2026-05-09',
      method: 'last-commit-mention',
    });
  });

  test('returns null when there is no signal', () => {
    expect(estimateDoneDate({ firstDonePlanDate: null, mentionDates: [] })).toBeNull();
    expect(estimateDoneDate({})).toBeNull();
  });

  test('ignores malformed dates and unsorted input', () => {
    expect(estimateDoneDate({ firstDonePlanDate: 'nope', mentionDates: ['2026-04-09', 'bad', '2026-04-02'] })).toEqual({
      doneDate: '2026-04-09',
      method: 'last-commit-mention',
    });
  });
});
