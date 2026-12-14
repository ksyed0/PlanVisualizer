// EPIC-0053 Agent Office: HTML for wall screens and zoom-panel tabs (spec §7.6). Pure string builders.
import { AGENTS } from './scenario.js';

export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const mmss = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

export const KIND_LABEL = {
  permission: 'Permission',
  question: 'Question',
  'plan-approval': 'Plan approval',
  blocked: 'Blocked',
  stalled: 'Stalled',
};
const STATE_LABEL = {
  working: 'Working',
  hand: 'Needs you',
  sleeping: 'Sleeping',
  'your-turn': 'Your turn',
  ended: 'Ended',
};
// Status is never colour alone: each state also has a shape.
const ENV_SHAPE = { healthy: '● Healthy', deploying: '◐ Deploying', degraded: '▲ Degraded', down: '✕ Down' };
const CI = {
  success: ['✓', 'ok', 'CI passed'],
  failure: ['✕', 'bad', 'CI failed'],
  pending: ['⟳', 'wait', 'CI running'],
};
const PHASE_SHAPE = { done: '✓', active: '▶', pending: '○' };

const EPICS = [
  ['EPIC-0049', 'Cost capture', 12, 12],
  ['EPIC-0050', 'Rates refresh', 6, 6],
  ['EPIC-0051', 'SQLite layer', 9, 11],
  ['EPIC-0052', 'Review gate', 4, 7],
  ['EPIC-0053', 'Agent office', 1, 6],
];

export function progress(x) {
  const src = x.lifecycle.total ? x.lifecycle : x.todo;
  return { done: src.done, total: src.total, pct: src.total ? Math.round((100 * src.done) / src.total) : 0 };
}

const spark = (vals, w = 120, h = 28) => {
  const lo = Math.min(...vals) - 0.2;
  const hi = Math.max(...vals) + 0.2;
  const pts = vals.map((v, i) => `${(i * w) / (vals.length - 1)},${h - ((v - lo) / (hi - lo)) * h}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}"/></svg>`;
};

const prChip = (pr) => {
  if (!pr) return '';
  const [icon, cls, label] = CI[pr.ci];
  return `<span class="chip ci-${cls}" title="${label}">#${pr.number} ${icon}</span>`;
};

// ── Wall screens (small, ambient) and their zoomed tabs ──
export function screenHtml(id, ctx, big = false) {
  const { m, sessions } = ctx;
  if (id === 'plan') {
    return `<h3>Plan status</h3><div class="sub">${EPICS.length} epics · release 3.4</div>
      <div class="epics">${EPICS.map(([k, n, d, t]) => `<div class="epic"><span class="k">${big ? `${k} ${n}` : k.slice(5)}</span><span class="tbar"><i style="width:${(100 * d) / t}%"></i></span><span>${d}/${t}</span></div>`).join('')}</div>`;
  }
  if (id === 'quality') {
    const q = m.quality;
    return `<h3>Quality</h3><div class="sub">develop · coverage trend ${spark(q.trend, big ? 220 : 90, big ? 44 : 20)}</div>
      <div class="stats"><div><b>${q.coverage}%</b><small>COVERAGE</small></div><div><b>${m.tiles.tests.passed.toLocaleString()}</b><small>TESTS PASS</small></div></div>
      <div class="stats"><div><b>${q.openBugs}</b><small>OPEN BUGS</small></div><div><b>${m.tiles.tests.total - m.tiles.tests.passed}</b><small>FAILING</small></div></div>`;
  }
  if (id === 'phases') {
    return `<h3>Phase board</h3><div class="sub">Cycle ${String(m.cycle.n).padStart(3, '0')} · ${mmss(m.cycle.elapsed)}</div>
      <div class="phase-rows">${m.phases.map((p) => `<div class="phase ph-${p.status}"><span>${PHASE_SHAPE[p.status]} ${p.name}</span><span>${p.elapsed === null ? '—' : `${p.elapsed}m`}</span><span>${sessions.filter((x) => x.phase === p.name && x.derived.state !== 'ended').length} live</span></div>`).join('')}</div>`;
  }
  // Work in flight
  const rows = sessions
    .map((x) => {
      const d = x.derived;
      const cls = d.kind === 'stalled' ? 'stalled' : d.state;
      const t = progress(x);
      const pr = m.prs.find((p) => p.workKey === x.workKey);
      return `<tr><td class="k">${esc(x.workKey)}</td><td>${esc(x.agent)}</td><td>${esc(x.mode)}${x.mode !== 'prompt' ? ` · it ${x.iterations}` : ''}</td>
        <td><span class="tbar"><i style="width:${t.pct}%;background:${AGENTS[x.agent].color}"></i></span>${t.done}/${t.total}</td>
        <td>${prChip(pr)}</td>
        <td class="st st-${cls}">${d.kind === 'stalled' ? 'Stalled' : STATE_LABEL[d.state]}</td>${big ? `<td>${esc(d.reason || '')}</td>` : ''}</tr>`;
    })
    .join('');
  return `<h3>Work in flight</h3><table class="wif"><tr><th>KEY</th><th>AGENT</th><th>MODE</th><th>TASKS</th><th>PR</th><th>STATE</th>${big ? '<th>WHY</th>' : ''}</tr>${rows}</table>`;
}

// Scoreboard on the left wall: 4 tiles plus the cycle readout.
export function scoreboardHtml(m) {
  const flap = (v) =>
    `<span class="flap">${String(v)
      .split('')
      .map((c) => `<i>${esc(c)}</i>`)
      .join('')}</span>`;
  const t = m.tiles;
  return `<div class="sb-tiles">
      <div><small>ACTIVE</small>${flap(t.active)}</div>
      <div class="${t.blocked ? 'sb-alert' : ''}"><small>BLOCKED</small>${flap(t.blocked)}</div>
      <div><small>REVIEWS</small>${flap(t.reviews)}</div>
      <div><small>QUEUE</small>${flap(t.queue)}</div>
    </div><div class="sb-cycle">CYCLE ${flap(String(m.cycle.n).padStart(3, '0'))} · ${flap(mmss(m.cycle.elapsed))}</div>`;
}

const tile = (label, value, sub = '') =>
  `<div class="tile"><small>${label}</small><b>${value}</b><span>${sub}</span></div>`;

// ── Zoom panels: { kind, title, report, laptop?, tabs: [{ id, label, html }] } ──
export function panelSpec(id, ctx) {
  const { m, sessions, tick, ui } = ctx;
  if (id.startsWith('screen:')) {
    const sid = id.slice(7);
    const base = {
      plan: { title: 'Plan status', report: '../plan-status.html#status' },
      quality: { title: 'Quality', report: '../plan-status.html#charts' },
      phases: { title: 'Phase board', report: '../dashboard.html' },
      wif: { title: 'Work in flight', report: '../dashboard.html' },
    }[sid];
    const tabs = [{ id: 'main', label: base.title, html: screenHtml(sid, ctx, true) }];
    if (sid === 'quality')
      tabs.push({
        id: 'bugs',
        label: `Open bugs (${m.bugs.length})`,
        html: `<ul class="rows">${m.bugs.map((b) => `<li><span class="k">${b.id}</span> ${esc(b.title)} <span class="m">${b.workKey ? `on ${b.workKey}` : 'unassigned'}</span></li>`).join('')}</ul>`,
      });
    if (sid === 'phases') {
      tabs[0] = {
        id: 'main',
        label: 'Timeline',
        html: `<div class="timeline">${m.phases.map((p) => `<div class="tl-row ph-${p.status}"><b>${PHASE_SHAPE[p.status]} ${p.name}</b><span>${p.status}</span><span>${p.elapsed === null ? 'not started' : `${p.elapsed} min`}</span><span class="m">${p.deliverables.map(esc).join(' · ')}</span></div>`).join('')}</div>`,
      };
      tabs.push({
        id: 'cycles',
        label: 'Cycles',
        html: `<div class="polaroids">${m.cycles.map((c) => `<figure class="polaroid ${c.result}"><div class="pic">${String(c.n).padStart(3, '0')}</div><figcaption><b>${c.result === 'pass' ? '✓ Pass' : '✕ Fail'}</b> · ${c.mins} min · ${c.stories} stories${c.note ? `<br><span class="m">${esc(c.note)}</span>` : ''}</figcaption></figure>`).join('')}</div>
          <p class="m">Average ${Math.round(m.cycles.reduce((a, c) => a + c.mins, 0) / m.cycles.length)} min per cycle · ${m.cycles.filter((c) => c.result === 'pass').length}/${m.cycles.length} passed</p>`,
      });
      tabs.push({ id: 'sessions', label: 'Sessions by phase', html: phaseSessions(sessions) });
    }
    if (sid === 'wif')
      tabs.push({
        id: 'github',
        label: 'GitHub',
        html: `<div class="cards">${m.prs.map((p) => `<div class="card"><div>${prChip(p)} <b>${esc(p.title)}</b></div><div class="m">${p.workKey} · ${p.reviews ? `${p.reviews} review${p.reviews > 1 ? 's' : ''}` : 'needs review'}</div></div>`).join('')}</div>
          <p class="m">Latest deploy: staging ${esc(m.deploy.environments[1].ref)} · prod ${esc(m.deploy.environments[2].ref)}</p>`,
      });
    return { kind: sid === 'wif' ? 'WORK IN FLIGHT' : 'DASHBOARD WALL', title: base.title, report: base.report, tabs };
  }
  if (id === 'scoreboard') {
    const t = m.tiles;
    const active = m.phases.find((p) => p.status === 'active');
    return {
      kind: 'SCOREBOARD',
      title: 'Mission stats',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: 'Tiles',
          html: `<div class="tiles">${[
            tile('PHASE', active ? active.name : '—', `cycle ${m.cycle.n}`),
            tile('ACTIVE', t.active, 'sessions working'),
            tile('QUEUE', t.queue, 'stories remaining'),
            tile('REVIEWS', t.reviews, 'awaiting verdict'),
            tile('BLOCKED', t.blocked, t.blocked ? 'see beacon' : 'all clear'),
            tile('TESTS', `${t.tests.passed}/${t.tests.total}`, 'passing'),
            tile('COVERAGE', `${t.coverage}%`, 'statements'),
            tile('AI SPEND', `$${t.spend.toFixed(2)}`, 'today'),
          ].join('')}</div>`,
        },
      ],
    };
  }
  if (id === 'conductor') {
    const cats = ['all', 'error', 'review', 'test', 'bug'];
    const shown = m.log.filter((e) => ui.logFilter === 'all' || e.cat === ui.logFilter);
    const ordered = ui.tail ? shown.slice().reverse() : shown;
    return {
      kind: 'CONDUCTOR',
      title: 'Event log',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: `Log (${m.log.length})`,
          html: `<div class="filters" role="group" aria-label="Filter log">${cats.map((c) => `<button type="button" data-act="filter" data-v="${c}" aria-pressed="${ui.logFilter === c}">${{ all: 'All', error: 'Errors', review: 'Reviews', test: 'Tests', bug: 'Bugs' }[c]}</button>`).join('')}
            <label class="tail"><input type="checkbox" data-act="tail" ${ui.tail ? 'checked' : ''}> Newest first (tail)</label></div>
            <ol class="log">${ordered.map((e) => `<li class="cat-${e.cat}"><span class="m">t+${e.t}m</span> <b>${esc(e.who)}</b> ${esc(e.msg)}</li>`).join('') || '<li class="m">Nothing in this filter yet.</li>'}</ol>`,
        },
        {
          id: 'dispatch',
          label: `Dispatches (${m.dispatches.length})`,
          html: `<ol class="log">${m.dispatches.map((e) => `<li><span class="m">t+${e.t}m</span> ${esc(e.msg)}</li>`).join('')}</ol>`,
        },
      ],
    };
  }
  if (id.startsWith('desk:')) {
    const name = id.slice(5);
    const x = sessions.find((s) => s.agent === name);
    if (!x) return null;
    const tasks = m.tasksFor(x);
    const myBugs = m.bugs.filter((b) => b.workKey === x.workKey);
    const pr = m.prs.find((p) => p.workKey === x.workKey);
    const STATUS = { done: '✓ Done', 'in-progress': '▶ In progress', todo: '○ To do', blocked: '✕ Blocked' };
    const REVIEW = { approved: '✓ approved', 'in-review': '⟳ in review' };
    const t = progress(x);
    const decision = decisionHtml(x, m, tick);
    return {
      kind: `${name.toUpperCase()} · ${x.workKey}`,
      title: `${name}'s laptop`,
      report: '../dashboard.html',
      laptop: true,
      tabs: [
        ...(decision ? [{ id: 'decision', label: '✋ Decision', html: decision }] : []),
        {
          id: 'main',
          label: `Tasks ${t.done}/${t.total}`,
          html: `<div class="filters" role="group" aria-label="Task density">Density ${['S', 'M', 'L'].map((d) => `<button type="button" data-act="density" data-v="${d}" aria-pressed="${ui.density === d}">${d}</button>`).join('')}</div>
            <ol class="tasks density-${ui.density}">${tasks.map((k) => `<li class="task ts-${k.status}"><span class="m">${k.id}</span><span>${esc(k.title)}</span><span>${STATUS[k.status]}</span><span>${k.review ? `<span class="chip rv-${k.review}">${REVIEW[k.review]}</span>` : ''}</span></li>`).join('')}</ol>`,
        },
        {
          id: 'session',
          label: 'Session',
          html: `<div class="session"><img src="./assets/chars/${name.toLowerCase()}-work.webp" alt="">
            <dl>
              <dt>Agent</dt><dd>${esc(name)} · ${esc(AGENTS[name].role)}</dd>
              <dt>Model</dt><dd><span class="chip model-${m.model(name)}">${m.model(name)}</span></dd>
              <dt>Work</dt><dd>${esc(x.workKey)} · ${esc(x.phase || 'no phase')} · ${esc(x.why)}</dd>
              <dt>Mode</dt><dd>${esc(x.mode)}${x.mode !== 'prompt' ? ` · iteration ${x.iterations}` : ''}</dd>
              <dt>Branch</dt><dd><code>${esc(m.branch(x))}</code></dd>
              <dt>Worktree</dt><dd><code>${esc(x.worktreeName)}</code></dd>
              <dt>Elapsed</dt><dd>${tick - x.startedAt} min</dd>
              <dt>State</dt><dd>${esc(x.derived.kind ? KIND_LABEL[x.derived.kind] : STATE_LABEL[x.derived.state])}${x.derived.reason ? ` · ${esc(x.derived.reason)}` : ''}</dd>
              <dt>PR</dt><dd>${pr ? `${prChip(pr)} ${esc(pr.title)}` : 'none yet'}</dd>
            </dl></div>`,
        },
        {
          id: 'bugs',
          label: `Bugs (${myBugs.length})`,
          html: myBugs.length
            ? `<ul class="rows">${myBugs.map((b) => `<li><span class="k">${b.id}</span> ${esc(b.title)}</li>`).join('')}</ul>`
            : '<p class="m">No open bugs on this story.</p>',
        },
      ],
    };
  }
  if (id === 'rack') {
    const d = m.deploy;
    const deployLog = m.log.filter((e) => e.who === 'Deploy');
    return {
      kind: 'SERVER RACK',
      title: 'Deployments',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: 'Environments',
          html: `<div class="cards">${d.environments.map((e) => `<div class="card env-${e.status}"><b>${e.name}</b><div>${ENV_SHAPE[e.status]}</div><div class="m">${esc(e.ref)}</div></div>`).join('')}</div>
            <p>${d.active ? `▶ Deploying <b>${esc(d.active.ref)}</b> to ${d.active.env} (started t+${d.active.startedAt}m)` : 'No deployment running.'}</p>
            <p class="m">Owned by Deploy (DevOps Engineer). <button type="button" data-act="jump" data-v="Deploy">Go to Deploy's desk</button></p>`,
        },
        {
          id: 'alerts',
          label: `Deploy alerts (${deployLog.length})`,
          html: `<ol class="log">${deployLog.map((e) => `<li class="cat-${e.cat}"><span class="m">t+${e.t}m</span> ${esc(e.msg)}</li>`).join('') || '<li class="m">None.</li>'}</ol>`,
        },
      ],
    };
  }
  if (id === 'jar') {
    const s = m.spend;
    return {
      kind: 'TIP JAR',
      title: 'AI spend today',
      report: '../plan-status.html#costs',
      tabs: [
        {
          id: 'main',
          label: 'Spend',
          html: `<div class="tiles">${tile('TODAY', `$${s.today.toFixed(2)}`, `of $${s.budget} budget`)}${tile('USED', `${s.pct}%`, s.pct >= 93 ? '▲ over alert line' : s.pct >= 80 ? '▲ nearing budget' : 'within budget')}</div>
            <div class="meter" role="meter" aria-valuenow="${s.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Budget used"><i style="width:${Math.min(100, s.pct)}%" class="${s.pct >= 93 ? 'bad' : s.pct >= 80 ? 'warn' : ''}"></i><span style="left:80%">80%</span><span style="left:93%">93%</span></div>
            <ul class="rows">${Object.entries(s.byModel)
              .map(([k, v]) => `<li><span class="chip model-${k}">${k}</span> $${v.toFixed(2)}</li>`)
              .join('')}</ul>`,
        },
      ],
    };
  }
  if (id === 'books') {
    return {
      kind: 'BOOKSHELF',
      title: 'Memory',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: 'claude-mem',
          html: `<div class="tiles">${tile('OBSERVATIONS', m.memory.observations.toLocaleString(), 'stored')}</div><h4>Latest</h4><ul class="rows">${m.memory.latest.map((l) => `<li>📖 ${esc(l)}</li>`).join('')}</ul>`,
        },
      ],
    };
  }
  if (id === 'bell') {
    return {
      kind: 'DESK BELL',
      title: 'Alerts',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: 'Settings',
          html: `<p>The bell rings when a hand goes up or a deploy degrades. It starts muted.</p>
            <label class="row-toggle"><input type="checkbox" data-act="sound" ${ui.sound ? 'checked' : ''}> Sound</label>
            <label class="row-toggle"><input type="checkbox" disabled> Desktop notifications <span class="m">(simulated in the POC)</span></label>
            <label class="row-toggle"><input type="checkbox" data-act="deployAlerts" ${ui.deployAlerts ? 'checked' : ''}> Deploy alerts</label>`,
        },
      ],
    };
  }
  if (id === 'beacon') {
    const blocked = sessions.filter((x) => x.derived.kind === 'blocked');
    return {
      kind: 'BEACON',
      title: 'Blocked',
      report: '../dashboard.html',
      tabs: [
        {
          id: 'main',
          label: `Incidents (${blocked.length})`,
          html: blocked.length
            ? `<ul class="rows">${blocked.map((x) => `<li>✕ <b>${esc(x.agent)}</b> · ${esc(x.workKey)} · ${esc(x.derived.reason)} · ${tick - x.derived.since} min <button type="button" data-act="jump" data-v="${esc(x.agent)}">Go to desk</button></li>`).join('')}</ul>`
            : '<p class="m">Nothing is blocked. The beacon is off.</p>',
        },
      ],
    };
  }
  return null;
}

// What an agent with a raised hand (or a waiting review gate) needs from you. Controls are disabled: the POC
// shows the decision, it does not send it.
export function hasDecision(x, m) {
  return x.derived.state === 'hand' || m.approvals.some((a) => a.agent === x.agent);
}
function decisionHtml(x, m, tick) {
  if (!hasDecision(x, m)) return '';
  const d = x.derived;
  const gate = m.approvals.find((a) => a.agent === x.agent);
  const kind = d.state === 'hand' ? d.kind : 'gate';
  const since = d.state === 'hand' ? d.since : gate.since;
  const btn = (label, cls = '') => `<button type="button" class="${cls}" disabled>${esc(label)}</button>`;
  const reason = (ph) => `<input type="text" disabled placeholder="${ph}" aria-label="${ph} (simulated)">`;
  const head = `<div class="decision-head"><span class="chip ${kind === 'stalled' || kind === 'blocked' ? 'ci-bad' : 'rv-in-review'}">✋ ${esc(KIND_LABEL[kind] || gate.gate)}</span>
    <span class="m">waiting ${tick - since} min · ${esc(x.workKey)} · ${esc(x.mode)}${x.mode !== 'prompt' ? ` · iteration ${x.iterations}` : ''}</span></div>`;
  let body = '';
  if (kind === 'permission') {
    body = `<p class="ask">${esc(d.reason)}</p>
      <pre class="req"><b>${esc(d.detail?.tool || 'Tool')}</b> ${esc(d.detail?.input || '')}</pre>
      <div class="choices">${btn('Allow once', 'primary')}${btn('Always allow in this session')}${btn('Deny')}</div>`;
  } else if (kind === 'question') {
    const opts = d.detail?.options || [];
    body = `<p class="ask">${esc(d.reason)}</p>
      <div class="choices">${opts.map((o, i) => btn(o, i === 0 ? 'primary' : '')).join('')}</div>
      <div class="reply">${reason('Or type an answer')}${btn('Send')}</div>`;
  } else if (kind === 'plan-approval' || kind === 'gate') {
    const text = kind === 'gate' ? gate.reason : d.reason;
    body = `<p class="ask">${esc(text)}</p>
      <div class="choices">${btn('Approve', 'primary')}${btn('Reject')}</div>
      <div class="reply">${reason('Reason (required to reject)')}</div>`;
  } else if (kind === 'blocked') {
    const f = x.lifecycle.flagged[0];
    body = `<p class="ask">${esc(f ? `${f.taskId} is blocked: ${f.reason}` : d.reason)}</p>
      <div class="choices">${btn('Mark unblocked', 'primary')}${btn('Reassign task')}${btn('Skip task')}</div>
      <div class="reply">${reason('Note for the agent')}</div>`;
  } else if (kind === 'stalled') {
    body = `<p class="ask">${esc(d.reason)}. The session may be stuck or waiting on something outside the hooks.</p>
      <div class="choices">${btn('Nudge (send "continue")', 'primary')}${btn('Open the session')}${btn('End session')}</div>`;
  }
  return `<div class="decision">${head}${body}<p class="m sim">Simulated: in the live version these send the answer to the session.</p></div>`;
}

function phaseSessions(sessions) {
  const live = sessions.filter((x) => x.derived.state !== 'ended');
  return `<ul class="rows">${['Plan', 'Build', 'Review', 'Test', 'Deploy', null]
    .map((p) => {
      const xs = live.filter((x) => x.phase === p);
      return xs.length
        ? `<li><b>${p || 'No phase'}</b> ${xs.map((x) => `${esc(x.agent)} (${esc(x.workKey)})`).join(', ')}</li>`
        : '';
    })
    .join('')}</ul>`;
}
