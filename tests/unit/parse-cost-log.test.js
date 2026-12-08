'use strict';
const path = require('path');
const fs = require('fs');
const {
  parseCostLog,
  deduplicateSessions,
  aggregateCostByBranch,
  aggregateDirectCostByBranch,
  normalizeBranch,
  backfillUnattributed,
  stripConflictMarkers,
} = require('../../tools/lib/parse-cost-log');

const fixture = fs.readFileSync(path.join(__dirname, '../fixtures/AI_COST_LOG.md'), 'utf8');
const corruptedFixture = fs.readFileSync(path.join(__dirname, '../fixtures/AI_COST_LOG_corrupted.md'), 'utf8');

describe('parseCostLog', () => {
  let rows;
  beforeAll(() => {
    rows = parseCostLog(fixture);
  });

  it('parses 5 rows', () => expect(rows).toHaveLength(5));
  it('parses date', () => expect(rows[0].date).toBe('2026-03-09'));
  it('parses sessionId', () => expect(rows[0].sessionId).toBe('sess_001'));
  it('parses branch', () => expect(rows[0].branch).toBe('main'));
  it('parses inputTokens as number', () => expect(rows[0].inputTokens).toBe(45000));
  it('parses outputTokens as number', () => expect(rows[0].outputTokens).toBe(12000));
  it('parses cacheReadTokens as number', () => expect(rows[0].cacheReadTokens).toBe(8000));
  it('parses costUsd as number', () => expect(rows[0].costUsd).toBeCloseTo(0.42));
});

describe('deduplicateSessions', () => {
  it('keeps only the last row per session_id', () => {
    const rows = [
      { sessionId: 'abc', branch: 'main', inputTokens: 100, outputTokens: 10, cacheReadTokens: 5, costUsd: 0.1 },
      { sessionId: 'abc', branch: 'main', inputTokens: 200, outputTokens: 20, cacheReadTokens: 10, costUsd: 0.2 },
      { sessionId: 'xyz', branch: 'main', inputTokens: 50, outputTokens: 5, cacheReadTokens: 2, costUsd: 0.05 },
    ];
    const deduped = deduplicateSessions(rows);
    expect(deduped).toHaveLength(2);
    expect(deduped.find((r) => r.sessionId === 'abc').costUsd).toBe(0.2);
  });

  it('returns all rows when all session_ids are unique', () => {
    const rows = [
      { sessionId: 'a', branch: 'main', inputTokens: 10, outputTokens: 1, cacheReadTokens: 0, costUsd: 0.01 },
      { sessionId: 'b', branch: 'main', inputTokens: 20, outputTokens: 2, cacheReadTokens: 0, costUsd: 0.02 },
    ];
    expect(deduplicateSessions(rows)).toHaveLength(2);
  });
});

describe('aggregateCostByBranch', () => {
  let agg;
  beforeAll(() => {
    agg = aggregateCostByBranch(parseCostLog(fixture));
  });

  it('sums two sessions on same branch', () => {
    expect(agg['feature/US-0001-open-file'].costUsd).toBeCloseTo(0.47);
  });
  it('sums tokens across sessions', () => {
    expect(agg['feature/US-0001-open-file'].inputTokens).toBe(50000);
  });
  it('tracks main separately', () => {
    expect(agg['main'].costUsd).toBeCloseTo(0.42);
  });

  it('deduplicates same session_id — counts session once, using last row', () => {
    const rows = parseCostLog(fixture).concat([
      {
        sessionId: 'sess_001',
        branch: 'main',
        inputTokens: 50000,
        outputTokens: 13000,
        cacheReadTokens: 9000,
        costUsd: 0.5,
      },
    ]);
    const a = aggregateCostByBranch(rows);
    // sess_001 appears twice — only the last (0.50) should be counted, not 0.42 + 0.50
    expect(a['main'].costUsd).toBeCloseTo(0.5);
    expect(a['main'].sessions).toBe(1);
  });
});

describe('normalizeBranch', () => {
  const gitLog = [
    { sha: 'abc1234', date: '2026-04-14T10:00:00Z', branch: 'feature/US-0147-workload-widget' },
    { sha: 'def5678', date: '2026-04-15T10:00:00Z', branch: 'feature/US-0073-stakeholder-view' },
  ];

  it('returns feature branch unchanged', () => {
    expect(normalizeBranch('feature/US-0147-workload-widget', gitLog)).toBe('feature/US-0147-workload-widget');
  });

  it('maps claude/* branch to nearest feature branch by date', () => {
    expect(normalizeBranch('claude/elastic-greider-52b5b1', gitLog, '2026-04-14T12:00:00Z')).toBe(
      'feature/US-0147-workload-widget',
    );
  });

  it('maps second claude/* branch to its nearest feature branch', () => {
    expect(normalizeBranch('claude/gifted-johnson-5e162a', gitLog, '2026-04-15T12:00:00Z')).toBe(
      'feature/US-0073-stakeholder-view',
    );
  });

  it('returns original branch when no gitLog provided', () => {
    expect(normalizeBranch('claude/some-branch', [])).toBe('claude/some-branch');
  });

  it('returns original branch for main', () => {
    expect(normalizeBranch('main', gitLog)).toBe('main');
  });
});

describe('backfillUnattributed', () => {
  const rows = [
    {
      date: '2026-04-14',
      sessionId: 'sess_004',
      branch: 'claude/elastic-greider-52b5b1',
      inputTokens: 35000,
      outputTokens: 9000,
      cacheReadTokens: 6000,
      costUsd: 0.31,
    },
    {
      date: '2026-04-15',
      sessionId: 'sess_005',
      branch: 'feature/US-0001-known',
      inputTokens: 10000,
      outputTokens: 2000,
      cacheReadTokens: 1000,
      costUsd: 0.09,
    },
  ];

  const gitLog = [{ sha: 'abc1', date: '2026-04-14T08:00:00Z', branch: 'feature/US-0147-workload-widget' }];

  it('rewrites claude/* branch to nearest feature branch', () => {
    const result = backfillUnattributed(rows, gitLog);
    const backfilled = result.find((r) => r.sessionId === 'sess_004');
    expect(backfilled.branch).toBe('feature/US-0147-workload-widget');
    expect(backfilled.backfilled).toBe(true);
  });

  it('leaves known feature branches unchanged', () => {
    const result = backfillUnattributed(rows, gitLog);
    const unchanged = result.find((r) => r.sessionId === 'sess_005');
    expect(unchanged.branch).toBe('feature/US-0001-known');
    expect(unchanged.backfilled).toBeUndefined();
  });

  it('returns a count of backfilled rows', () => {
    const { count } = backfillUnattributed(rows, gitLog, { returnCount: true });
    expect(count).toBe(1);
  });

  it('attributes rows with null branch using git log', () => {
    const nullBranchRows = [{ date: '2026-04-14', branch: null, costUsd: 0.5 }];
    const gitLogEntry = [{ branch: 'feature/US-0100-foo', date: '2026-04-14' }];
    const result = backfillUnattributed(nullBranchRows, gitLogEntry);
    expect(result[0].branch).toBe('feature/US-0100-foo');
    expect(result[0].backfilled).toBe(true);
  });
});

describe('stripConflictMarkers (BUG-0269)', () => {
  it('drops conflict-marker lines but keeps both row blocks they bracket', () => {
    const cleaned = stripConflictMarkers(corruptedFixture);
    expect(cleaned).not.toMatch(/^<{7}/m);
    expect(cleaned).not.toMatch(/^={7}/m);
    expect(cleaned).toContain('sess_002');
    expect(cleaned).toContain('sess_003');
  });

  it('strips the corrupted "> > > > > > > " prefix from affected rows', () => {
    const cleaned = stripConflictMarkers(corruptedFixture);
    expect(cleaned).not.toMatch(/^> > > > > > > /m);
    expect(cleaned).toContain('| 2026-04-14 | sess_004');
  });

  it('removes the standalone "Stashed changes" header line', () => {
    const cleaned = stripConflictMarkers(corruptedFixture);
    expect(cleaned).not.toContain('Stashed changes');
  });

  it('every row is parseable after cleanup, recovering previously-hidden rows', () => {
    const beforeRows = parseCostLog(corruptedFixture);
    const afterRows = parseCostLog(stripConflictMarkers(corruptedFixture));
    // sess_004 and sess_005 were invisible pre-cleanup (line started with ">")
    expect(beforeRows.map((r) => r.sessionId)).not.toContain('sess_004');
    expect(afterRows.map((r) => r.sessionId)).toEqual(
      expect.arrayContaining(['sess_001', 'sess_002', 'sess_003', 'sess_004', 'sess_005']),
    );
  });

  it('is idempotent — re-running on already-clean content is a no-op', () => {
    const cleaned = stripConflictMarkers(corruptedFixture);
    expect(stripConflictMarkers(cleaned)).toBe(cleaned);
  });
});

describe('WORKTREE_BRANCH_RE export', () => {
  it('exports WORKTREE_BRANCH_RE regex', () => {
    const { WORKTREE_BRANCH_RE } = require('../../tools/lib/parse-cost-log');
    expect(WORKTREE_BRANCH_RE).toBeInstanceOf(RegExp);
    expect(WORKTREE_BRANCH_RE.test('claude/some-branch')).toBe(true);
    expect(WORKTREE_BRANCH_RE.test('feature/US-0100-foo')).toBe(false);
  });
});

// ── ENH-0007 US-0275: multi-model ledger columns ──────────────────────────
const row11 = (sid, model, inp, out, cache, cost, src = 'computed', harness = 'claude-code', branch = 'main') =>
  `| 2026-12-07 | ${sid} | ${branch} | ${inp} | ${out} | ${cache} | ${cost} | ${model} | anthropic | ${harness} | ${src} |`;
const row7 = (sid, inp, out, cache, cost, branch = 'main') =>
  `| 2026-03-01 | ${sid} | ${branch} | ${inp} | ${out} | ${cache} | ${cost} |`;

describe('parseCostLog: new columns (US-0275)', () => {
  it('gives legacy defaults to 7-column rows', () => {
    const [r] = parseCostLog(row7('s1', 10, 5, 2, 0.1));
    expect(r).toMatchObject({
      model: 'unknown (legacy)',
      provider: 'anthropic',
      harness: 'claude-code',
      costSource: 'legacy',
    });
    expect(r.malformed).toBeFalsy();
  });

  it('marks -est legacy rows as estimated', () => {
    const [r] = parseCostLog(row7('s1-est', 10, 5, 2, 0.1));
    expect(r.costSource).toBe('estimated');
  });

  it('reads the four trailing cells of 11-column rows', () => {
    const [r] = parseCostLog(row11('s1', 'claude-opus-4-8', 10, 5, 2, 0.1, 'computed', 'pi'));
    expect(r).toMatchObject({
      model: 'claude-opus-4-8',
      provider: 'anthropic',
      harness: 'pi',
      costSource: 'computed',
      inputTokens: 10,
      costUsd: 0.1,
    });
    expect(r.malformed).toBeFalsy();
  });

  it('parses mixed 7 and 11 column rows in one table', () => {
    const md = [row7('a', 1, 1, 1, 0.01), row11('b', 'gpt-5', 2, 2, 2, 0.02, 'fallback')].join('\n');
    const rows = parseCostLog(md);
    expect(rows.map((r) => r.costSource)).toEqual(['legacy', 'fallback']);
  });

  it('accepts a model cell with spaces and parentheses', () => {
    const [r] = parseCostLog(row11('s1', 'unknown (legacy)', 1, 1, 1, 0.01, 'legacy'));
    expect(r.model).toBe('unknown (legacy)');
    expect(r.costSource).toBe('legacy');
  });

  it.each([8, 9, 10])('flags %i-column rows as malformed but still reads the first 7 fields', (n) => {
    const extra = Array.from({ length: n - 7 }, (_, i) => ` x${i} `).join('|');
    const [r] = parseCostLog(`| 2026-03-01 | s1 | main | 10 | 5 | 2 | 0.1 |${extra}|`);
    expect(r.malformed).toBe(true);
    expect(r).toMatchObject({ inputTokens: 10, costUsd: 0.1, model: 'unknown (legacy)', costSource: 'legacy' });
  });
});

describe('deduplicateSessions: (session, model) key (US-0275)', () => {
  const parse = (...lines) => parseCostLog(lines.join('\n'));

  it('keeps both models of a mixed-model session', () => {
    const out = deduplicateSessions(
      parse(row11('s1', 'claude-opus-4-8', 10, 5, 0, 1), row11('s1', 'claude-haiku-4-5', 3, 1, 0, 0.1)),
    );
    expect(out.map((r) => r.model).sort()).toEqual(['claude-haiku-4-5', 'claude-opus-4-8']);
  });

  it('greater-token row wins regardless of file order', () => {
    const big = row11('s1', 'm', 100, 50, 10, 2);
    const small = row11('s1', 'm', 10, 5, 1, 0.2);
    expect(deduplicateSessions(parse(big, small))[0].costUsd).toBe(2);
    expect(deduplicateSessions(parse(small, big))[0].costUsd).toBe(2);
  });

  it('ties go to the later row', () => {
    const out = deduplicateSessions(parse(row11('s1', 'm', 10, 5, 1, 0.5), row11('s1', 'm', 10, 5, 1, 0.6)));
    expect(out).toHaveLength(1);
    expect(out[0].costUsd).toBe(0.6);
  });

  it('an unmeasured row never displaces a measured row of the same session and model', () => {
    const good = row11('s1', 'm', 10, 5, 1, 0.5);
    const bad = row11('s1', 'm', 99, 99, 99, 0, 'unmeasured');
    const out = deduplicateSessions(parse(good, bad));
    expect(out).toHaveLength(1);
    expect(out[0].costSource).toBe('computed');
    expect(deduplicateSessions(parse(bad, good))[0].costSource).toBe('computed');
  });

  it('an unmeasured row is superseded by a measured new-format row under ANY model', () => {
    const un = row11('s1', 'unknown', 0, 0, 0, 0, 'unmeasured');
    const real = row11('s1', 'claude-opus-4-7', 10, 5, 1, 0.5);
    for (const rows of [parse(un, real), parse(real, un)]) {
      const out = deduplicateSessions(rows);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ model: 'claude-opus-4-7', costSource: 'computed' });
    }
  });

  it('an unmeasured row of another session is untouched by a measured row elsewhere', () => {
    const out = deduplicateSessions(
      parse(row11('s1', 'unknown', 0, 0, 0, 0, 'unmeasured'), row11('s2', 'm', 1, 1, 1, 0.1)),
    );
    expect(out).toHaveLength(2);
  });

  it('an unmeasured row stands when nothing measured exists', () => {
    const out = deduplicateSessions(parse(row11('s1', 'm', 0, 0, 0, 0, 'unmeasured')));
    expect(out).toHaveLength(1);
  });

  it('drops legacy and estimated rows when the session has any new-format row', () => {
    const out = deduplicateSessions(
      parse(row7('s1', 500, 500, 500, 5), row7('s1-est', 1, 1, 1, 1), row11('s1', 'm', 10, 5, 1, 0.5)),
    );
    expect(out.map((r) => r.sessionId).sort()).toEqual(['s1', 's1-est']);
    expect(out.find((r) => r.sessionId === 's1').costSource).toBe('computed');
  });

  it('drops a legacy snapshot of the same session even when a later new row is smaller', () => {
    const out = deduplicateSessions(parse(row7('s1', 500, 500, 500, 5), row11('s1', 'm', 10, 5, 1, 0.5)));
    expect(out).toHaveLength(1);
    expect(out[0].costUsd).toBe(0.5);
  });

  it('estimated row is dropped when the same sessionId has a new row', () => {
    const rows = parse(row11('s1', 'm', 10, 5, 1, 0.5, 'estimated'), row11('s1', 'm', 20, 5, 1, 0.9));
    const out = deduplicateSessions(rows);
    expect(out).toHaveLength(1);
    expect(out[0].costUsd).toBe(0.9);
  });

  it('keeps legacy rows for sessions that have no new rows', () => {
    const out = deduplicateSessions(parse(row7('a', 1, 1, 1, 0.1), row11('b', 'm', 1, 1, 1, 0.1)));
    expect(out).toHaveLength(2);
  });
});

describe('deduplicateSessions: unmeasured new rows vs legacy (US-0275 fix)', () => {
  it('keeps a measured legacy row when the only new-format row is unmeasured', () => {
    const md = [row7('s1', 500, 500, 500, 9.5), row11('s1', 'm', 0, 0, 0, 0, 'unmeasured')].join('\n');
    const out = deduplicateSessions(parseCostLog(md));
    expect(out.map((r) => r.costUsd)).toContain(9.5);
    expect(aggregateCostByBranch(parseCostLog(md)).main.costUsd).toBeGreaterThanOrEqual(9.5);
  });

  it('with legacy + unmeasured + measured new rows only the measured new rows remain', () => {
    const md = [
      row7('s1', 500, 500, 500, 9.5),
      row11('s1', 'm', 0, 0, 0, 0, 'unmeasured'),
      row11('s1', 'm', 10, 5, 1, 0.5),
    ].join('\n');
    const out = deduplicateSessions(parseCostLog(md));
    expect(out).toHaveLength(1);
    expect(out[0].costUsd).toBe(0.5);
  });
});

describe('parseCostLog: Cost Source validation (US-0275 fix)', () => {
  it.each(['', 'bogus'])('flags an 11-column row with cost source %p as malformed', (src) => {
    const [r] = parseCostLog(row11('s1', 'm', 1, 1, 1, 0.1, src));
    expect(r.malformed).toBe(true);
  });

  it.each(['computed', 'computed-unverified', 'computed-approx', 'fallback', 'unmeasured', 'estimated', 'legacy'])(
    'accepts known cost source %s',
    (src) => {
      const [r] = parseCostLog(row11('s1', 'm', 1, 1, 1, 0.1, src));
      expect(r.malformed).toBe(false);
    },
  );
});

describe('deduplicateSessions: legacy rows keep last-row-wins (golden)', () => {
  it('a later, smaller legacy row still wins (non-monotonic real-ledger data)', () => {
    const md = [row7('s1', 500, 500, 500, 5, 'develop'), row7('s1', 400, 400, 400, 4, 'feature/x')].join('\n');
    const out = deduplicateSessions(parseCostLog(md));
    expect(out).toHaveLength(1);
    expect(out[0].branch).toBe('feature/x');
  });
});

describe('aggregateCostByBranch: distinct sessions (US-0275)', () => {
  it('counts a mixed-model session once', () => {
    const md = [
      row11('s1', 'claude-opus-4-8', 10, 5, 0, 1),
      row11('s1', 'claude-haiku-4-5', 3, 1, 0, 0.1),
      row11('s2', 'claude-opus-4-8', 1, 1, 0, 0.2),
    ].join('\n');
    const agg = aggregateCostByBranch(parseCostLog(md));
    expect(agg.main.sessions).toBe(2);
    expect(agg.main.costUsd).toBeCloseTo(1.3);
    expect(agg.main.inputTokens).toBe(14);
  });
});

describe('aggregateDirectCostByBranch (US-0290)', () => {
  const agg = (...lines) => aggregateDirectCostByBranch(parseCostLog(lines.join('\n')));

  it('omits a branch whose only cost is -est rows', () => {
    expect(agg(row7('s1-est', 10, 5, 2, 0.3, 'feature/a'))).toEqual({});
    expect(agg(row11('s1-est', 'm', 10, 5, 2, 0.3, 'estimated', 'claude-code', 'feature/a'))).toEqual({});
  });

  it('counts only the real row when a branch has -est and real rows', () => {
    const out = agg(
      row7('s1-est', 10, 5, 2, 0.3, 'feature/a'),
      row11('s2', 'claude-opus-4-8', 100, 50, 10, 40, 'computed', 'claude-code', 'feature/a'),
    );
    expect(out['feature/a'].costUsd).toBeCloseTo(40);
    expect(out['feature/a'].sessions).toBe(1);
  });

  it('drops a row with costSource estimated even without an -est id', () => {
    const out = agg(row11('s1', 'm', 1, 1, 1, 9, 'estimated', 'claude-code', 'feature/a'));
    expect(out).toEqual({});
  });

  it('counts duplicate cumulative rows of one session once', () => {
    const out = agg(
      row11('s1', 'm', 10, 5, 1, 1, 'computed', 'claude-code', 'feature/a'),
      row11('s1', 'm', 100, 50, 10, 2, 'computed', 'claude-code', 'feature/a'),
    );
    expect(out['feature/a']).toEqual({ costUsd: 2, sessions: 1 });
  });

  it('does not double count a session spanning the ENH-0007 migration (legacy + 11-column rows)', () => {
    const out = agg(
      row7('s1', 10, 5, 1, 1, 'feature/a'),
      row11('s1', 'claude-opus-4-8', 100, 50, 10, 2.5, 'computed', 'claude-code', 'feature/a'),
    );
    expect(out['feature/a']).toEqual({ costUsd: 2.5, sessions: 1 });
  });

  it('omits est/* branches', () => {
    expect(agg(row11('s1', 'm', 1, 1, 1, 5, 'computed', 'claude-code', 'est/bug-1'))).toEqual({});
  });

  it('sums distinct sessions and models per branch; empty input gives {}', () => {
    const out = agg(
      row11('s1', 'm1', 1, 1, 1, 1, 'computed', 'claude-code', 'feature/a'),
      row11('s1', 'm2', 1, 1, 1, 0.5, 'computed', 'claude-code', 'feature/a'),
      row11('s2', 'm1', 1, 1, 1, 2, 'computed', 'claude-code', 'feature/a'),
    );
    expect(out['feature/a'].costUsd).toBeCloseTo(3.5);
    expect(out['feature/a'].sessions).toBe(2);
    expect(aggregateDirectCostByBranch([])).toEqual({});
  });
});
