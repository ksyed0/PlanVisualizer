// EPIC-0053 Agent Office: POC spike renderer (2.5D). Simulated data only, from scenario.js and mission.js.
//
// Layering on a fixed 1376×768 stage (the generated room image):
//   room.webp → wall hit-areas → floor (desks, characters, props; z = floor y) → lighting layer
//   → wall screens and scoreboard (they glow, so they sit above the lighting) → labels → HUD.
// Every clickable thing opens the same zoom panel, which has tabs (spec §7.6).
import { AGENTS, SCENARIO_LENGTH, replay, deriveState } from './scenario.js';
import { mission } from './mission.js';
import { esc, progress, KIND_LABEL, screenHtml, scoreboardHtml, panelSpec, hasDecision } from './panels.js';

const W = 1376;
const H = 768;
const $ = (sel) => document.querySelector(sel);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Room geometry (measured from room.webp by tools/office-spike/find-screens.py) ──
// Quads are TL, TR, BR, BL in stage pixels.
const SCREENS = [
  {
    id: 'plan',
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
    title: 'Work in flight',
    quad: [
      [780, 64],
      [1096, 230],
      [1096, 396],
      [780, 238],
    ],
    w: 560,
    h: 280,
  },
];
// Split-flap scoreboard: a band on the left wall above the first two monitors, parallel to them.
const SCOREBOARD = {
  quad: [
    [150, 230],
    [472, 74],
    [472, 134],
    [150, 290],
  ],
  w: 440,
  h: 82,
};
// Desk slots: the floor point under the chair.
const SLOTS = [
  [540, 420],
  [710, 450],
  [400, 500],
  [570, 530],
  [740, 560],
  [430, 610],
  [600, 640],
];
// Reserved stations: agents who always work at the same spot. Deploy sits at a desk beside the server rack.
const STATIONS = { Deploy: [850, 440] };
// Lounge: standing spots around the coffee table, kept clear of the desk area.
const LOUNGE = [
  [880, 590],
  [1110, 580],
  [1005, 535],
  [840, 530],
  [1065, 505],
  [790, 515],
];
// The Conductor stands in front of the Work in flight board, beside a small podium with the alert bell.
const CONDUCTOR = [955, 470];
// Props: anchor = floor or surface point under the prop's base centre.
const PROPS = {
  rack: { x: 735, y: 330, label: 'Server rack · deployments' },
  bell: { x: 900, y: 488, label: 'Desk bell · alerts' },
  beacon: { x: 1040, y: 186, label: 'Beacon · blocked work' },
  jar: { x: 948, y: 588, label: 'Tip jar · AI spend' },
  books: { x: 292, y: 600, label: 'Bookshelf · memory' },
};
// Where each hand-up sprite's raised hand is (fractions of the sprite box; tools: measured from alpha).
const HAND_AT = {
  circuit: [0.264, 0],
  compass: [0.25, 0],
  forge: [0.125, 0],
  generalist: [0.39, 0],
  keystone: [0.184, 0],
  lens: [0.172, 0],
  palette: [0.234, 0],
  pixel: [0.312, 0],
  sentinel: [0.18, 0],
  deploy: [0.9, 0],
};

const SEATED_H = 165;
const STANDING_H = 160;
// The desk is drawn in front of the chair (higher z) and overlaps the sitter's lap, so they read as behind it.
const DESK_W = 140;
const DESK_DX = -108;
const DESK_DY = -128;
const depth = (y) => 0.78 + (y - 380) / 900; // nearer the viewer = slightly larger

// UI state that survives ticks.
const ui = {
  logFilter: 'all',
  tail: true,
  density: 'M',
  sound: false,
  deployAlerts: true,
  labels: false,
  light: 'dusk',
};
let tick = 0;
let ctx = null; // { m, sessions, tick, ui } for the current tick
let panel = null; // { id, tab }
let selected = null;

// ── Stage fit and zoom ──
const stage = $('#stage');
let view = null;
function applyView() {
  const vw = innerWidth;
  const vh = innerHeight;
  const r = view || { x: 0, y: 0, w: W, h: H };
  const fit = Math.min(vw / W, vh / H);
  const s = view ? Math.min((vw * 0.82) / r.w, (vh * 0.82) / r.h) : Math.min(Math.max(vw / W, vh / H), fit * 1.12);
  stage.style.transform = `translate(${vw / 2 - (r.x + r.w / 2) * s}px, ${vh / 2 - (r.y + r.h / 2) * s + (view ? 0 : 18)}px) scale(${s})`;
}
addEventListener('resize', applyView);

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
const around = (x, y, w = 340, h = 300) => ({ x: x - w / 2, y: y - h * 0.8, w, h });

function openPanel(id, rect, tab = 'main') {
  if (!panelSpec(id, ctx)) return;
  panel = { id, tab };
  view = rect;
  applyView();
  $('#btn-back-wrap').hidden = false;
  paintPanel();
  setTimeout(
    () => {
      if (!panel || panel.id !== id) return;
      $('#zoom-panel').hidden = false;
      $('#zoom-tabs').querySelector('[aria-selected="true"]')?.focus();
    },
    reduceMotion() ? 0 : 420,
  );
}
function paintPanel() {
  if (!panel) return;
  const spec = panelSpec(panel.id, ctx);
  if (!spec) return resetView();
  if (!spec.tabs.some((t) => t.id === panel.tab)) panel.tab = spec.tabs[0].id;
  $('#zoom-panel').classList.toggle('laptop', !!spec.laptop);
  $('#zoom-kind').textContent = spec.kind;
  $('#zoom-title').textContent = spec.title;
  $('#zoom-open').href = spec.report;
  $('#zoom-tabs').innerHTML = spec.tabs
    .map(
      (t) =>
        `<button type="button" role="tab" data-tab="${t.id}" aria-selected="${t.id === panel.tab}" tabindex="${t.id === panel.tab ? 0 : -1}">${t.label}</button>`,
    )
    .join('');
  $('#zoom-tabs').hidden = spec.tabs.length < 2;
  $('#zoom-body').innerHTML = spec.tabs.find((t) => t.id === panel.tab).html;
}
function zoomOnly(rect) {
  panel = null;
  view = rect;
  $('#zoom-panel').hidden = true;
  $('#btn-back-wrap').hidden = false;
  applyView();
}
function resetView() {
  view = null;
  panel = null;
  selected = null;
  $('#zoom-panel').hidden = true;
  $('#btn-back-wrap').hidden = true;
  applyView();
  render();
}
$('#zoom-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  panel.tab = b.dataset.tab;
  paintPanel();
  $('#zoom-tabs').querySelector('[aria-selected="true"]')?.focus();
});
$('#zoom-tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const tabs = [...$('#zoom-tabs').querySelectorAll('[data-tab]')];
  const i = tabs.findIndex((t) => t.dataset.tab === panel.tab);
  tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].click();
});
// In-panel controls: log filters, tail, task density, bell settings, beacon jumps.
$('#zoom-body').addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'filter') ui.logFilter = el.dataset.v;
  if (act === 'density') ui.density = el.dataset.v;
  if (act === 'tail') ui.tail = el.checked;
  if (act === 'sound') setSound(el.checked);
  if (act === 'deployAlerts') ui.deployAlerts = el.checked;
  if (act === 'jump') return focusAgent(el.dataset.v);
  paintPanel();
});

// Accessible "button" behaviour for stage elements that are not <button>s.
function makeButton(el, label, onActivate) {
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.setAttribute('aria-label', label);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onActivate();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  });
}

// ── Wall screens and scoreboard ──
// Map a w×h box onto the quad's TL/TR/BL with an affine matrix (the quads are parallelograms).
function screenMatrix(q, w, h, inset = 0.035) {
  const cx = q.reduce((a, p) => a + p[0], 0) / 4;
  const cy = q.reduce((a, p) => a + p[1], 0) / 4;
  const [tl, tr, , bl] = q.map(([x, y]) => [x + (cx - x) * inset, y + (cy - y) * inset * 1.6]);
  return `matrix(${(tr[0] - tl[0]) / w}, ${(tr[1] - tl[1]) / w}, ${(bl[0] - tl[0]) / h}, ${(bl[1] - tl[1]) / h}, ${tl[0]}, ${tl[1]})`;
}
const screensEl = $('#screens');
for (const sc of SCREENS) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.id = `screen-${sc.id}`;
  el.style.width = `${sc.w}px`;
  el.style.height = `${sc.h}px`;
  el.style.transform = screenMatrix(sc.quad, sc.w, sc.h);
  makeButton(el, `Open ${sc.title}`, () => openPanel(`screen:${sc.id}`, quadRect(sc.quad)));
  screensEl.append(el);
}
const sb = document.createElement('div');
sb.className = 'scoreboard';
sb.style.width = `${SCOREBOARD.w}px`;
sb.style.height = `${SCOREBOARD.h}px`;
sb.style.transform = screenMatrix(SCOREBOARD.quad, SCOREBOARD.w, SCOREBOARD.h, 0);
makeButton(sb, 'Open mission stats scoreboard', () => openPanel('scoreboard', quadRect(SCOREBOARD.quad, 60)));
screensEl.append(sb);
$('#wall-left').addEventListener('click', () => zoomOnly({ x: 110, y: 30, w: 580, h: 420 }));
$('#wall-right').addEventListener('click', () => zoomOnly({ x: 700, y: 30, w: 440, h: 420 }));

// ── Floor: desks, props, characters ──
const floor = $('#floor');
const deskBox = (x, y) => {
  const k = depth(y);
  return { left: x + DESK_DX * k, top: y + DESK_DY * k, w: DESK_W * k };
};
[...SLOTS, ...Object.values(STATIONS)].forEach(([x, y]) => {
  const d = document.createElement('img');
  d.className = 'desk';
  d.src = './assets/desk.webp';
  d.alt = '';
  const b = deskBox(x, y);
  Object.assign(d.style, { width: `${b.w}px`, left: `${b.left}px`, top: `${b.top}px`, zIndex: String(y + 2) });
  floor.append(d);
});

// Props are buttons on the floor layer, stacked by their base y like everything else.
const PROP_ART = {
  rack: `<img src="./assets/rack.webp" alt="" class="rack-img"><span class="rack-leds"></span>`,
  bell: `<svg viewBox="0 0 40 56" width="40" height="56" aria-hidden="true"><path d="M8 54 L12 26 L28 26 L32 54 Z" fill="oklch(42% 0.06 55)"/><path d="M6 26 L34 26 L32 22 L8 22 Z" fill="oklch(52% 0.07 55)"/><ellipse cx="20" cy="21" rx="11" ry="3" fill="oklch(70% 0.02 250)"/><path d="M11 21 Q20 4 29 21 Z" fill="oklch(82% 0.12 85)"/><circle cx="20" cy="9" r="2.2" fill="oklch(82% 0.12 85)"/></svg>`,
  beacon: `<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><rect x="5" y="22" width="20" height="6" rx="2" fill="oklch(35% 0.02 250)"/><path d="M7 23 Q15 2 23 23 Z" class="dome"/></svg>`,
  jar: `<svg viewBox="0 0 34 44" width="34" height="44" aria-hidden="true"><defs><clipPath id="jarclip"><path d="M5 10 Q4 42 17 42 Q30 42 29 10 Z"/></clipPath></defs><rect class="coins" x="0" y="42" width="34" height="0" clip-path="url(#jarclip)"/><path d="M5 10 Q4 42 17 42 Q30 42 29 10 Z" fill="oklch(90% 0.02 220 / 0.25)" stroke="oklch(92% 0.02 220 / 0.8)" stroke-width="1.5"/><rect x="7" y="6" width="20" height="5" rx="1.5" fill="oklch(60% 0.05 60)"/></svg><span class="jar-label"></span>`,
  books: `<svg viewBox="0 0 22 26" width="22" height="26" aria-hidden="true"><rect x="3" y="2" width="16" height="22" rx="2" class="glow-book"/><rect x="5" y="5" width="12" height="2" fill="oklch(95% 0.05 90 / 0.8)"/></svg><span class="badge books-count"></span>`,
};
const propEls = {};
for (const [id, p] of Object.entries(PROPS)) {
  const el = document.createElement('div');
  el.className = `prop prop-${id}`;
  el.innerHTML = `${PROP_ART[id]}<span class="prop-label">${p.label}</span>`;
  Object.assign(el.style, { left: `${p.x}px`, top: `${p.y}px`, zIndex: String(p.y + 3) });
  makeButton(el, p.label, () => openPanel(id, around(p.x, p.y, 380, 320)));
  // The beacon hangs on the wall above the board, so it lives with the screens (above the lighting).
  (id === 'beacon' ? screensEl : floor).append(el);
  propEls[id] = el;
}
// Rack LEDs: one column per environment, drawn over the glass door (skewed to its face).
const rackLeds = propEls.rack.querySelector('.rack-leds');

const labels = document.createElement('div');
labels.id = 'labels';
stage.append(labels);

const chars = new Map();
const deskOf = new Map();
const bugLayer = document.createElement('div');
bugLayer.className = 'bug-layer';
floor.append(bugLayer);

function charFor(name) {
  if (chars.has(name)) return chars.get(name);
  const el = document.createElement('div');
  el.className = 'agent';
  el.innerHTML = `<span class="ring"></span><img class="sprite" alt=""><span class="zz">z z</span><span class="folder" hidden></span>`;
  const label = document.createElement('div');
  label.className = 'label-anchor';
  const open = () =>
    name === 'Conductor' ? openPanel('conductor', around(CONDUCTOR[0], CONDUCTOR[1], 420, 360)) : focusAgent(name);
  makeButton(el, name === 'Conductor' ? 'Conductor · open event log' : `${name}`, open);
  label.addEventListener('click', open);
  // Plates and bubbles stay hidden (spec: a quiet office); hovering or focusing an agent peeks at its label.
  if (name === 'Conductor') label.classList.add('narr');
  const peek = (on) => () => label.classList.toggle('peek', on);
  el.addEventListener('mouseenter', peek(true));
  el.addEventListener('mouseleave', peek(false));
  el.addEventListener('focus', peek(true));
  el.addEventListener('blur', peek(false));
  floor.append(el);
  labels.append(label);
  const c = {
    el,
    img: el.querySelector('img'),
    folder: el.querySelector('.folder'),
    label,
    x: null,
    y: null,
    pose: null,
  };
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
  if (moved && !reduceMotion()) {
    c.el.classList.add('walking');
    c.img.src = `./assets/chars/${name.toLowerCase()}-idle.webp`;
    c.el.style.height = `${STANDING_H * k}px`;
    clearTimeout(c.t);
    c.t = setTimeout(() => {
      c.el.classList.remove('walking');
      setPose();
    }, 2450);
  } else if (c.pose !== pose || c.x === null) setPose();
  Object.assign(c.el.style, { left: `${x}px`, top: `${y}px` });
  c.label.style.left = `${x}px`;
  c.label.style.top = `${name === 'Conductor' ? y - h * 0.55 : y - h - 8}px`;
  Object.assign(c, { x, y, pose });
}

const MODE_ICON = { loop: '⟳', goal: '◎', prompt: '›' };

function labelHtml(x, name) {
  const d = x.derived;
  const t = progress(x);
  if (d.state === 'hand') {
    const cls = d.kind === 'stalled' ? 'stalled' : 'hand';
    return `<div class="bubble ${cls}"><b>✋ ${KIND_LABEL[d.kind] || 'Needs you'} · ${tick - d.since}m</b>${esc(d.reason)}</div>`;
  }
  if (d.state === 'your-turn')
    return `<div class="bubble your-turn"><b>Your turn</b>${esc(x.workKey)} is waiting for a prompt</div>`;
  if (d.state === 'ended') return `<div class="bubble your-turn"><b>Ended</b>${esc(x.workKey)}</div>`;
  return `<div class="plate${selected === name ? ' sel' : ''}">
      <div class="row"><span class="k">${esc(x.workKey)}</span><span class="m"><span class="model">${ctx.m.model(name)[0].toUpperCase()}</span>${x.mode === 'prompt' ? '' : ` ${MODE_ICON[x.mode]} it ${x.iterations}`}</span></div>
      <div class="bar"><i style="width:${t.pct}%;background:${AGENTS[name].color}"></i></div></div>`;
}

const BUG_SVG = `<svg viewBox="0 0 16 14" width="13" height="11" aria-hidden="true"><ellipse cx="8" cy="8" rx="5" ry="5.5" fill="oklch(58% 0.2 28)"/><path d="M8 2.5 V13.5" stroke="oklch(20% 0.02 30)" stroke-width="1"/><circle cx="8" cy="3" r="2.4" fill="oklch(22% 0.02 30)"/><circle cx="5.8" cy="7" r="1.1" fill="oklch(22% 0.02 30)"/><circle cx="10.2" cy="9.5" r="1.1" fill="oklch(22% 0.02 30)"/><path d="M3 6 L1 5 M3 9 L1 10 M13 6 L15 5 M13 9 L15 10" stroke="oklch(22% 0.02 30)" stroke-width="0.9"/></svg>`;

// ── Render one tick ──
function render() {
  const now = tick;
  const snap = replay(now);
  for (const x of snap.sessions) x.derived = deriveState(x, now);
  const m = mission(now, snap.sessions);
  ctx = { m, sessions: snap.sessions, tick: now, ui };

  // Seating: a session at a desk keeps its slot; idle/ended sessions and unassigned cast go to the lounge.
  const atDesk = (x) => ['working', 'hand', 'sleeping'].includes(x.derived.state);
  const taken = new Set();
  for (const x of snap.sessions) {
    if (!atDesk(x)) deskOf.delete(x.sessionId);
    else if (deskOf.has(x.sessionId)) taken.add(deskOf.get(x.sessionId));
  }
  for (const x of snap.sessions) {
    if (atDesk(x) && !STATIONS[x.agent] && !deskOf.has(x.sessionId)) {
      const free = SLOTS.findIndex((_, i) => !taken.has(i));
      if (free < 0) continue;
      deskOf.set(x.sessionId, free);
      taken.add(free);
    }
  }
  let lounge = 0;
  const seen = new Set();
  const bugsHtml = [];
  for (const x of snap.sessions) {
    const name = x.agent;
    seen.add(name);
    const c = charFor(name);
    const d = x.derived;
    c.el.setAttribute(
      'aria-label',
      d.state === 'hand'
        ? `${name}, hand up: ${KIND_LABEL[d.kind]}, ${x.workKey}. Open decision.`
        : `${name}, ${x.workKey}, ${d.state}. Open details.`,
    );
    const seat = STATIONS[name] || (deskOf.has(x.sessionId) ? SLOTS[deskOf.get(x.sessionId)] : null);
    if (atDesk(x) && seat) {
      const [sx, sy] = seat;
      const pose = d.state === 'hand' ? 'hand' : 'work';
      place(c, name, sx, sy, pose, d.state === 'hand' ? (d.kind === 'stalled' ? 'hand stalled' : 'hand') : d.state);
      // Approval waiting: the raised hand holds a folder.
      const approval = d.state === 'hand' && m.approvals.some((a) => a.agent === name);
      c.folder.hidden = !approval;
      if (approval) {
        const [ax, ay] = HAND_AT[name.toLowerCase()] || [0.25, 0];
        Object.assign(c.folder.style, { left: `${ax * 100}%`, top: `${ay * 100}%` });
      }
      // Open bugs on this story: up to 3 critters on the desk, then "+n".
      const mine = m.bugs.filter((b) => b.workKey === x.workKey);
      if (mine.length) {
        const b = deskBox(sx, sy);
        const shown = mine.slice(0, 3);
        bugsHtml.push(
          `<button type="button" class="bugs" style="left:${b.left + b.w * 0.55}px;top:${b.top + b.w * 0.12}px;z-index:${sy + 4}" aria-label="${mine.length} open bug${mine.length > 1 ? 's' : ''} on ${esc(x.workKey)}" data-agent="${esc(name)}">${shown.map(() => BUG_SVG).join('')}${mine.length > 3 ? `<span>+${mine.length - 3}</span>` : ''}<span class="prop-label">${mine.length} bug${mine.length > 1 ? 's' : ''} · ${esc(x.workKey)}</span></button>`,
        );
      }
    } else {
      const [lx, ly] = LOUNGE[lounge++ % LOUNGE.length];
      place(c, name, lx, ly, 'idle', d.state === 'ended' ? 'ghost' : d.state);
      c.folder.hidden = true;
    }
    c.label.innerHTML = labelHtml(x, name);
  }
  bugLayer.innerHTML = bugsHtml.join('');
  for (const name of Object.keys(AGENTS)) {
    if (seen.has(name)) continue;
    const c = charFor(name);
    const [lx, ly] = LOUNGE[lounge++ % LOUNGE.length];
    place(c, name, lx, ly, 'idle', 'idle');
    c.el.setAttribute('aria-label', `${name}, in the lounge, no session`);
    c.folder.hidden = true;
    c.label.innerHTML = '';
  }

  // Conductor: the speech bubble is the head of the event log; click him for the full log.
  const cond = charFor('Conductor');
  place(cond, 'Conductor', CONDUCTOR[0], CONDUCTOR[1], 'stand', 'conductor');
  const last = m.log[m.log.length - 1];
  cond.label.innerHTML = `<div class="bubble narrator"><b>Conductor · ${m.dispatches.length} dispatches</b>${esc(snap.say)}${last ? `<span class="m">log: ${esc(last.who)} · t+${last.t}m</span>` : ''}</div>`;

  // Props
  const envCls = { healthy: 'ok', deploying: 'busy', degraded: 'warn', down: 'bad' };
  rackLeds.innerHTML = m.deploy.environments
    .map((e) => `<i class="led ${envCls[e.status]}" title="${e.name}: ${e.status}"></i>`)
    .join('');
  propEls.rack.classList.toggle('deploying', !!m.deploy.active);
  propEls.rack.setAttribute(
    'aria-label',
    `Server rack: ${m.deploy.environments.map((e) => `${e.name} ${e.status}`).join(', ')}`,
  );
  const blocked = snap.sessions.filter((x) => x.derived.kind === 'blocked');
  propEls.beacon.classList.toggle('on', blocked.length > 0);
  propEls.beacon.setAttribute(
    'aria-label',
    blocked.length ? `Beacon on: ${blocked.length} blocked` : 'Beacon off: nothing blocked',
  );
  const pct = m.spend.pct;
  const coins = propEls.jar.querySelector('.coins');
  coins.setAttribute('y', String(42 - (32 * Math.min(100, pct)) / 100));
  coins.setAttribute('height', String((32 * Math.min(100, pct)) / 100));
  propEls.jar.className = `prop prop-jar${pct >= 93 ? ' bad' : pct >= 80 ? ' warn' : ''}`;
  propEls.jar.querySelector('.jar-label').textContent = `$${Math.round(m.spend.today)}/${m.spend.budget}`;
  propEls.jar.setAttribute(
    'aria-label',
    `Tip jar: $${m.spend.today.toFixed(2)} of $${m.spend.budget} AI budget (${pct}%)`,
  );
  propEls.books.querySelector('.books-count').textContent = m.memory.observations.toLocaleString();
  propEls.bell.classList.toggle('muted', !ui.sound);

  // Walls
  for (const sc of SCREENS) $(`#screen-${sc.id}`).innerHTML = screenHtml(sc.id, ctx);
  sb.innerHTML = scoreboardHtml(m);
  paintPanel();

  // HUD
  const live = snap.sessions.filter((x) => x.derived.state !== 'ended');
  const hands = snap.sessions
    .filter((x) => x.derived.state === 'hand')
    .sort((a, b) => a.derived.since - b.derived.since);
  const gates = m.approvals.filter((a) => !hands.some((x) => x.agent === a.agent));
  $('#summary').textContent =
    `${live.length} sessions · ${hands.length + gates.length} need you · ${live.filter((x) => x.mode === 'loop').length} loops · ${live.filter((x) => x.mode === 'goal').length} goals`;
  $('#clock').textContent = `t+${now}m`;
  $('#fresh').textContent = m.freshness.stale
    ? `▲ STALE · ${m.freshness.ageSec}s`
    : `● LIVE · ${m.freshness.ageSec}s ago`;
  $('#fresh').className = `chip ${m.freshness.stale ? 'stale' : 'live'}`;
  $('#needs-count').textContent = String(hands.length + gates.length);
  const approvalBox = (a) => `<div class="approve"><span class="m">📁 ${esc(a.gate)} · simulated</span>
      <input type="text" placeholder="Reason (for reject)" disabled aria-label="Rejection reason (simulated)">
      <span><button type="button" disabled>Approve</button><button type="button" disabled>Reject</button></span></div>`;
  $('#needs-list').innerHTML =
    hands
      .map((x) => {
        const d = x.derived;
        const a = m.approvals.find((g) => g.agent === x.agent);
        return `<li><button type="button" class="${d.kind === 'stalled' ? 'stalled' : ''}" data-agent="${esc(x.agent)}">
          <img src="./assets/chars/${x.agent.toLowerCase()}-hand.webp" alt="">
          <span><span class="t">${esc(x.agent)} · ${esc(x.workKey)} · ${KIND_LABEL[d.kind]} · ${now - d.since}m</span><br><span class="r">${esc(d.reason)}</span></span></button>${a ? approvalBox(a) : ''}</li>`;
      })
      .concat(
        gates.map(
          (
            a,
          ) => `<li><button type="button" class="gate" data-agent="${esc(a.agent)}"><img src="./assets/chars/${a.agent.toLowerCase()}-work.webp" alt="">
          <span><span class="t">${esc(a.agent)} · ${esc(a.workKey)} · ${esc(a.gate)} · ${now - a.since}m</span><br><span class="r">${esc(a.reason)}</span></span></button>${approvalBox(a)}</li>`,
        ),
      )
      .join('') || '<li class="empty">Nobody has a hand up.</li>';
  // Blocked banner: text, not just the beacon.
  $('#incident').hidden = !blocked.length;
  $('#incident').innerHTML = blocked
    .map(
      (x) =>
        `✕ BLOCKED · <b>${esc(x.agent)}</b> · ${esc(x.workKey)} · ${esc(x.derived.reason)} · ${now - x.derived.since} min`,
    )
    .join('<br>');
  $('#about-meta').innerHTML = Object.entries(m.build)
    .map(([k, v]) => `<dt>${k}</dt><dd><code>${esc(v)}</code></dd>`)
    .join('');

  alertOnChange(hands, m);
}

// ── Alerts: the desk bell. Muted by default; sound only after the user turns it on. ──
let lastHands = new Set();
let lastDegraded = new Set();
let audio = null;
function ding() {
  if (!ui.sound) return;
  audio ??= new window.AudioContext();
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = 1320;
  g.gain.setValueAtTime(0.15, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.6);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.6);
  if (!reduceMotion()) {
    propEls.bell.classList.add('ring');
    setTimeout(() => propEls.bell.classList.remove('ring'), 700);
  }
}
function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4000);
}
function alertOnChange(hands, m) {
  const now = new Set(hands.map((x) => x.agent));
  for (const x of hands)
    if (!lastHands.has(x.agent)) {
      ding();
      if (ui.sound) toast(`🔔 ${x.agent} · ${KIND_LABEL[x.derived.kind]}: ${x.derived.reason}`);
    }
  const deg = new Set(
    m.deploy.environments.filter((e) => e.status === 'degraded' || e.status === 'down').map((e) => e.name),
  );
  if (ui.deployAlerts) for (const e of deg) if (!lastDegraded.has(e)) toast(`▲ Deploy alert: ${e} degraded`);
  lastHands = now;
  lastDegraded = deg;
}
function setSound(on) {
  ui.sound = on;
  $('#btn-alerts').textContent = on ? '🔔 Alerts on' : '🔕 Alerts off';
  $('#btn-alerts').setAttribute('aria-pressed', String(on));
  propEls.bell.classList.toggle('muted', !on);
}

function focusAgent(name) {
  const c = chars.get(name);
  if (!c) return;
  selected = name;
  const x = ctx.sessions.find((s) => s.agent === name);
  // A raised hand opens straight onto the decision; a working agent opens onto its tasks.
  if (x) openPanel(`desk:${name}`, around(c.x, c.y), hasDecision(x, ctx.m) ? 'decision' : 'main');
  else zoomOnly(around(c.x, c.y));
  render();
}
$('#needs-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-agent]');
  if (b) focusAgent(b.dataset.agent);
});
floor.addEventListener('click', (e) => {
  const b = e.target.closest('.bugs');
  if (b) {
    e.stopPropagation();
    focusAgent(b.dataset.agent);
    panel.tab = 'bugs';
    paintPanel();
  }
});

// ── HUD toggles ──
$('#btn-labels').addEventListener('click', () => {
  ui.labels = !ui.labels;
  document.body.classList.toggle('show-labels', ui.labels);
  $('#btn-labels').setAttribute('aria-pressed', String(ui.labels));
});
$('#btn-alerts').addEventListener('click', () => setSound(!ui.sound));
const LIGHTS = ['dusk', 'day', 'night'];
$('#btn-light').addEventListener('click', () => {
  ui.light = LIGHTS[(LIGHTS.indexOf(ui.light) + 1) % LIGHTS.length];
  document.body.dataset.light = ui.light;
  $('#btn-light').textContent = { dusk: '◐ Dusk', day: '☀ Day', night: '☾ Night' }[ui.light];
});
$('#btn-about').addEventListener('click', () => $('#about').showModal());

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
  if (e.key === 'Escape' && !$('#about').open) resetView();
});

applyView();
render();
play(true);
