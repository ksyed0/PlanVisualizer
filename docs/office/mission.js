// EPIC-0053 Agent Office: simulated Mission Control data (spec §7.6). POC only; nothing here reads real files.
//
// mission(tick, sessions) returns everything the Mission Control dashboard (tools/generate-dashboard.js)
// shows that the office did not: stat tiles, phase timeline, cycles, event log, approvals, bugs,
// GitHub PRs, deploys, spend, memory, freshness and build metadata. Like replay(), it is a pure
// function of the tick, so Step and Reset need no extra state.

export const BUDGET = 60; // dollars per day
export const MODEL_OF = {
  Pixel: 'sonnet',
  Forge: 'opus',
  Generalist: 'opus',
  Lens: 'sonnet',
  Palette: 'haiku',
  Circuit: 'sonnet',
  Sentinel: 'haiku',
  Deploy: 'sonnet',
};

// Event log, one entry per scripted beat. cat drives the log filters (All/Errors/Reviews/Tests/Bugs).
const LOG = [
  { t: 0, cat: 'info', who: 'Conductor', msg: 'Cycle 007 resumed · 6 sessions attached' },
  { t: 1, cat: 'info', who: 'Conductor', msg: 'Dispatched Pixel → US-0298 (Build)', dispatch: true },
  { t: 2, cat: 'info', who: 'Pixel', msg: 'Permission requested: Bash (npm run build)' },
  { t: 3, cat: 'test', who: 'Forge', msg: 'Unit tests: 41 passed (retry-policy.test.js)' },
  { t: 4, cat: 'review', who: 'Lens', msg: 'Review gate opened on BUG-0270: awaiting verdict' },
  { t: 5, cat: 'info', who: 'Forge', msg: 'Question raised: exponential or fixed retry policy?' },
  { t: 6, cat: 'error', who: 'GitHub', msg: 'CI failed on PR #415 (US-0301): lint' },
  { t: 6, cat: 'bug', who: 'Forge', msg: 'BUG-0274 opened: retry storm when the queue is empty' },
  { t: 7, cat: 'info', who: 'Palette', msg: 'Session idle: waiting for your next prompt' },
  { t: 8, cat: 'info', who: 'Conductor', msg: 'Dispatched Sentinel → US-0290 (Test)', dispatch: true },
  { t: 8, cat: 'test', who: 'GitHub', msg: 'CI passed on PR #412 (US-0298)' },
  { t: 9, cat: 'info', who: 'Generalist', msg: 'Planning EPIC-0053 spike changes' },
  { t: 10, cat: 'error', who: 'Circuit', msg: 'No activity for 10 min on US-0288' },
  { t: 11, cat: 'review', who: 'Lens', msg: 'Iteration 23 started on BUG-0270' },
  { t: 12, cat: 'info', who: 'Deploy', msg: 'Staging deploy started: develop@4c1e9a2' },
  { t: 12, cat: 'bug', who: 'Lens', msg: 'BUG-0270 verified fixed: closed' },
  { t: 13, cat: 'info', who: 'Deploy', msg: 'Staging healthy after deploy' },
  { t: 14, cat: 'review', who: 'Generalist', msg: 'Plan approval requested for EPIC-0053' },
  { t: 15, cat: 'error', who: 'Sentinel', msg: 'TASK-0120 blocked: needs staging credentials' },
  { t: 15, cat: 'test', who: 'GitHub', msg: 'CI passed on PR #415 (US-0301) after fix' },
  { t: 16, cat: 'test', who: 'Pixel', msg: 'Iteration 14: 12 component tests passed' },
  { t: 17, cat: 'error', who: 'Deploy', msg: 'Dev environment degraded: health check 2/3' },
];

// Task titles per work key; status is derived from the session's progress so it moves with the scenario.
const TASK_TITLES = {
  'US-0298': [
    'Alert model',
    'Toast component',
    'Alert list view',
    'Severity colours',
    'Dismiss flow',
    'A11y pass',
    'Docs',
  ],
  'US-0301': ['Policy interface', 'Exponential backoff', 'Jitter', 'Queue guard', 'Integration test'],
  'EPIC-0053': [
    'Room art',
    'Sprites',
    'Scenario',
    'Wall screens',
    'Zoom',
    'Hands up',
    'Lounge',
    'Mission Control map',
    'Review',
  ],
  'BUG-0270': [
    'Repro test',
    'Null guard',
    'Caller audit',
    'Log context',
    'Regression test',
    'Changelog',
    'Review',
    'Verify',
  ],
  'US-0305': ['Token audit', 'Colour tokens', 'Spacing tokens', 'Docs'],
  'US-0288': ['E2E harness', 'Login flow', 'Checkout flow', 'Retry flake', 'Report', 'CI wiring'],
  'US-0312': ['Pipeline config', 'Build artefact', 'Staging deploy', 'Health checks', 'Prod promotion'],
  'US-0290': ['Smoke plan', 'Staging creds', 'Smoke suite', 'Report'],
};

function tasksFor(x) {
  const titles = TASK_TITLES[x.workKey] || [];
  const src = x.lifecycle.total ? x.lifecycle : x.todo;
  const flagged = x.lifecycle.flagged[0];
  return titles.slice(0, src.total || titles.length).map((title, i) => {
    let status = i < src.done ? 'done' : i === src.done ? 'in-progress' : 'todo';
    if (flagged && i === src.done) status = 'blocked';
    // Review chips: finished tasks are reviewed; the last finished one may still be in review.
    let review = null;
    if (status === 'done') review = i === src.done - 1 && x.phase === 'Review' ? 'in-review' : 'approved';
    if (status === 'in-progress' && x.phase === 'Review') review = 'in-review';
    return { id: `TASK-${String(100 + i + x.workKey.length * 3).padStart(4, '0')}`, title, status, review };
  });
}

const PRS = (t) => [
  {
    number: 412,
    workKey: 'US-0298',
    title: 'Alerts UI: toast + list view',
    ci: t < 8 ? 'pending' : 'success',
    reviews: t < 11 ? 0 : 1,
  },
  {
    number: 415,
    workKey: 'US-0301',
    title: 'Retry policy with jitter',
    ci: t < 6 ? 'pending' : t < 11 ? 'failure' : t < 15 ? 'pending' : 'success',
    reviews: 0,
  },
  { number: 409, workKey: 'BUG-0270', title: 'Guard null story refs', ci: 'success', reviews: t < 12 ? 1 : 2 },
  { number: 417, workKey: 'US-0288', title: 'E2E checkout flow', ci: 'failure', reviews: 0 },
];

function deploy(t) {
  const staging = t >= 12 && t < 13 ? 'deploying' : 'healthy';
  const dev = t >= 17 ? 'degraded' : 'healthy';
  return {
    environments: [
      { name: 'dev', status: dev, ref: 'develop@4c1e9a2' },
      { name: 'staging', status: staging, ref: t >= 12 ? 'develop@4c1e9a2' : 'develop@91b03f7' },
      { name: 'prod', status: 'healthy', ref: 'main@v3.3.2' },
    ],
    active: staging === 'deploying' ? { env: 'staging', ref: 'develop@4c1e9a2', startedAt: 12 } : null,
  };
}

// Open bugs by owning work key; BUG-0274 appears at t6, BUG-0270 closes at t12.
function bugs(t) {
  const list = [
    { id: 'BUG-0262', workKey: 'US-0288', title: 'Flaky login selector' },
    { id: 'BUG-0266', workKey: 'US-0288', title: 'Checkout timeout on CI' },
    { id: 'BUG-0270', workKey: 'BUG-0270', title: 'Null story ref crash', closedAt: 12 },
    { id: 'BUG-0274', workKey: 'US-0301', title: 'Retry storm when the queue is empty', openedAt: 6 },
    { id: 'BUG-0259', workKey: null, title: 'Docs: stale screenshot in README' },
  ];
  return list.filter((b) => (b.openedAt ?? -1) <= t && (b.closedAt ?? Infinity) > t);
}

const CYCLES = [
  { n: 1, result: 'pass', mins: 52, stories: 3 },
  { n: 2, result: 'pass', mins: 47, stories: 4 },
  { n: 3, result: 'fail', mins: 71, stories: 2, note: 'Coverage gate' },
  { n: 4, result: 'pass', mins: 58, stories: 5 },
  { n: 5, result: 'pass', mins: 44, stories: 4 },
  { n: 6, result: 'fail', mins: 66, stories: 3, note: 'Review rejected' },
];

function phases(t) {
  // Cycle 007 started 42 minutes before t0; Plan finished, Build is running, Review opens at t11.
  const p = [
    { name: 'Plan', status: 'done', start: -42, end: -20, deliverables: ['Spec', 'Plan', 'Task list'] },
    { name: 'Build', status: 'active', start: -20, end: null, deliverables: ['US-0298', 'US-0301', 'US-0305'] },
    {
      name: 'Review',
      status: t >= 11 ? 'active' : 'pending',
      start: t >= 11 ? 11 : null,
      end: null,
      deliverables: ['BUG-0270', 'PR #412'],
    },
    {
      name: 'Test',
      status: t >= 8 ? 'active' : 'pending',
      start: t >= 8 ? 8 : null,
      end: null,
      deliverables: ['US-0288', 'US-0290'],
    },
    {
      name: 'Deploy',
      status: t >= 12 ? 'active' : 'pending',
      start: t >= 12 ? 12 : null,
      end: null,
      deliverables: ['staging', 'prod'],
    },
  ];
  for (const x of p) x.elapsed = x.start === null ? null : (x.end ?? t) - x.start;
  return p;
}

export function mission(t, sessions) {
  const live = sessions.filter((x) => x.derived.state !== 'ended');
  const hands = live.filter((x) => x.derived.state === 'hand');
  const blocked = hands.filter((x) => x.derived.kind === 'blocked');
  const approvals = [];
  for (const x of hands)
    if (x.derived.kind === 'plan-approval')
      approvals.push({
        workKey: x.workKey,
        agent: x.agent,
        gate: 'Plan approval',
        since: x.derived.since,
        reason: x.derived.reason,
      });
  if (t >= 4 && t < 11)
    approvals.push({
      workKey: 'BUG-0270',
      agent: 'Lens',
      gate: 'Code review verdict',
      since: 4,
      reason: 'Null guard ready for verdict',
    });
  const openBugs = bugs(t);
  const spend = Math.round((41.2 + 1.35 * t) * 100) / 100;
  const log = LOG.filter((e) => e.t <= t);
  return {
    tiles: {
      active: live.filter((x) => x.derived.state === 'working').length,
      blocked: blocked.length,
      reviews: approvals.length,
      queue: 24 - Math.floor(t / 6),
      tests: { passed: 1912 + t * 3, total: 1914 + t * 3 },
      coverage: Math.round((86.4 + t * 0.05) * 10) / 10,
      spend,
    },
    cycle: { n: 7, elapsed: 42 + t },
    phases: phases(t),
    cycles: CYCLES,
    log,
    dispatches: log.filter((e) => e.dispatch),
    approvals,
    bugs: openBugs,
    prs: PRS(t),
    deploy: deploy(t),
    spend: {
      today: spend,
      budget: BUDGET,
      pct: Math.round((100 * spend) / BUDGET),
      byModel: {
        opus: Math.round(spend * 0.62 * 100) / 100,
        sonnet: Math.round(spend * 0.31 * 100) / 100,
        haiku: Math.round(spend * 0.07 * 100) / 100,
      },
    },
    memory: {
      observations: 1240 + 7 * t,
      latest: [
        'Worktrees share the stash stack: commit before switching',
        'Chroma-key: flood-fill from the borders, then despill',
        'Jest ignores .claude/: override testPathIgnorePatterns in worktrees',
        'plan-status.html is ~11 MB: patch links, don’t regenerate',
      ],
    },
    quality: {
      coverage: Math.round((86.4 + t * 0.05) * 10) / 10,
      trend: [84.1, 84.9, 85.2, 85.0, 85.8, 86.1, 86.4 + t * 0.05],
      openBugs: openBugs.length,
    },
    // The simulated feed goes stale for one tick near the end so the freshness chip shows both states.
    freshness: { stale: t === 18, ageSec: t === 18 ? 95 : 4 },
    build: { version: '3.4.0-spike', commit: 'sim-2026-12-11', branch: 'feature/EPIC-0053-agent-office' },
    tasksFor,
    model: (agent) => MODEL_OF[agent] || 'sonnet',
    branch: (x) => `feature/${x.worktreeName}`,
  };
}
