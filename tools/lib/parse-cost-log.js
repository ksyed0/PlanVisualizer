'use strict';

const CONFLICT_MARKER_LINE_RE = /^(<{7}|={7}|>{7})(\s.*)?$/;
const CORRUPTED_PREFIX_RE = /^> > > > > > > /;

// Strips git stash/merge conflict-marker residue (BUG-0269): conflict marker
// lines are dropped outright (both row blocks they bracket are kept), and
// the literal "> > > > > > > " prefix left by a botched manual strip is
// removed from the start of any line that carries it.
function stripConflictMarkers(markdown) {
  const lines = markdown.split('\n');
  const out = [];
  for (const line of lines) {
    if (CONFLICT_MARKER_LINE_RE.test(line) || line === '> > > > > > > Stashed changes') continue;
    out.push(CORRUPTED_PREFIX_RE.test(line) ? line.replace(CORRUPTED_PREFIX_RE, '') : line);
  }
  return out.join('\n');
}

const COST_LOG_REGEX =
  /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(\S+)\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*([\d.]+)\s*\|/;

// Cells after Cost USD: Model | Provider | Harness | Cost Source (11-column rows).
// A row is valid with 7 (legacy) or 11 columns; anything else is malformed but
// still parsed as legacy from its first 7 fields.
const NEW_COLUMN_COUNT = 4;
const KNOWN_COST_SOURCES = new Set([
  'computed',
  'computed-unverified',
  'computed-approx',
  'fallback',
  'unmeasured',
  'estimated',
  'legacy',
]);

function trailingCells(rest) {
  // Only pipe-terminated cells count; text after the last pipe is not a cell.
  const parts = rest.split('|');
  parts.pop();
  return parts.map((c) => c.trim());
}

function parseCostLog(markdown) {
  const rows = [];
  const lines = markdown.split('\n');
  for (const line of lines) {
    const m = line.match(COST_LOG_REGEX);
    if (!m) continue;
    const cells = trailingCells(line.slice(m[0].length));
    const isNew = cells.length === NEW_COLUMN_COUNT;
    const sessionId = m[2];
    rows.push({
      date: m[1],
      sessionId,
      branch: m[3],
      inputTokens: parseInt(m[4], 10),
      outputTokens: parseInt(m[5], 10),
      cacheReadTokens: parseInt(m[6], 10),
      costUsd: parseFloat(m[7]) || 0,
      model: isNew ? cells[0] : 'unknown (legacy)',
      provider: isNew ? cells[1] : 'anthropic',
      harness: isNew ? cells[2] : 'claude-code',
      costSource: isNew ? cells[3] : sessionId.endsWith('-est') ? 'estimated' : 'legacy',
      malformed: cells.length !== 0 && (!isNew || !KNOWN_COST_SOURCES.has(cells[3])),
    });
  }
  return rows;
}

const WORKTREE_BRANCH_RE = /^claude\//;

function normalizeBranch(branch, gitLog, sessionDate) {
  if (branch && !WORKTREE_BRANCH_RE.test(branch)) return branch;
  if (!gitLog || gitLog.length === 0) return branch;
  if (!sessionDate) return branch;

  const sessionMs = new Date(sessionDate).getTime();
  let closest = null;
  let closestDiff = Infinity;

  for (const entry of gitLog) {
    const entryMs = new Date(entry.date).getTime();
    const diff = Math.abs(sessionMs - entryMs);
    if (diff < closestDiff) {
      closestDiff = diff;
      closest = entry;
    }
  }

  return closest ? closest.branch : branch;
}

function backfillUnattributed(rows, gitLog, opts = {}) {
  let count = 0;
  const result = rows.map((row) => {
    const isWorktreeBranch = !row.branch || WORKTREE_BRANCH_RE.test(row.branch);
    if (!isWorktreeBranch) return row;
    const normalized = normalizeBranch(row.branch, gitLog, row.date + 'T12:00:00Z');
    if (normalized === row.branch) return row;
    count += 1;
    return { ...row, branch: normalized, backfilled: true };
  });

  if (opts.returnCount) return { rows: result, count };
  return result;
}

const SNAPSHOT_SOURCES = new Set(['legacy', 'estimated']);

function totalTokens(row) {
  return (row.inputTokens || 0) + (row.outputTokens || 0) + (row.cacheReadTokens || 0);
}

// Rows are cumulative snapshots keyed by (sessionId, model). The winner is the
// row with the greatest total tokens (ties: later in file order); an
// 'unmeasured' row never displaces a measured one. For monotonic cumulative
// data this equals last-row-wins.
//
// Legacy/estimated rows keep last-row-wins outright: the real ledger contains
// non-monotonic legacy sequences (cause unknown), and the golden snapshot pins
// that behaviour.
//
// Legacy/estimated rows are dropped for any session that also has a MEASURED
// new-format row, because those rows are cumulative over the whole transcript
// and subsume the legacy snapshot. Unmeasured new rows carry no usage, so they
// never displace a legacy row. An unmeasured row is also dropped when the same
// session has ANY measured new-format row under any model (a later real capture
// supersedes the placeholder even when the model id differs).
function deduplicateSessions(rows) {
  const hasNewRows = new Set();
  for (const row of rows) {
    if (!SNAPSHOT_SOURCES.has(row.costSource) && row.costSource !== 'unmeasured') hasNewRows.add(row.sessionId);
  }
  const winners = new Map();
  for (const row of rows) {
    if (SNAPSHOT_SOURCES.has(row.costSource) && hasNewRows.has(row.sessionId)) continue;
    if (row.costSource === 'unmeasured' && hasNewRows.has(row.sessionId)) continue;
    const key = `${row.sessionId}\u0000${row.model}`;
    const cur = winners.get(key);
    if (!cur) {
      winners.set(key, row);
      continue;
    }
    const curMeasured = cur.costSource !== 'unmeasured';
    const rowMeasured = row.costSource !== 'unmeasured';
    if (curMeasured !== rowMeasured) {
      if (rowMeasured) winners.set(key, row);
    } else if (SNAPSHOT_SOURCES.has(row.costSource) || totalTokens(row) >= totalTokens(cur)) {
      winners.set(key, row);
    }
  }
  return Array.from(winners.values());
}

function aggregateCostByBranch(rows) {
  const deduped = deduplicateSessions(rows);
  const agg = {};
  const sessionIds = {};
  for (const row of deduped) {
    if (!agg[row.branch]) {
      agg[row.branch] = {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        costUsd: 0,
        sessions: 0,
      };
      sessionIds[row.branch] = new Set();
    }
    agg[row.branch].inputTokens += row.inputTokens;
    agg[row.branch].outputTokens += row.outputTokens;
    agg[row.branch].cacheReadTokens += row.cacheReadTokens;
    agg[row.branch].costUsd += row.costUsd;
    sessionIds[row.branch].add(row.sessionId);
    agg[row.branch].sessions = sessionIds[row.branch].size;
  }
  return agg;
}

// US-0290 (ENH-0008): real, directly-attributed cost per branch. Same winner
// selection as aggregateCostByBranch (deduplicateSessions), then drops
// hand-estimated sessions (-est ids / costSource 'estimated') and est/*
// branches. Never spread across stories; read from the live ledger each build.
function aggregateDirectCostByBranch(rows) {
  const agg = {};
  const sessionIds = {};
  for (const row of deduplicateSessions(rows)) {
    if (row.sessionId.endsWith('-est') || row.costSource === 'estimated') continue;
    if (!row.branch || row.branch.startsWith('est/')) continue;
    if (!agg[row.branch]) {
      agg[row.branch] = { costUsd: 0, sessions: 0 };
      sessionIds[row.branch] = new Set();
    }
    agg[row.branch].costUsd += row.costUsd;
    sessionIds[row.branch].add(row.sessionId);
    agg[row.branch].sessions = sessionIds[row.branch].size;
  }
  return agg;
}

module.exports = {
  parseCostLog,
  deduplicateSessions,
  aggregateCostByBranch,
  aggregateDirectCostByBranch,
  normalizeBranch,
  backfillUnattributed,
  stripConflictMarkers,
  WORKTREE_BRANCH_RE,
};
