'use strict';

const fs = require('fs');
const path = require('path');
const { parseCostLog, deduplicateSessions, aggregateCostByBranch } = require('../../tools/lib/parse-cost-log');

const dir = path.join(__dirname, '..', 'fixtures', 'golden');
const snapshot = fs.readFileSync(path.join(dir, 'AI_COST_LOG.snapshot.md'), 'utf8');
const golden = JSON.parse(fs.readFileSync(path.join(dir, 'cost-totals.json'), 'utf8'));

describe('golden snapshot of ledger totals (ENH-0007 P1)', () => {
  const rows = parseCostLog(snapshot);

  it('parses the same number of rows', () => {
    expect(rows).toHaveLength(golden.rowCount);
  });

  it('dedupes to the same number of rows', () => {
    expect(deduplicateSessions(rows)).toHaveLength(golden.dedupedCount);
  });

  it('reproduces per-branch totals exactly', () => {
    const agg = aggregateCostByBranch(rows);
    expect(Object.keys(agg).sort()).toEqual(Object.keys(golden.byBranch).sort());
    for (const [branch, exp] of Object.entries(golden.byBranch)) {
      expect(agg[branch].inputTokens).toBe(exp.inputTokens);
      expect(agg[branch].outputTokens).toBe(exp.outputTokens);
      expect(agg[branch].cacheReadTokens).toBe(exp.cacheReadTokens);
      expect(agg[branch].sessions).toBe(exp.sessions);
      expect(Math.abs(agg[branch].costUsd - exp.costUsd)).toBeLessThan(1e-9);
    }
  });

  it('keeps exactly the same deduped rows as the pre-ENH-0007 parser (a6b9791)', () => {
    const expected = JSON.parse(fs.readFileSync(path.join(dir, 'deduped-rows.json'), 'utf8'));
    const actual = deduplicateSessions(rows).map((r) => ({
      sessionId: r.sessionId,
      branch: r.branch,
      date: r.date,
      costUsd: r.costUsd,
    }));
    expect(actual).toEqual(expected);
  });
});
