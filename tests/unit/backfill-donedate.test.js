'use strict';
const { planBackfill, applyUpdates } = require('../../tools/backfill-donedate');

const story = (o) => ({ id: 'US-0001', status: 'Done', branch: 'feature/a', doneDate: null, ...o });

describe('planBackfill', () => {
  test('Done story with a merged PR gets the YYYY-MM-DD of mergedAt', () => {
    const r = planBackfill({ stories: [story()], ghLookup: () => '2026-11-03T14:22:10Z' });
    expect(r.updates).toEqual([{ storyId: 'US-0001', doneDate: '2026-11-03' }]);
    expect(r.unresolved).toEqual([]);
  });

  test('story that already has a DoneDate is untouched and not looked up', () => {
    const ghLookup = jest.fn();
    const r = planBackfill({ stories: [story({ doneDate: '2026-01-01' })], ghLookup });
    expect(r).toEqual({ updates: [], unresolved: [] });
    expect(ghLookup).not.toHaveBeenCalled();
  });

  test('non-Done stories are ignored', () => {
    const r = planBackfill({ stories: [story({ status: 'In Progress' })], ghLookup: () => '2026-11-03' });
    expect(r).toEqual({ updates: [], unresolved: [] });
  });

  test.each(['', 'TBD', 'develop', 'None'])('branch "%s" is unresolved as no-branch', (branch) => {
    const r = planBackfill({ stories: [story({ branch })], ghLookup: () => '2026-11-03' });
    expect(r.unresolved).toEqual([{ storyId: 'US-0001', reason: 'no-branch' }]);
  });

  test('no merged PR is unresolved as no-merged-pr', () => {
    const r = planBackfill({ stories: [story()], ghLookup: () => null });
    expect(r.unresolved).toEqual([{ storyId: 'US-0001', reason: 'no-merged-pr' }]);
  });

  test('shared branch resolves per story, looking the branch up once', () => {
    const ghLookup = jest.fn(() => '2026-11-03T00:00:00Z');
    const r = planBackfill({ stories: [story(), story({ id: 'US-0002' })], ghLookup });
    expect(r.updates.map((u) => u.storyId)).toEqual(['US-0001', 'US-0002']);
    expect(ghLookup).toHaveBeenCalledTimes(1);
  });
});

describe('applyUpdates', () => {
  const md = [
    '# Plan',
    '',
    '```',
    'US-0001 (EPIC-0001): One',
    'Priority: High (P1)',
    'Status: Done',
    'Branch: feature/a',
    'Dependencies: None',
    'Acceptance Criteria:',
    '- [x] AC-0001: a',
    '```',
    '',
    'US-0002 (EPIC-0001): Two',
    'Status: Done',
    'Acceptance Criteria:',
    '- [x] AC-0002: b',
    '',
    'US-0003 (EPIC-0001): Three',
    'Status: Done',
    'DoneDate: 2026-01-01',
    'Dependencies: None',
    '',
    'US-0004 (EPIC-0001): Four',
    'Status: Done',
    'Branch: x',
    '',
    'Trailing prose.',
    '',
  ].join('\n');
  const updates = [
    { storyId: 'US-0001', doneDate: '2026-11-03' },
    { storyId: 'US-0002', doneDate: '2026-11-04' },
    { storyId: 'US-0003', doneDate: '2026-12-31' },
    { storyId: 'US-0004', doneDate: '2026-11-05' },
  ];

  test('inserts before Dependencies, else before Acceptance Criteria, else at block end', () => {
    const out = applyUpdates(md, updates);
    expect(out).toContain('Branch: feature/a\nDoneDate: 2026-11-03\nDependencies: None');
    expect(out).toContain('Status: Done\nDoneDate: 2026-11-04\nAcceptance Criteria:');
    expect(out).toContain('Branch: x\nDoneDate: 2026-11-05\n\nTrailing prose.');
  });

  test('never changes an existing DoneDate', () => {
    const out = applyUpdates(md, updates);
    expect(out).toContain('DoneDate: 2026-01-01');
    expect(out).not.toContain('2026-12-31');
  });

  test('fills an empty DoneDate: line', () => {
    const out = applyUpdates('US-0005 (EPIC-0001): Five\nStatus: Done\nDoneDate:\n', [
      { storyId: 'US-0005', doneDate: '2026-11-06' },
    ]);
    expect(out).toBe('US-0005 (EPIC-0001): Five\nStatus: Done\nDoneDate: 2026-11-06\n');
  });

  test('is idempotent and leaves other text byte-identical', () => {
    const once = applyUpdates(md, updates);
    expect(applyUpdates(once, updates)).toBe(once);
    const stripped = once
      .split('\n')
      .filter((l) => !/^DoneDate: 2026-11-0[3-5]$/.test(l))
      .join('\n');
    expect(stripped).toBe(md);
  });

  test('no updates returns the input unchanged', () => {
    expect(applyUpdates(md, [])).toBe(md);
  });
});
