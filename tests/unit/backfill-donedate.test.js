'use strict';
const { planBackfill, planEstimates, applyUpdates } = require('../../tools/backfill-donedate');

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

describe('planBackfill: gh errors and duplicate IDs', () => {
  test('a throwing lookup is reported as gh-error, not no-merged-pr', () => {
    const r = planBackfill({
      stories: [story()],
      ghLookup: () => {
        throw new Error('gh not installed');
      },
    });
    expect(r.unresolved).toEqual([{ storyId: 'US-0001', reason: 'gh-error' }]);
    expect(r.updates).toEqual([]);
  });

  test('the error is cached per branch (one lookup, every sharing story reports gh-error)', () => {
    const ghLookup = jest.fn(() => {
      throw new Error('boom');
    });
    const r = planBackfill({ stories: [story(), story({ id: 'US-0002' })], ghLookup });
    expect(r.unresolved.map((u) => u.reason)).toEqual(['gh-error', 'gh-error']);
    expect(ghLookup).toHaveBeenCalledTimes(1);
  });

  test('an ID that appears twice is skipped as duplicate-id', () => {
    const ghLookup = jest.fn(() => '2026-11-03');
    const r = planBackfill({ stories: [story(), story({ branch: 'feature/b' })], ghLookup });
    expect(r.updates).toEqual([]);
    expect(r.unresolved).toEqual([
      { storyId: 'US-0001', reason: 'duplicate-id' },
      { storyId: 'US-0001', reason: 'duplicate-id' },
    ]);
    expect(ghLookup).not.toHaveBeenCalled();
  });
});

describe('applyUpdates: Done-only and line endings', () => {
  test('does not stamp a non-Done block that shares the ID', () => {
    const md = [
      'US-0001 (EPIC-0001): Done one',
      'Status: Done',
      '',
      'US-0001 (EPIC-0002): Planned twin',
      'Status: Planned',
      '',
    ].join('\n');
    const out = applyUpdates(md, [{ storyId: 'US-0001', doneDate: '2026-11-03' }]);
    expect(out.match(/DoneDate:/g)).toHaveLength(1);
    expect(out).toContain('Status: Done\nDoneDate: 2026-11-03');
    expect(out).toContain('Status: Planned\n');
  });

  test('preserves CRLF line endings on inserted lines', () => {
    const md = ['US-0001 (EPIC-0001): One', 'Status: Done', 'Dependencies: None', ''].join('\r\n');
    const out = applyUpdates(md, [{ storyId: 'US-0001', doneDate: '2026-11-03' }]);
    expect(out).toBe(
      ['US-0001 (EPIC-0001): One', 'Status: Done', 'DoneDate: 2026-11-03', 'Dependencies: None', ''].join('\r\n'),
    );
    expect(out.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });
});

describe('planEstimates', () => {
  const signals = {
    firstDone: { 'US-0001': '2026-04-14', 'US-0002': '2026-03-10' },
    mentions: { 'US-0001': ['2026-04-08'], 'US-0002': [], 'US-0003': [] },
  };

  test('estimates only the estimatable reasons and keeps the rest unresolved', () => {
    const unresolved = [
      { storyId: 'US-0001', reason: 'no-merged-pr' },
      { storyId: 'US-0002', reason: 'no-branch' },
      { storyId: 'US-0003', reason: 'no-branch' }, // no signal at all
      { storyId: 'US-0004', reason: 'duplicate-id' },
    ];
    const r = planEstimates(unresolved, () => signals);
    expect(r.estimates).toEqual([
      { storyId: 'US-0001', doneDate: '2026-04-08', method: 'last-commit-mention' },
      { storyId: 'US-0002', doneDate: '2026-03-10', method: 'plan-marked-done' },
    ]);
    expect(r.stillUnresolved).toEqual([
      { storyId: 'US-0003', reason: 'no-branch' },
      { storyId: 'US-0004', reason: 'duplicate-id' },
    ]);
  });

  test('does not touch git when nothing is estimatable', () => {
    const signalsFor = jest.fn();
    const unresolved = [{ storyId: 'US-0004', reason: 'duplicate-id' }];
    expect(planEstimates(unresolved, signalsFor)).toEqual({ estimates: [], stillUnresolved: unresolved });
    expect(signalsFor).not.toHaveBeenCalled();
  });
});
