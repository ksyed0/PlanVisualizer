# EPIC-0053 — Agent Office: Multi-Session 3D Pipeline View

**Status:** Design (awaiting user approval)
**Date:** 2026-12-11
**Branch:** `feature/EPIC-0053-agent-office` (from `develop`)

---

## 1. Intent

The Pipeline dashboard (`tools/generate-dashboard.js` → `docs/dashboard.html`) was
built for **one pipeline run at a time**: one current phase, one "active agent"
spotlight, one elapsed timer. In practice the user runs **several Claude Code
worktree sessions in parallel against this one project**, each on its own story,
often as long-running `/loop` or `/goal` runs.

The user wants one view that lets them:

1. **See every running session at once** — especially loops and goals.
2. **See when an agent needs them** — the agent "puts up its hand" when a session
   is waiting on a human (a question, a permission prompt, an escalated block).
3. **See progress on each running session** — iterations and tasks done.

…presented as the team's agents, rendered as animated 3D avatars working at desks
in a 3D office, merged into the Pipeline page alongside a work-in-flight panel.

Scope is **one project, many worktree sessions**. Cross-project visualisation is
out of scope.

## 2. Goals, non-goals, anti-goals

**Goals**

- A live roster of all running Claude Code sessions in this repo, wherever they run
  (main checkout or any `.claude/worktrees/*`).
- A clear, impossible-to-miss "needs you" signal per session.
- Per-session progress: loop iterations, tasks done / total, time since last activity.
- A 3D office where each running session is a desk and the working agent sits at it.
- Staged avatar fidelity: **C → B → A** (see §4), swappable without touching the
  office scene or the data layer.

**Non-goals**

- Controlling sessions from the dashboard (answering, stopping, resuming). The view
  points the user at the session; it does not act on it.
- Cross-project views; historical replay of past sessions.
- Replacing the existing Plan-Status page.
- **Downstream distribution in stages 1–3.** PlanVisualizer is the baseline SDLC harness
  that gets installed into other projects, but this epic is prototyped and proven here
  first. Shipping it through `install.sh` / `update.sh` / `migrate-config.js` is Stage 4
  (§7). Until then, nothing in stages 1–3 changes the installer.

**Anti-goals** (failure even if it technically works)

- A raised hand that the user doesn't notice, or that fires falsely and trains them to
  ignore it.
- The 3D scene making the page slow or unusable on a laptop, or blocking the data
  panels from rendering.
- A view that only works if every agent remembers to call a CLI — the human-waiting
  signal must come from Claude Code itself.

## 3. Constraints (found in the codebase)

- **Per-worktree state today.** `develop`'s repository layer stores task-lifecycle data
  in `<root>/.cache/planvisualizer.db`, where `<root>` is the running worktree. Each
  session writes a separate store; no checkout can see the others. This epic must not
  depend on changing that.
- **Dashboard refresh model.** `docs/dashboard.html` is generated server-side and then
  polls `./sdlc-status.json` every 5 s (`refreshState()` → `patchDOM()`), so it must be
  served over HTTP from the main checkout's `docs/`. New live data follows the same
  pattern: a JSON file in `docs/` polled by the page.
- **No external JS today.** The dashboard ships zero third-party scripts. three.js would
  be the first.
- **Hooks are installed by `scripts/install.sh`** (§5 merges a `Stop` hook for
  `capture-cost.js` into `.claude/settings.json`). During stages 1–3 the session hook is
  registered **only in this repo's** `.claude/settings.json`. The Stage 4 installer
  work adds it to that same idempotent merge.
- `.claude/settings.json` hook commands must work from any worktree (cwd = that worktree).

## 4. Approaches considered

Data layer — **one sensible way** (Claude Code hooks → one shared event log). The
alternatives were rejected: making the repository DB shared touches every CLI and the
migration layer; scanning `git worktree list` and reading each worktree's DB can't see
"waiting on the user" at all.

Avatar layer — three options, **user chose to stage them C → B → A**:

| Option                     | What                                                                                                             | Trade-off                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **C. Procedural**          | Low-poly figures built in code: agent colour, simple prop, portrait face badge; code-driven animation.           | No assets, fast to iterate; doesn't look like the characters. **POC stage.**                           |
| **B. Billboard portraits** | Gemini-generated transparent poses per agent (typing / idle / hand-up) on camera-facing planes in the 3D office. | < 2 MB, faithful to portraits; reads as a diorama, not 3D people. **Stage 2.**                         |
| **A. Rigged GLB**          | Gemini full-body turnaround → 3D-model skill → rigged GLB with clips (sit-type, idle, raise-hand, walk).         | The real thing; ~2–5 MB per agent, one-off asset pipeline, quality risk on stylised agents. **Final.** |

Because of the staging, the avatar is an **interface** (§6.4) with three
implementations; C ships first and stays as the fallback forever.

## 5. Data layer

### 5.1 Session hook — `tools/session-hook.js`

One script registered for these Claude Code hook events:
`SessionStart`, `UserPromptSubmit`, `Stop`, `Notification`, `PreToolUse` (matcher: `AskUserQuestion`), `PostToolUse`
(matcher: `TodoWrite|TaskCreate|TaskUpdate|Skill` only), `SessionEnd`.

On each invocation it reads the hook JSON from stdin (`session_id`, `cwd`,
`hook_event_name`, `transcript_path`, plus event fields such as `message` for
`Notification` and `prompt` for `UserPromptSubmit`) and appends **one line** to the
shared log. It must:

- Resolve the **main checkout** via `git rev-parse --git-common-dir` (parent dir), so all
  worktrees write to the same place.
- Derive `worktree` (cwd), `branch` (`git rev-parse --abbrev-ref HEAD`), and
  `storyId` (first `US-\d+` / `BUG-\d+` in the branch name, else null).
- Exit 0 fast (< 200 ms typical, hard timeout 5 s) and **never** fail the user's
  session: all errors are swallowed and written to a sidecar error log.
- Never record prompt text or notification text longer than 200 chars; never record
  tool inputs/outputs beyond the task list counts below.

Event line (`<main>/.cache/agent-sessions.jsonl`):

```json
{
  "ts": 1765440000000,
  "event": "Notification",
  "sessionId": "…",
  "worktree": "/…/.claude/worktrees/x",
  "branch": "feature/US-0298-foo",
  "storyId": "US-0298",
  "detail": { "message": "Claude needs your permission to use Bash" }
}
```

Event-specific `detail`:

| Event                      | detail                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------- |
| `SessionStart`             | `{ source }`                                                                                                                                                                                    |
| `UserPromptSubmit`         | `{ mode: "loop"                                                                                                                                                                                 | "goal" | "prompt", promptHead }`— mode detected from a leading`/loop`or`/goal` |
| `Stop`                     | `{}` (one = one completed turn / iteration)                                                                                                                                                     |
| `Notification`             | `{ message, kind: "permission"                                                                                                                                                                  | "idle" | "other" }`                                                            |
| `PostToolUse` (task tools) | `TodoWrite`: `{ todoSnapshot: { done, total } }` from the full list. `TaskCreate` / `TaskUpdate`: `{ taskDelta: { id, status } }`; the fold keeps a running per-session map of task id → status |
| `SessionEnd`               | `{ reason }`                                                                                                                                                                                    |

On `Stop`, the hook also reads the **local** worktree's lifecycle state and attaches
it. Source: the worktree's own `docs/sdlc-status.json`, which `develop`'s `SdlcMirror`
rewrites after every repository write (`tools/lib/agent-cli-repo-helpers.js`), so it
is a cheap JSON projection of `.cache/planvisualizer.db`. The hook does **not** open
SQLite. (The comment in `generate-dashboard.js` saying this file exists only in the
main checkout predates the mirror and is stale.) Filter `tasks` to `storyId` and attach
`detail.lifecycle = { done, total, flagged: [{taskId, state, reason}] }` where
`flagged` = tasks in `needs_context | blocked | escalated`. This merges per-worktree
lifecycle data into the shared log without touching the repository layer.

### 5.2 Aggregation — `docs/sessions-status.json`

After appending, the hook rewrites a compact snapshot `docs/sessions-status.json` in the
main checkout (atomic write via `orchestrator/atomic-write`). The fold logic lives in a
pure module `tools/lib/session-fold.js` (unit-tested; also usable from
`generate-dashboard.js`). The log is compacted to the last 7 days on each fold.

Snapshot shape:

```json
{
  "generatedAt": "…",
  "sessions": [
    {
      "sessionId": "…",
      "worktree": "…",
      "branch": "…",
      "storyId": "US-0298",
      "agent": "Forge",
      "mode": "loop",
      "startedAt": "…",
      "lastEventAt": "…",
      "iterations": 14,
      "tasksDone": 3,
      "tasksTotal": 7,
      "state": "working|waiting|your-turn|sleeping|stalled|ended",
      "hand": {
        "up": true,
        "reason": "Claude needs your permission to use Bash",
        "since": "…",
        "source": "notification|lifecycle"
      }
    }
  ]
}
```

### 5.3 Session state rules

- **waiting (hand up)** has two independent sources:
  - _Session source:_ see §5.4 for which signals count. Goes down on the next
    `UserPromptSubmit`, `PostToolUse` or `Stop`.
  - _Lifecycle source:_ the latest `Stop` snapshot has non-empty `flagged`. It stays up
    until a later snapshot no longer lists that task, because the task must leave
    `needs_context | blocked | escalated`. Ordinary activity does not lower it.
  - `hand.source` shows whichever is up (session first if both are).
- **sleeping** (loops only) — no events, but still inside the expected gap between
  iterations: `1.5 × loop interval` parsed from `/loop <interval>` (stored as
  `detail.loopIntervalSec` on `UserPromptSubmit`, parsed before the prompt is cut short),
  or 65 min for a self-paced `/loop` or `/goal` with no interval. Shown as a dozing
  avatar, not as stalled.
- **stalled** — no events for **10 min** (configurable in
  `plan-visualizer.config.json` → `sessions.stallMinutes`), not waiting and not sleeping.
- **ended** — `SessionEnd` seen; removed from the office after 15 min, kept in the table
  dimmed for the rest of the day.
- **working** — otherwise.
- **iterations** — count of `Stop` events since the last `UserPromptSubmit` whose mode is
  `loop`/`goal` (i.e. per loop run); for plain prompt sessions, total turns.
- **tasks shown** — when the lifecycle snapshot has `total > 0` (Conductor-driven),
  the bar and table show `lifecycle.done/total`. Otherwise they show the session's own
  task-list counts (the latest `TodoWrite` snapshot, or the running `TaskCreate` /
  `TaskUpdate` map). The table tooltip names the source.
- **cast** — who sits at the desk: see §5.5.

### 5.4 What raises a hand (session source) — decided by the user

**Hand up** (amber glow, top of _Needs you_):

| Signal                         | Hook                                                                               | Hand goes down on                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------- | ---------- |
| Permission prompt              | `Notification` with `notification_type: permission_prompt` (or elicitation dialog) | next `PostToolUse` / `UserPromptSubmit` / `Stop`                     |
| Agent asks the user a question | `PreToolUse` on `AskUserQuestion`                                                  | `PostToolUse` on `AskUserQuestion` (answered), or `UserPromptSubmit` |
| Pipeline task flagged          | lifecycle `flagged` non-empty (§5.3)                                               | task leaves `needs_context                                           | blocked | escalated` |

**Your turn** (softer state, no hand): `Notification` with `notification_type:
idle_prompt`, i.e. a session that finished its turn and is waiting at the prompt.
The desk dims and the table shows "your turn". This state is uncommon for `/loop` and
`/goal` runs, which continue on their own, so when one shows it, that is meaningful.
It clears on the next `UserPromptSubmit`.

Any other notification type is logged but changes no state. The snapshot `state`
gains `your-turn`, and `hand.kind` is `permission | question | lifecycle`.

### 5.5 Who sits at the desk — cast resolver (aligns with the skills "cast layer")

A parallel session's assessment (copied to
[`docs/superpowers/design-ref/skills-cast-layer/HANDOFF.md`](../design-ref/skills-cast-layer/HANDOFF.md)) proposes that the pipeline dispatch **skills**, with characters
as a display-only layer worked out from them. This design adopts that rule so the office
survives the move to skill-based dispatch.

The resolver is a pure function, `tools/lib/cast-resolver.js`:
`resolveCast(session) → { lead: [name, …], why }`. It tries these sources in order:

1. **Skills.** If the session's current dispatch carries `skills[]`, apply the cast rule
   using `cast.json` once it exists:
   - The character family with the most matching skills leads. Support skills never count.
   - A tie gives a pair (both avatars share the desk).
   - Skills invoked in-session are also captured: the hook records `PostToolUse` on the
     `Skill` tool as `detail.skill`.
2. **Named agent.** Otherwise, the last `agent-start` agent for the story in the local
   lifecycle/log data.
3. **Phase owner.** Otherwise, the owner of the story's current phase in
   `agents.config.json`.
4. **Conductor.** Otherwise, the Conductor. This also covers a dispatch with only
   support skills.

`why` is shown in the desk tooltip and the work-in-flight row, e.g. "2 of 3 skills are
backend" or "phase owner: Build". This matches the handoff's "Why this character".

Also adopted from the handoff:

- **The Conductor is a narrator.** It doesn't sit at a desk. It narrates the events
  feed in the first person ("Pixel has a question on US-0298").
- **Visual tokens** come from handoff §5.7 (lifted oklch character colours, status
  colours).
- **Repeat characters.** Same-lead concurrency ("Forge ×2") is the ghost-copy rule in §6.2.

**Where this design differs:**

- **The unit is different.** The office's unit is a **Claude Code session** (a desk),
  which holds many dispatches over time. The handoff's unit is a single **dispatch** (a
  card). The desk shows the lead of the session's _current_ dispatch.
- **Stations vs. desks.** Stations (Blueprint / Build / Review / Test) aren't the
  layout. They show as each desk's phase tag.
- **Raw view.** The cast/raw toggle is in scope later: a raw-view switch swaps avatars
  for neutral chips. It is not needed for Stage 1.

## 6. Presentation

### 6.1 Placement

Merged into the **Pipeline** page (no new tab). When ≥ 1 non-ended session exists, a new
**Agent Office** band replaces the single-agent spotlight at the top of the page; the
existing phase strip, events feed, quality and agent grid remain below. With zero
sessions the page looks as it does today, plus a collapsed "No live sessions" office strip.

```
┌──────────────────────── Agent Office ─────────────────────┬── Needs you (2) ──────┐
│  3D office (three.js, orbit camera)                        │ ✋ Pixel · US-0298     │
│   [desk US-0298 ✋]  [desk US-0301 ⟳14]  [desk BUG-0270 …] │   permission: Bash    │
│   floating labels: story · iter · 3/7 tasks                │   4m · worktree path  │
│                                                            │ ✋ Forge · US-0301     │
├──────────────────── Work in flight ────────────────────────┴───────────────────────┤
│ Story   Agent  Mode  Iter  Tasks  State     Last activity  Worktree               │
│ US-0298 Pixel  loop   14   3/7    waiting   4m             …/worktrees/abc        │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Office scene

- One desk per non-ended session, laid out on a grid that grows (rows of 4). Desk shows
  a floating label: story ID, mode icon (loop/goal/prompt), iteration count, task bar.
- The session's agent sits at the desk. An agent in several sessions appears at each desk
  (second and later instances slightly translucent).
- Idle agents (not in any session) stand in a lounge corner.
- Clicking a desk or a "Needs you" row highlights both and copies the worktree path.

### 6.3 Raised hand

When `hand.up`: avatar plays **raise-hand**, desk glows amber and pulses, a ✋ marker
floats above, the session sorts to the top of **Needs you** with reason and age, and the
page title gains a count prefix (`(2) Pipeline`). An optional browser notification fires
once per new hand-up (opt-in toggle, off by default).

### 6.4 Avatar interface

```js
// docs/office/avatars/*.js — each module exports:
createAvatar({ agentName, color, portraitUrl, three }) → {
  object3d,                    // THREE.Object3D placed by the scene
  setState(state),             // 'idle' | 'working' | 'hand-up' | 'stalled' | 'walking'
  update(dt),                  // per-frame animation tick
  dispose(),
}
```

Implementations: `procedural.js` (C), `billboard.js` (B), `gltf.js` (A). A per-agent
setting `avatarKind` in `agents.config.json` (default `procedural`) selects one; any
load failure falls back to `procedural`. The scene and data layer never branch on kind.

### 6.5 Rendering & performance

- three.js vendored at a pinned version under `docs/vendor/three/` (module build), loaded
  **only** when the office band is present — never blocks the data panels.
- Data panels (Needs you, Work in flight) are plain DOM, patched from
  `sessions-status.json` on the existing 5 s tick; they work even if WebGL is unavailable
  (office band then shows a static portrait-card fallback).
- Render loop pauses when the tab is hidden; target ≤ 30 % of one core on a laptop with
  6 sessions.
- Respect `prefers-reduced-motion` (no idle bob; hand-up shown as static pose + glow).

## 7. Stages

1. **Stage 1 — Data + POC (Option C):** session hook, installer merge, fold module,
   `sessions-status.json`, Needs-you + Work-in-flight panels, office scene with
   procedural avatars. Iterate on look and signals here.
2. **Stage 2 — Option B:** Gemini-generated transparent pose sheets (typing / idle /
   hand-up) per agent under `docs/agents/images/poses/`, `billboard.js`.
3. **Stage 3 — Option A** (sized once the user picks the third-party 3D-model skill;
   not needed before then): Gemini full-body turnarounds → 3D-model skill → rigged GLBs
   with the four clips under `docs/agents/models/`, `gltf.js`, lazy loading with
   procedural placeholders until each model arrives.

4. **Stage 4 — Package for downstream projects:** add the session hook to the
   `install.sh` hook merge; add `tools/session-hook.js`, the fold/cast modules,
   `docs/office/`, the vendored three.js and the avatar assets to the install/update copy
   lists; add a `migrate-config.js` step for the new `sessions` / `avatarKind` config
   keys; extend the doctor checks; add installer tests.

Each stage is shippable on its own and goes through the normal story/PR flow.

## 8. Testing

- Unit (Jest): `session-fold.js` state rules (waiting / stalled / ended / iterations /
  hand-down), storyId parsing, mode detection, hook resilience (bad stdin, no git).
- Integration: hook script end-to-end with fixture stdin into a temp repo with a worktree.
- Playwright: Pipeline page with fixture `sessions-status.json` — panels render, hand-up
  row sorts first, WebGL-off fallback renders.
- Coverage gate ≥ 80 % applies to new `tools/` code; `docs/office/` browser modules are
  covered by Playwright.

## 9. Left to the builder

- Story breakdown and IDs (EPIC-0053 reserved), exact visual styling of the office
  (follow the dashboard's existing dark/light tokens), camera defaults, desk layout
  details, three.js version choice, and the Gemini / 3D-model prompts for stages 2–3.
