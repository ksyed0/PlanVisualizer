// EPIC-0053 Agent Office: POC spike renderer (2.5D). Simulated data only, from scenario.js.
//
// Layering on a fixed 1376×768 stage (the generated room image):
//   room.webp → wall hit-areas → wall screens (affine-mapped HTML) → floor (desks + characters, z = floor y)
//   → labels (plates and bubbles, always on top) → HUD (outside the stage, not zoomed).
import { AGENTS, SCENARIO_LENGTH, replay, deriveState } from './scenario.js';

const W = 1376;
const H = 768;
const $ = (sel) => document.querySelector(sel);
const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ── Room geometry (measured from room.webp by tools/office-spike/find-screens.py) ──
// Quads are TL, TR, BR, BL in stage pixels.
const SCREENS = [
  {
    id: 'plan',
    report: '../plan-status.html#status',
    wall: 'left',
    title: 'Plan status',
    quad: [
      [144, 310],
      [300, 234],
      [300, 354],
      [144, 428],
    ],
    w: 320,
    h: 230,
  },
  {
    id: 'quality',
    report: '../plan-status.html#charts',
    wall: 'left',
    title: 'Quality',
    quad: [
      [322, 220],
      [478, 144],
      [478, 262],
      [322, 338],
    ],
    w: 320,
    h: 230,
  },
  {
    id: 'phases',
    report: '../dashboard.html',
    wall: 'left',
    title: 'Phase board',
    quad: [
      [500, 128],
      [658, 52],
      [658, 172],
      [500, 246],
    ],
    w: 320,
    h: 230,
  },
  {
    id: 'wif',
    report: '../dashboard.html',
    wall: 'right',
    title: 'Work in flight',
    quad: [
      [780, 64],
      [1096, 230],
      [1096, 396],
      [780, 238],
    ],
    w: 540,
    h: 270,
  },
];
// Desk slots: the floor point under the chair. Desks sit in front-left of the chair.
const SLOTS = [
  [540, 420],
  [710, 450],
  [400, 500],
  [570, 530],
  [740, 560],
  [430, 610],
  [600, 640],
];
// Lounge: standing spots around the coffee table, kept clear of the desk area.
const LOUNGE = [
  [880, 590],
  [1110, 580],
  [1005, 535],
  [840, 530],
  [1065, 505],
  [790, 515],
];
// The Conductor stands on the floor in front of the Work in flight board and narrates from there.
const CONDUCTOR = [955, 470];

const SEATED_H = 165;
// Desk offset from the chair point; the desk sprite is mirrored in CSS so its long edge faces the sitter.
// The desk is drawn in front of the chair (higher z) and overlaps the sitter's lap, so they read as behind it.
const DESK_W = 140;
const DESK_DX = -108;
const DESK_DY = -128;
const STANDING_H = 160;
const depth = (y) => 0.78 + (y - 380) / 900; // nearer the viewer = slightly larger

// ── Stage fit and zoom ──
const stage = $('#stage');
let view = null; // null = whole office; otherwise a rect in stage coords
function applyView() {
  const vw = innerWidth;
  const vh = innerHeight;
  const r = view || { x: 0, y: 0, w: W, h: H };
  const pad = view ? 0.82 : 1;
  const fit = Math.min(vw / W, vh / H);
  const s = view ? Math.min((vw * pad) / r.w, (vh * pad) / r.h) : Math.min(Math.max(vw / W, vh / H), fit * 1.12);
  const tx = vw / 2 - (r.x + r.w / 2) * s;
  const ty = vh / 2 - (r.y + r.h / 2) * s + (view ? 0 : 18);
  stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
}
addEventListener('resize', applyView);

function zoomTo(rect, panel) {
  view = rect;
  applyView();
  const zp = $('#zoom-panel');
  if (panel) {
    $('#zoom-kind').textContent = panel.kind;
    $('#zoom-title').textContent = panel.title;
    $('#zoom-body').innerHTML = panel.html;
    setTimeout(() => (zp.hidden = false), 420);
  } else zp.hidden = true;
  $('#btn-back-wrap').hidden = false;
}
function resetView() {
  view = null;
  selected = null;
  $('#zoom-panel').hidden = true;
  $('#btn-back-wrap').hidden = true;
  applyView();
  render();
}
const quadRect = (q, m = 30) => {
  const xs = q.map((p) => p[0]);
  const ys = q.map((p) => p[1]);
  return {
    x: Math.min(...xs) - m,
    y: Math.min(...ys) - m,
    w: Math.max(...xs) - Math.min(...xs) + 2 * m,
    h: Math.max(...ys) - Math.min(...ys) + 2 * m,
  };
};

// ── Wall screens ──
// Map a w×h box onto the quad's TL/TR/BL with an affine matrix (the quads are parallelograms).
function screenMatrix(q, w, h, inset = 0.035) {
  const cx = q.reduce((a, p) => a + p[0], 0) / 4;
  const cy = q.reduce((a, p) => a + p[1], 0) / 4;
  const [tl, tr, , bl] = q.map(([x, y]) => [x + (cx - x) * inset, y + (cy - y) * inset * 1.6]);
  const a = (tr[0] - tl[0]) / w;
  const b = (tr[1] - tl[1]) / w;
  const c = (bl[0] - tl[0]) / h;
  const d = (bl[1] - tl[1]) / h;
  return `matrix(${a}, ${b}, ${c}, ${d}, ${tl[0]}, ${tl[1]})`;
}
const screensEl = $('#screens');
for (const sc of SCREENS) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.id = `screen-${sc.id}`;
  el.style.width = `${sc.w}px`;
  el.style.height = `${sc.h}px`;
  el.style.transform = screenMatrix(sc.quad, sc.w, sc.h);
  el.title = `Open ${sc.title}`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    $('#zoom-open').href = sc.report;
    zoomTo(quadRect(sc.quad), {
      kind: sc.wall === 'left' ? 'DASHBOARD WALL' : 'WORK IN FLIGHT',
      title: sc.title,
      html: widget(sc.id, true),
    });
  });
  screensEl.append(el);
}
$('#wall-left').addEventListener('click', () => zoomTo({ x: 110, y: 30, w: 580, h: 420 }));
$('#wall-right').addEventListener('click', () => zoomTo({ x: 740, y: 30, w: 400, h: 400 }));

// Simulated dashboard numbers (stand-ins for plan-status / quality data).
const EPICS = [
  ['EPIC-0050', 'Cost capture', 100],
  ['EPIC-0051', 'SQLite layer', 82],
  ['EPIC-0052', 'Review gate', 57],
  ['EPIC-0053', 'Agent office', 18],
];
const PHASES = ['Plan', 'Build', 'Review', 'Test'];
const STATE_LABEL = {
  working: 'Working',
  hand: 'Needs you',
  sleeping: 'Sleeping',
  'your-turn': 'Your turn',
  ended: 'Ended',
};

let snap = { sessions: [], say: '' };
let tick = 0;

function widget(id, big = false) {
  const live = snap.sessions.filter((x) => x.derived.state !== 'ended');
  if (id === 'plan') {
    return `<h3>Plan status</h3><div class="sub">4 epics · 31 stories · release 3.4</div>
      <div class="bars">${EPICS.map(([k, n, p]) => `<div><span>${p}%</span><i style="height:${p}%;background:oklch(${60 + p / 4}% 0.14 ${150 + p})"></i><span>${big ? `${k} ${n}` : k.slice(5)}</span></div>`).join('')}</div>`;
  }
  if (id === 'quality') {
    return `<h3>Quality</h3><div class="sub">develop · last CI run</div>
      <div class="stats"><div><b>86.4%</b><small>COVERAGE</small></div><div><b>1,912</b><small>TESTS PASS</small></div></div>
      <div class="stats"><div><b>3</b><small>OPEN BUGS</small></div><div><b>8/8</b><small>CI CHECKS</small></div></div>`;
  }
  if (id === 'phases') {
    const cols = PHASES.map((p) => [p, live.filter((x) => x.phase === p)]);
    return `<h3>Phase board</h3><div class="sub">${live.length} live sessions</div>
      <div class="bars">${cols.map(([p, xs]) => `<div><span>${xs.length}</span><i style="height:${Math.max(4, xs.length * 28)}%;background:oklch(72% 0.13 ${200 + PHASES.indexOf(p) * 40})"></i><span>${big ? `${p}: ${xs.map((x) => x.agent).join(', ') || '—'}` : p}</span></div>`).join('')}</div>`;
  }
  // Work in flight
  const rows = snap.sessions
    .map((x) => {
      const d = x.derived;
      const cls = d.kind === 'stalled' ? 'stalled' : d.state;
      const t = progress(x);
      return `<tr><td class="k">${esc(x.workKey)}</td><td>${esc(x.agent)}</td><td>${esc(x.mode)}${x.mode !== 'prompt' ? ` · it ${x.iterations}` : ''}</td>
        <td><span class="tbar"><i style="width:${t.pct}%;background:${AGENTS[x.agent].color}"></i></span>${t.done}/${t.total}</td>
        <td class="st st-${cls}">${d.kind === 'stalled' ? 'Stalled' : STATE_LABEL[d.state]}</td>${big ? `<td>${esc(d.reason || '')}</td>` : ''}</tr>`;
    })
    .join('');
  return `<h3>Work in flight</h3><table class="wif"><tr><th>KEY</th><th>AGENT</th><th>MODE</th><th>TASKS</th><th>STATE</th>${big ? '<th>WHY</th>' : ''}</tr>${rows}</table>`;
}

function progress(x) {
  const src = x.lifecycle.total ? x.lifecycle : x.todo;
  return { done: src.done, total: src.total, pct: src.total ? Math.round((100 * src.done) / src.total) : 0 };
}

// ── Floor: desks and characters ──
const floor = $('#floor');
SLOTS.forEach(([x, y], i) => {
  const d = document.createElement('img');
  d.className = 'desk';
  d.src = './assets/desk.webp';
  d.alt = '';
  const k = depth(y);
  d.style.width = `${DESK_W * k}px`;
  d.style.left = `${x + DESK_DX * k}px`;
  d.style.top = `${y + DESK_DY * k}px`;
  d.style.zIndex = String(y + 2);
  d.dataset.slot = String(i);
  floor.append(d);
});

const labels = document.createElement('div');
labels.id = 'labels';
stage.append(labels);

const chars = new Map(); // agent name → { el, img, label, x, y }
let selected = null;
const deskOf = new Map(); // sessionId → slot index (sticky)

function charFor(name) {
  if (chars.has(name)) return chars.get(name);
  const el = document.createElement('div');
  el.className = 'agent';
  el.innerHTML = `<span class="ring"></span><img class="sprite" alt=""><span class="zz">z z</span>`;
  const label = document.createElement('div');
  label.className = 'label-anchor';
  el.addEventListener('click', () => focusAgent(name));
  label.addEventListener('click', () => focusAgent(name));
  floor.append(el);
  labels.append(label);
  const c = { el, img: el.querySelector('img'), label, x: null, y: null, pose: null };
  chars.set(name, c);
  return c;
}

function place(c, name, x, y, pose, cls) {
  const moved = c.x !== null && (Math.abs(c.x - x) > 2 || Math.abs(c.y - y) > 2);
  const k = depth(y);
  const h = (pose === 'idle' || pose === 'stand' ? STANDING_H : SEATED_H) * k;
  c.el.className = `agent ${cls}`;
  c.el.style.zIndex = String(Math.round(y));
  const setPose = () => {
    c.img.src = `./assets/chars/${name.toLowerCase()}-${pose}.webp`;
    c.el.style.height = `${h}px`;
  };
  if (moved && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Stand up and walk, then take the destination pose.
    c.el.classList.add('walking');
    c.img.src = `./assets/chars/${name.toLowerCase()}-idle.webp`;
    c.el.style.height = `${STANDING_H * k}px`;
    clearTimeout(c.t);
    c.t = setTimeout(() => {
      c.el.classList.remove('walking');
      setPose();
    }, 2450);
  } else if (c.pose !== pose || c.x === null) setPose();
  c.el.style.left = `${x}px`;
  c.el.style.top = `${y}px`;
  c.label.style.left = `${x}px`;
  c.label.style.top = `${name === 'Conductor' ? y - h * 0.72 : y - h - 8}px`;
  c.x = x;
  c.y = y;
  c.pose = pose;
}

const MODE_ICON = { loop: '⟳', goal: '◎', prompt: '›' };
const KIND_LABEL = {
  permission: 'Permission',
  question: 'Question',
  'plan-approval': 'Plan approval',
  blocked: 'Blocked',
  stalled: 'Stalled',
};

function labelHtml(x, name) {
  const d = x?.derived;
  if (!x) return '';
  const t = progress(x);
  const plate = `<div class="plate${selected === name ? ' sel' : ''}">
      <div class="row"><span class="k">${esc(x.workKey)}</span><span class="m">${x.mode === 'prompt' ? '' : `${MODE_ICON[x.mode]} it ${x.iterations}`}</span></div>
      <div class="bar"><i style="width:${t.pct}%;background:${AGENTS[name].color}"></i></div>
      ${selected === name ? `<div class="row"><span class="m">${esc(name)} · ${esc(x.phase || 'no phase')}</span><span class="m">${t.done}/${t.total}</span></div>` : ''}</div>`;
  if (d.state === 'hand') {
    const cls = d.kind === 'stalled' ? 'stalled' : 'hand';
    return `<div class="bubble ${cls}"><b>✋ ${KIND_LABEL[d.kind] || 'Needs you'} · ${tick - d.since}m</b>${esc(d.reason)}</div>`;
  }
  if (d.state === 'your-turn')
    return `<div class="bubble your-turn"><b>Your turn</b>${esc(x.workKey)} is waiting for a prompt</div>`;
  if (d.state === 'ended') return `<div class="bubble your-turn"><b>Ended</b>${esc(x.workKey)}</div>`;
  return plate;
}

function render() {
  const now = tick;
  snap = replay(now);
  for (const x of snap.sessions) x.derived = deriveState(x, now);

  // Who is where. A session at a desk keeps its slot; idle/ended sessions and unassigned cast go to the lounge.
  const atDesk = (x) => ['working', 'hand', 'sleeping'].includes(x.derived.state);
  const taken = new Set();
  for (const x of snap.sessions) {
    if (!atDesk(x)) deskOf.delete(x.sessionId);
    else if (deskOf.has(x.sessionId)) taken.add(deskOf.get(x.sessionId));
  }
  for (const x of snap.sessions) {
    if (atDesk(x) && !deskOf.has(x.sessionId)) {
      const free = SLOTS.findIndex((_, i) => !taken.has(i));
      if (free < 0) continue; // office full: the session waits in the lounge
      deskOf.set(x.sessionId, free);
      taken.add(free);
    }
  }
  let lounge = 0;
  const seen = new Set();
  for (const x of snap.sessions) {
    const name = x.agent;
    seen.add(name);
    const c = charFor(name);
    const d = x.derived;
    if (atDesk(x) && deskOf.has(x.sessionId)) {
      const [sx, sy] = SLOTS[deskOf.get(x.sessionId)];
      const pose = d.state === 'hand' ? 'hand' : 'work';
      const cls = d.state === 'hand' ? (d.kind === 'stalled' ? 'hand stalled' : 'hand') : d.state;
      place(c, name, sx, sy, pose, cls);
    } else {
      const [lx, ly] = LOUNGE[lounge++ % LOUNGE.length];
      place(c, name, lx, ly, 'idle', d.state === 'ended' ? 'ghost' : d.state);
    }
    c.label.innerHTML = labelHtml(x, name);
  }
  // Cast members with no session hang out in the lounge.
  for (const name of Object.keys(AGENTS)) {
    if (seen.has(name)) continue;
    const c = charFor(name);
    const [lx, ly] = LOUNGE[lounge++ % LOUNGE.length];
    place(c, name, lx, ly, 'idle', 'idle');
    c.label.innerHTML = '';
  }

  // Conductor narrates from the back corner.
  const cond = charFor('Conductor');
  place(cond, 'Conductor', CONDUCTOR[0], CONDUCTOR[1], 'stand', 'conductor');
  cond.label.innerHTML = `<div class="bubble narrator"><b>Conductor</b>${esc(snap.say)}</div>`;

  // Walls
  for (const sc of SCREENS) $(`#screen-${sc.id}`).innerHTML = widget(sc.id);
  if (!$('#zoom-panel').hidden) {
    const open = SCREENS.find((sc) => $('#zoom-title').textContent === sc.title);
    if (open) $('#zoom-body').innerHTML = widget(open.id, true);
  }

  // HUD
  const live = snap.sessions.filter((x) => x.derived.state !== 'ended');
  const needs = snap.sessions
    .filter((x) => x.derived.state === 'hand')
    .sort((a, b) => a.derived.since - b.derived.since);
  $('#summary').textContent =
    `${live.length} sessions · ${needs.length} need you · ${live.filter((x) => x.mode === 'loop').length} loops · ${live.filter((x) => x.mode === 'goal').length} goals`;
  $('#clock').textContent = `t+${now}m`;
  $('#needs-count').textContent = String(needs.length);
  $('#needs-list').innerHTML = needs.length
    ? needs
        .map((x) => {
          const d = x.derived;
          return `<li><button type="button" class="${d.kind === 'stalled' ? 'stalled' : ''}" data-agent="${esc(x.agent)}">
            <img src="./assets/chars/${x.agent.toLowerCase()}-hand.webp" alt="">
            <span><span class="t">${esc(x.agent)} · ${esc(x.workKey)} · ${KIND_LABEL[d.kind]} · ${now - d.since}m</span><br><span class="r">${esc(d.reason)}</span></span></button></li>`;
        })
        .join('')
    : '<li class="empty">Nobody has a hand up.</li>';
}

function focusAgent(name) {
  const c = chars.get(name);
  if (!c) return;
  selected = name;
  zoomTo({ x: c.x - 170, y: c.y - 250, w: 340, h: 300 });
  render();
}
$('#needs-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-agent]');
  if (b) focusAgent(b.dataset.agent);
});

// ── Playback ──
let timer = null;
const advance = () => {
  tick = tick >= SCENARIO_LENGTH ? 0 : tick + 1;
  render();
};
function play(on) {
  clearInterval(timer);
  timer = on ? setInterval(advance, 3000) : null;
  $('#btn-play').textContent = on ? 'Pause' : 'Play';
}
$('#btn-play').addEventListener('click', () => play(!timer));
$('#btn-step').addEventListener('click', () => {
  play(false);
  advance();
});
$('#btn-reset').addEventListener('click', () => {
  tick = 0;
  render();
});
$('#btn-back').addEventListener('click', resetView);
$('#btn-back2').addEventListener('click', resetView);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') resetView();
});

applyView();
render();
play(true);
