// EPIC-0053 Agent Office: POC spike. SIMULATED data only; nothing here reads real sessions.
//
// A scripted scenario replayed in the browser (the handoff's replay(tick) pattern).
// Each session record uses the facts shape from the design spec §5.3, and
// deriveState() applies the §5.5 precedence. The renderer can therefore switch
// to real snapshots later without changing.
//
// One tick = one simulated minute.

export const AGENTS = {
  Compass: { role: 'Product Owner', color: 'oklch(74% 0.14 264)' },
  Keystone: { role: 'Architect', color: 'oklch(74% 0.15 315)' },
  Palette: { role: 'UI Designer', color: 'oklch(78% 0.12 175)' },
  Pixel: { role: 'Frontend Developer', color: 'oklch(76% 0.13 225)' },
  Forge: { role: 'Backend Developer', color: 'oklch(76% 0.15 50)' },
  Lens: { role: 'Code Reviewer', color: 'oklch(84% 0.14 95)' },
  Sentinel: { role: 'Functional Tester', color: 'oklch(76% 0.15 145)' },
  Circuit: { role: 'Automation Tester', color: 'oklch(76% 0.15 350)' },
  Deploy: { role: 'DevOps Engineer', color: 'oklch(76% 0.16 45)' },
  Generalist: { role: 'No pipeline context', color: 'oklch(82% 0.12 85)' },
};

export const STALL_MIN = 10;
export const SCENARIO_LENGTH = 18;

const s = (o) => ({
  iterations: 0,
  todo: { done: 0, total: 0 },
  lifecycle: { done: 0, total: 0, flagged: [] },
  hand: { up: false },
  idleSince: null,
  endedAt: null,
  loopIntervalSec: null,
  ...o,
});

// Sessions that exist at t=0. lastEventAt / startedAt are in ticks (minutes).
export function initialSessions() {
  return [
    s({
      sessionId: 's1',
      workKey: 'US-0298',
      agent: 'Pixel',
      why: 'named by pipeline',
      phase: 'Build',
      mode: 'loop',
      loopIntervalSec: 1800,
      worktreeName: 'us-0298-alerts-ui',
      startedAt: -40,
      lastEventAt: 0,
      iterations: 13,
      lifecycle: { done: 3, total: 7, flagged: [] },
    }),
    s({
      sessionId: 's2',
      workKey: 'US-0301',
      agent: 'Forge',
      why: 'phase agent: Build',
      phase: 'Build',
      mode: 'goal',
      worktreeName: 'us-0301-retry-policy',
      startedAt: -25,
      lastEventAt: 0,
      iterations: 5,
      lifecycle: { done: 2, total: 5, flagged: [] },
    }),
    s({
      sessionId: 's3',
      workKey: 'EPIC-0053',
      agent: 'Generalist',
      why: 'no pipeline context',
      phase: null,
      mode: 'prompt',
      worktreeName: '3d-agent-avatars-99277b',
      startedAt: -60,
      lastEventAt: 0,
      iterations: 9,
      todo: { done: 4, total: 9 },
    }),
    s({
      sessionId: 's4',
      workKey: 'BUG-0270',
      agent: 'Lens',
      why: 'named by pipeline',
      phase: 'Review',
      mode: 'loop',
      loopIntervalSec: 600,
      worktreeName: 'bug-0270-null-guard',
      startedAt: -200,
      lastEventAt: 0,
      iterations: 22,
      lifecycle: { done: 6, total: 8, flagged: [] },
    }),
    s({
      sessionId: 's5',
      workKey: 'US-0305',
      agent: 'Palette',
      why: 'named by pipeline',
      phase: 'Build',
      mode: 'prompt',
      worktreeName: 'us-0305-tokens',
      startedAt: -15,
      lastEventAt: 0,
      iterations: 4,
      todo: { done: 3, total: 4 },
    }),
    s({
      sessionId: 's6',
      workKey: 'US-0288',
      agent: 'Circuit',
      why: 'phase agent: Test',
      phase: 'Test',
      mode: 'prompt',
      worktreeName: 'us-0288-e2e',
      startedAt: -30,
      lastEventAt: 0,
      iterations: 11,
      lifecycle: { done: 2, total: 6, flagged: [] },
    }),
    s({
      sessionId: 's8',
      workKey: 'US-0312',
      agent: 'Deploy',
      why: 'phase agent: Deploy',
      phase: 'Deploy',
      mode: 'loop',
      loopIntervalSec: 1800,
      worktreeName: 'us-0312-release-ladder',
      startedAt: -35,
      lastEventAt: 0,
      iterations: 6,
      lifecycle: { done: 1, total: 5, flagged: [] },
    }),
  ];
}

// Scripted events: each changes facts the way the real hook would (spec §5.3).
// `say` is the Conductor's first-person narration for that tick.
export const SCRIPT = [
  {
    t: 1,
    say: 'Morning. Seven sessions running, three teammates in the lounge.',
    ops: [
      ['beat', 's8'],
      ['beat', 's1'],
      ['beat', 's2'],
      ['beat', 's3'],
      ['beat', 's5'],
    ],
  },
  {
    t: 2,
    say: 'Pixel needs permission to run Bash on US-0298.',
    ops: [
      [
        'hand',
        's1',
        'permission',
        'Claude needs your permission to use Bash',
        { tool: 'Bash', input: 'npm run build' },
      ],
    ],
  },
  {
    t: 3,
    say: 'Forge is grinding through the retry policy.',
    ops: [
      ['beat', 's2'],
      ['task', 's2', 3, 5],
    ],
  },
  { t: 4, say: 'Lens finished iteration 22 on BUG-0270 and is dozing until the next run.', ops: [['stop', 's4']] },
  {
    t: 5,
    say: 'Forge has a question on US-0301.',
    ops: [
      [
        'hand',
        's2',
        'question',
        'Exponential or fixed retry policy?',
        { options: ['Exponential backoff', 'Fixed interval'] },
      ],
    ],
  },
  {
    t: 6,
    say: 'Pixel got the go-ahead and is back at it.',
    ops: [
      ['beat', 's8'],
      ['beat', 's1'],
      ['task', 's1', 4, 7],
    ],
  },
  {
    t: 7,
    say: 'Palette wrapped up and is waiting for your next prompt.',
    ops: [
      ['stop', 's5'],
      ['idle', 's5'],
      ['task', 's5', 4, 4],
    ],
  },
  {
    t: 8,
    say: 'New session on US-0290: Sentinel is heading to a desk.',
    ops: [
      [
        'start',
        {
          sessionId: 's7',
          workKey: 'US-0290',
          agent: 'Sentinel',
          why: 'phase agent: Test',
          phase: 'Test',
          mode: 'loop',
          loopIntervalSec: 900,
          worktreeName: 'us-0290-smoke',
          lifecycle: { done: 0, total: 4, flagged: [] },
        },
      ],
    ],
  },
  {
    t: 9,
    say: 'Generalist is planning EPIC-0053 changes.',
    ops: [
      ['beat', 's8'],
      ['beat', 's3'],
      ['task', 's3', 5, 9],
      ['beat', 's7'],
    ],
  },
  { t: 10, say: 'Circuit has gone quiet on US-0288: hand up, stalled.', ops: [['beat', 's7']] },
  {
    t: 11,
    say: 'Forge got an answer. Lens woke for iteration 23.',
    ops: [
      ['beat', 's2'],
      ['beat', 's4'],
      ['iter', 's4'],
    ],
  },
  {
    t: 12,
    say: 'Deploy is shipping develop@4c1e9a2 to staging.',
    ops: [
      ['beat', 's8'],
      ['task', 's8', 2],
    ],
  },
  {
    t: 13,
    say: 'Palette’s session ended, so she’s off to the lounge. Staging is healthy.',
    ops: [
      ['end', 's5'],
      ['beat', 's8'],
      ['iter', 's8'],
      ['task', 's8', 3],
    ],
  },
  {
    t: 14,
    say: 'Generalist wants you to approve a plan.',
    ops: [['hand', 's3', 'plan-approval', 'Plan ready for EPIC-0053 spike: approve?']],
  },
  {
    t: 15,
    say: 'Sentinel hit a blocked task on US-0290.',
    ops: [['flag', 's7', 'TASK-0120', 'blocked', 'Needs staging credentials']],
  },
  {
    t: 16,
    say: 'Pixel finished iteration 14.',
    ops: [
      ['beat', 's1'],
      ['iter', 's1'],
      ['beat', 's2'],
    ],
  },
  {
    t: 17,
    say: 'Dev degraded after the deploy. Deploy is asking whether to roll back.',
    ops: [
      [
        'hand',
        's8',
        'question',
        'Dev health 2/3 after deploy: roll back or hold?',
        { options: ['Roll back to develop@91b03f7', 'Hold and investigate'] },
      ],
    ],
  },
];

const clone = (x) => JSON.parse(JSON.stringify(x));

// Rebuild state from scratch for a tick, so Step and Reset are trivial.
export function replay(tick) {
  const sessions = initialSessions();
  const byId = (id) => sessions.find((x) => x.sessionId === id);
  let say = SCRIPT[0].say;
  for (const ev of SCRIPT) {
    if (ev.t > tick) break;
    say = ev.say;
    for (const [op, a, b, c, d] of ev.ops) {
      const x = typeof a === 'string' ? byId(a) : null;
      if (op === 'beat') {
        x.lastEventAt = ev.t;
        x.hand = { up: false };
        x.idleSince = null;
        x.lastWasStop = false;
      }
      if (op === 'hand') {
        x.lastEventAt = ev.t;
        x.hand = { up: true, kind: b, reason: c, since: ev.t, detail: d };
      }
      if (op === 'stop') {
        x.lastEventAt = ev.t;
        x.iterations += 1;
        x.hand = { up: false };
        x.lastWasStop = true;
      }
      if (op === 'iter') {
        x.iterations += 1;
      }
      if (op === 'idle') {
        x.idleSince = ev.t;
      }
      if (op === 'task') {
        if (x.lifecycle.total) x.lifecycle.done = b;
        else x.todo = { done: b, total: c };
      }
      if (op === 'end') {
        x.endedAt = ev.t;
      }
      if (op === 'flag') {
        x.lastEventAt = ev.t;
        x.lifecycle.flagged = [{ taskId: b, state: c, reason: d }];
      }
      if (op === 'start') sessions.push(s({ ...clone(a), startedAt: ev.t, lastEventAt: ev.t }));
    }
  }
  return { sessions, say };
}

// Spec §5.5 precedence: ended > hand > sleeping > your-turn > stalled > working.
// Per user direction, a stalled worker stays at the desk with a hand up, so 'stalled' renders as a hand of kind 'stalled'.
export function deriveState(x, now) {
  if (x.endedAt !== null) return { state: 'ended' };
  if (x.hand.up)
    return { state: 'hand', kind: x.hand.kind, reason: x.hand.reason, since: x.hand.since, detail: x.hand.detail };
  const f = x.lifecycle.flagged[0];
  if (f) return { state: 'hand', kind: 'blocked', reason: `${f.taskId}: ${f.reason}`, since: x.lastEventAt };
  const quiet = now - x.lastEventAt;
  const loopy = x.mode === 'loop' || x.mode === 'goal';
  const sleepWindow = x.loopIntervalSec ? (1.5 * x.loopIntervalSec) / 60 : 65;
  if (loopy && x.lastWasStop && quiet <= sleepWindow) return { state: 'sleeping' };
  if (x.idleSince !== null) return { state: 'your-turn' };
  if (quiet >= STALL_MIN)
    return { state: 'hand', kind: 'stalled', reason: `No activity for ${quiet} min`, since: x.lastEventAt + STALL_MIN };
  return { state: 'working' };
}
