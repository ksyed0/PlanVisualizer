# EPIC-0053 — Agent Office: Multi-Session 3D Pipeline View

**Status:** Approved 2026-12-11. **Current scope: visualization POC spike only** (see the box below).
**Date:** 2026-12-11
**Branch:** `feature/EPIC-0053-agent-office` (from `develop`)

> **POC spike scope (user direction, 2026-12-11).** The first build is a **visualization
> and behaviour spike**, not backend integration. It runs on **simulated session data**:
> a scripted scenario replayed in the browser, following the handoff's `replay(tick)`
> pattern. That lets the office, avatars, raised hands, sleeping, stalled and your-turn
> states, and the panels be iterated quickly.
>
> - The hook, the per-session files, the snapshot merge and user-wide registration (§5)
>   remain the **target design**, but are **not built** in the spike.
> - The simulated data uses the §5.3 facts shape, so the spike's rendering code can later
>   read real snapshots unchanged.
> - Before the spike is built, the visualization is mocked up and reviewed in a Claude
>   Design canvas.
>
> **Spike direction v3 (user feedback, 2026-12-11).** The user rejected the flat canvas
> mockup and redirected the spike. These points override §7 for the spike:
>
> - The office is the primary view, not an HTML panel: an anthropomorphized **2.5D
>   isometric office** ("it doesn't have to be real 3d"). It is built from Gemini-generated
>   imagery: a room background, a desk sprite, and per-agent pose sprites (`work` seated
>   typing, `hand` seated with arm raised, `idle` standing with a mug), chroma-keyed to
>   transparent WebP.
> - The dashboards (Plan-Status, Quality, Phase board) sit on the **left wall's monitors**.
>   **Work in flight** sits on the **right wall's board**. Click the wall to zoom to it, or
>   click a screen to zoom in and open a readable overlay. Esc or Back returns to the office.
> - **Idle workers move to the lounge**, which also covers "your turn" and ended sessions.
>   Cast members with no session wait there too, and walk to a desk when a session starts.
> - **Stalled workers stay at their desk with a hand up**, in a red-tinted variant of the
>   amber hand. They are listed in "Needs you" alongside permission, question,
>   plan-approval and blocked hands.
> - Sleeping loops stay at the desk, dimmed, with "z z". The Conductor stands in front of
>   the Work in flight board and narrates in a speech bubble.
> - Characters sit **behind** their desks: the desk is drawn in front and covers the lap.
>   A zoomed wall screen fills most of the viewport over a dimmed office. Desk labels show
>   the work key, the mode icon with the iteration count (`⟳ it 23` = loop, 23rd run;
>   `◎` = goal) and a task bar.
> - Spike code: `docs/office/` (`index.html`, `office.css`, `office.js`, `scenario.js`, `assets/`).
>   The keying script is `tools/office-spike/key-sprites.py`. Preview it with the
>   `office-spike` entry in `.claude/launch.json` (static server on :8765, `/office/`).

---

## 1. Intent

The Pipeline dashboard (`tools/generate-dashboard.js` → `docs/dashboard.html`) was
built for **one pipeline run at a time**: one current phase, one "active agent"
spotlight, one elapsed timer. In practice the user runs **several Claude Code
worktree sessions in parallel against this one project**, each on its own story,
often as long-running `/loop` or `/goal` runs.

The user wants one view that lets them:

1. **See every running session at once**, especially loops and goals.
2. **See when an agent needs them.** The agent "puts up its hand" when a session is
   waiting on a human: a question, a permission prompt, a plan approval or an escalated
   block.
3. **See progress on each running session**: iterations and tasks done.

The view shows the team's agents as animated 3D avatars working at desks in a 3D office,
merged into the Pipeline page alongside a work-in-flight panel.

Scope is **one project, many worktree sessions**. Cross-project visualisation is out of
scope.

## 2. Goals, non-goals, anti-goals

**Goals**

- A live roster of every running Claude Code session in this repo, wherever it runs (the
  main checkout or any `.claude/worktrees/*`), including worktrees whose branch predates
  this epic.
- A clear "needs you" signal per session that is hard to miss.
- Per-session progress: loop iterations, tasks done / total, time since last activity.
- A 3D office where each running session is a desk and the working agent sits at it.
- Staged avatar fidelity, **C → B → A** (§4), swappable without touching the office
  scene or the data layer.

**Non-goals**

- Controlling sessions from the dashboard (answering, stopping, resuming). The view
  points the user at the session; it does not act on it.
- Cross-project views; historical replay of past sessions.
- Replacing the existing Plan-Status page.
- **Downstream distribution before Stage 4.** PlanVisualizer is the baseline SDLC
  harness that gets installed into other projects. This epic is prototyped and proven
  here first. Shipping it through `install.sh` / `update.sh` / `migrate-config.js` is
  Stage 4 (§8). Until then nothing changes the installer.

**Anti-goals** (failures even if it technically works)

- A raised hand the user doesn't notice, or one that fires falsely and trains them to
  ignore it. This includes a hand that stays up after the user has already answered.
- A healthy session shown as stalled (for example, during a long test run).
- The hook slowing down or breaking the user's Claude Code sessions.
- Session data (paths, branch names, prompts) leaking onto the published GitHub Pages
  site.
- The 3D scene making the page slow on a laptop, or blocking the data panels.
- A view that only works if every agent remembers to call a CLI. The human-waiting signal
  must come from Claude Code itself.

## 3. Constraints (found in the codebase)

- **State is per worktree today.** `develop`'s repository layer stores task-lifecycle data
  in `<root>/.cache/planvisualizer.db`, where `<root>` is the running worktree. The
  `SdlcMirror` projects it to `<root>/docs/sdlc-status.json` after every write
  (`tools/lib/agent-cli-repo-helpers.js`). No checkout can see the others. This epic must
  not depend on changing that.
- **Dashboard refresh model.** `docs/dashboard.html` is generated server-side, then polls
  `./sdlc-status.json` every 5 s (`refreshState()` → `patchDOM()`). It must be served over
  HTTP from the main checkout's `docs/`. New live data follows the same pattern.
- **`docs/` is published.** `.github/workflows/plan-visualizer.yml` uploads `./docs` to
  GitHub Pages. `docs/sdlc-status.json` is gitignored for this reason. Any new live file in
  `docs/` must be gitignored too.
- **No external JS today.** The dashboard ships no third-party scripts. three.js would be
  the first.
- **`.claude/settings.json` is tracked per branch.** A hook added there only reaches
  worktrees whose branch contains it, so it cannot see "every session" (§5.1).
- **Locks.** `tools/lib/repository/file-lock.js` keeps lock files relative to the script
  and retries for up to about 10 s. That doesn't exclude across worktrees and is too slow
  for a hook, so it is not reused here.
- **Git paths.** `git rev-parse --git-common-dir` returns a relative `.git` in the main
  checkout and an absolute path in worktrees. Always use `--path-format=absolute`, or
  resolve the result against `cwd`.

## 4. Approaches considered

**Data layer: one sensible way.** Claude Code hooks write per-session state files into
the main checkout, which are merged into one snapshot. Rejected alternatives:

- A shared repository DB touches every CLI and the migration layer.
- Scanning `git worktree list` and reading each worktree's DB can't see "waiting on the
  user".
- A single shared append-only log races under concurrent sessions (review finding #3).

**Avatar layer: three options, staged C → B → A by user choice.**

| Option                     | What                                                                                                             | Trade-off                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **C. Procedural**          | Low-poly figures built in code: agent colour, simple prop, portrait face badge; code-driven animation.           | No assets, fast to iterate; doesn't look like the characters. **POC stage.**                           |
| **B. Billboard portraits** | Gemini-generated transparent poses per agent (typing / idle / hand-up) on camera-facing planes in the 3D office. | < 2 MB, faithful to portraits; reads as a diorama, not 3D people. **Stage 2.**                         |
| **A. Rigged GLB**          | Gemini full-body turnaround → 3D-model skill → rigged GLB with clips (sit-type, idle, raise-hand, walk).         | The real thing; ~2–5 MB per agent, one-off asset pipeline, quality risk on stylised agents. **Final.** |

Because of the staging, the avatar is an **interface** (§7.4) with three
implementations. C ships first and stays as the fallback permanently.

## 5. Data layer

### 5.1 Hook registration: user-wide, one canonical copy (decided by the user)

The hook is registered **once, user-wide**, in the user's own `~/.claude/settings.json`,
so it fires in every session regardless of branch. It points at **one canonical copy**
of the script, not at a branch checkout:

- `node tools/session-hook.js --install-user` copies `session-hook.js` and its lib
  modules into `~/.claude/planvisualizer/session-hook/` (stamped with `hookVersion`).
  It then idempotently merges the hook entries into `~/.claude/settings.json`.
  `--uninstall-user` reverses both.
- Running the install is an explicit user action. Nothing edits user settings implicitly.
- **Opt-in per repo.** On every event the script first checks for an opt-in marker at the
  repo top level: `plan-visualizer.config.json` with `sessions.enabled !== false`. With no
  marker, it exits 0 immediately. Every other project on the machine pays only a Node
  start-up and a stat.
- No home-directory path is added to any tracked file.

Registered events (every entry `"timeout": 5`; heartbeat entries `"async": true`):

| Event              | Matcher                                          | Async | Purpose                                     |
| ------------------ | ------------------------------------------------ | ----- | ------------------------------------------- |
| `SessionStart`     | —                                                | no    | create session file, resolve and cache git  |
| `UserPromptSubmit` | —                                                | no    | mode (loop / goal / prompt), lowers hands   |
| `Stop`             | —                                                | no    | iteration count, refresh branch             |
| `Notification`     | —                                                | no    | permission, idle, elicitation signals       |
| `PreToolUse`       | `*`                                              | yes   | heartbeat (tool name only)                  |
| `PreToolUse`       | `AskUserQuestion` / `ExitPlanMode`               | no    | raise question / plan-approval hand         |
| `PostToolUse`      | `*`                                              | yes   | heartbeat; lowers permission/question hands |
| `PostToolUse`      | `TodoWrite`, `TaskCreate`, `TaskUpdate`, `Skill` | yes   | task counts, skills used                    |
| `SessionEnd`       | —                                                | no    | mark ended (best effort; short timeout)     |

(Matchers are regexes. The `AskUserQuestion` / `ExitPlanMode` and task-tool rows each
become one entry using regex alternation.)

### 5.2 Session hook: `tools/session-hook.js`

On each invocation the hook reads the hook JSON from stdin (`session_id`, `cwd`,
`hook_event_name`, plus event fields such as `notification_type` / `message`, `prompt`,
`tool_name`, and `tool_input` for task tools only). It must:

- **Resolve git once.** At `SessionStart`, or lazily on the first event if
  `SessionStart` was missed, resolve:
  - `mainRoot`: the parent of `git rev-parse --path-format=absolute --git-common-dir`
  - `worktreeRoot`: `git rev-parse --show-toplevel`, since `cwd` may be a subdirectory
  - `branch`

  Cache all three in the session file. Refresh `branch` on `Stop` only. Heartbeats run no
  git commands.

- **Write only its own files.** It appends to `<mainRoot>/.cache/agent-sessions/<sessionId>.jsonl`
  (raw events, local only) and rewrites `<mainRoot>/.cache/agent-sessions/<sessionId>.json`
  (folded per-session facts, atomic write). No other session writes these files, so
  there are no cross-session races at this step.
- **Merge into the snapshot** (§5.4) after updating its own file.
- **Never break the session.** Always exit 0. Swallow every error into
  `<mainRoot>/.cache/agent-sessions/_errors.log`. Target < 100 ms for synchronous
  events. Never write to stdout, so no hook output reaches Claude.
- **Privacy.** Record no prompt text and no tool inputs or outputs, except:
  - mode and loop interval parsed from the prompt (`/loop 30m …` → `loop`, 1800 s)
  - task counts from task-tool inputs
  - the skill name from `Skill`
  - notification `message`, truncated to 120 chars

**Work key** (the desk label), first match wins:

1. a `US-` or `BUG-` id in the branch name, which is also `storyId` and enables the
   lifecycle filter
2. an `EPIC-` or `ENH-` id
3. the worktree directory basename

**Lifecycle read.** On `Stop` and on heartbeats, the hook reads
`<worktreeRoot>/docs/sdlc-status.json`, **throttled by mtime** (the last mtime is
cached in the session file). It filters `tasks` to `storyId` and stores
`lifecycle = { done, total, flagged: [{taskId, state, reason}] }`. `flagged` means tasks
in the states `needs_context`, `blocked` or `escalated` (state names verified against
`tools/lib/agent-lifecycle-state.js:5`). The hook never opens SQLite.

### 5.3 Per-session facts (`<sessionId>.json`)

The session file holds **facts only, no derived time-based state**:

```json
{
  "schemaVersion": 1,
  "hookVersion": "1.0.0",
  "sessionId": "…",
  "worktreeName": "3d-agent-avatars-pipeline-99277b",
  "worktreeRel": ".claude/worktrees/3d-agent-avatars-pipeline-99277b",
  "branch": "feature/US-0298-foo",
  "workKey": "US-0298",
  "storyId": "US-0298",
  "mode": "loop",
  "loopIntervalSec": 1800,
  "modeStartedAt": "…",
  "startedAt": "…",
  "lastEventAt": "…",
  "lastEvent": "PostToolUse",
  "iterations": 14,
  "todo": { "done": 3, "total": 7, "source": "TodoWrite" },
  "lifecycle": { "done": 2, "total": 5, "flagged": [] },
  "skillsUsed": ["superpowers:test-driven-development"],
  "agentHint": "Forge",
  "hand": { "up": true, "kind": "permission", "reason": "Claude needs your permission to use Bash", "since": "…" },
  "idleSince": null,
  "endedAt": null
}
```

Rules the hook applies when folding an event into facts:

- **`hand` (session sources)**, raised by:
  - `Notification` of type `permission_prompt` or `elicitation_dialog` → `kind: permission`
  - `PreToolUse(AskUserQuestion)` → `kind: question`
  - `PreToolUse(ExitPlanMode)` → `kind: plan-approval`

  It is **lowered by** the next `PostToolUse` (any tool, via the heartbeat),
  `UserPromptSubmit` or `Stop`.

- **Lifecycle hand.** It is not stored in `hand`. It is derived from
  `lifecycle.flagged`, so it stays up until the task leaves the flagged states, and
  ordinary activity does not lower it.
- **`idleSince`** is set by `Notification` of type `idle_prompt`, and cleared by
  `UserPromptSubmit` or any tool event.
- **`iterations`** counts `Stop` events since `modeStartedAt`. A new `UserPromptSubmit`
  resets the mode and the count **only if** it starts a new `/loop` or `/goal`, or is a
  plain prompt while not in a loop. Iteration-triggered prompts must not reset it; Stage 0
  confirms what those payloads look like.
- **`agentHint`**: the last `agent-start` agent for `storyId` in the local `sdlc-status.json`
  log, if any.
- **`endedAt`** is set by `SessionEnd`.

### 5.4 Snapshot merge: `docs/sessions-status.json`

The snapshot is the merged list of every session file plus `generatedAt` and
`schemaVersion`. It is written to `<mainRoot>/docs/sessions-status.json`, which is
**gitignored** (added in Stage 1a).

- **Concurrency.** The merge takes a lock by atomically creating the directory
  `<mainRoot>/.cache/agent-sessions/.merge.lock`.
  - If the lock is held, the hook skips the merge but first touches `.dirty`.
  - The lock holder records its start time, reads every `*.json` and writes the snapshot
    atomically (`orchestrator/atomic-write`). It then re-merges once more if `.dirty` or
    any session file is newer than its start time. Finally it releases the lock.
  - A lock older than 5 s is treated as stale and removed.
- **Pruning** is by file mtime during the merge: files older than 7 days are deleted.
  No log is ever compacted while being written.
- **Version skew.** The merge ignores session files whose `schemaVersion` it doesn't
  know, and writes a warning to `_errors.log`.
- The pure fold and merge logic lives in `tools/lib/session-fold.js` (unit-tested,
  shared by the hook and the dashboard generator).

### 5.5 Derived state (computed in the browser on every 5 s tick)

The browser derives each session's display state from facts plus the current time, in
this **precedence** order:

1. **ended**: `endedAt` is set, **or** presumed dead (no events for `sessions.deadHours`,
   default 6 h). Ended overrides everything, including the lifecycle hand. The session
   leaves the office 15 min after ending and stays dimmed in the table until midnight.
2. **hand up**: `hand.up`, or `lifecycle.flagged` is non-empty.
3. **sleeping** (loop or goal mode only): within the expected gap since the last event,
   1.5 × `loopIntervalSec`, or 65 min for a self-paced `/loop` or `/goal`. During
   sleeping, an `idle_prompt` does **not** count as "your turn".
4. **your turn**: `idleSince` is set (plain prompt sessions, or loops past their sleeping
   window).
5. **stalled**: no events for `sessions.stallMinutes` (default 10).
6. **working**: otherwise.

**Tasks shown:** the lifecycle counts when `lifecycle.total > 0` (Conductor-driven),
otherwise `todo`. The tooltip names the source.

### 5.6 Who sits at the desk (cast resolver)

A parallel session's assessment (copied to
[`docs/superpowers/design-ref/skills-cast-layer/HANDOFF.md`](../design-ref/skills-cast-layer/HANDOFF.md))
proposes dispatching **skills**, with characters as a display-only layer worked out
from them. The office is designed to adopt that rule when it exists. Until then it does
not depend on it.

`tools/lib/cast-resolver.js` is a pure function:
`resolveCast(session, config) → { lead: [name, …], why }`.

**Stage 1 order:**

1. **Named agent:** `agentHint` → that agent.
2. **Phase agent:** the **first** agent listed for the story's current phase in
   `agents.config.json` (Build lists three agents; the first is used by convention).
3. **Neutral figure:** labelled "Claude", for sessions with no pipeline context. This
   covers most plain `/loop` and `/goal` runs.

**Later, once `cast.json` and dispatch `skills[]` land** (see the handoff), skills come
first. The most matching skills in a character family wins; a tie gives a pair; support
skills never count. `skillsUsed` is recorded from Stage 1 so this needs no hook change.

`why` appears in the desk tooltip and table row, e.g. "named by pipeline: Forge" or
"phase agent: Build". This follows the handoff's "Why this character".

Also adopted from the handoff:

- **The Conductor narrates.** It is not at a desk. It narrates the events feed in the
  first person ("Pixel has a question on US-0298").
- **Visual tokens** come from handoff §5.7.
- **Repeat characters** are drawn as ghost copies (§7.2).

**Where this design differs from the handoff:**

- **Unit.** The office's unit is a **session** (a desk), which holds many dispatches over
  time. The handoff's unit is a **dispatch** (a card).
- **Stations.** These appear as a phase tag on each desk rather than as the layout.
- **Cast/raw toggle.** Deferred to after Stage 1.

## 6. Pages and failure behaviour

- **On GitHub Pages**, or wherever `sessions-status.json` returns 404, the Agent Office
  band and its panels stay hidden. There is no error state and no console spam. The page
  looks as it does today.
- **When the snapshot is older than 2 min** but present (hooks not firing), a small
  "session feed stale" note shows in the band header.
- **Click-to-copy** of the worktree path uses the Clipboard API, which needs a secure
  context: localhost or https. On `file://`, the path is shown selectable instead.

## 7. Presentation

### 7.1 Placement

Merged into the **Pipeline** page (no new tab). When at least one non-ended session
exists, an **Agent Office** band replaces the single-agent spotlight at the top. The
phase strip, events feed, quality and agent grid stay below.

```
┌──────────────────────── Agent Office ─────────────────────┬── Needs you (2) ──────┐
│  3D office (three.js, orbit camera)                        │ ✋ Pixel · US-0298     │
│   [desk US-0298 ✋]  [desk US-0301 ⟳14]  [desk EPIC-0053 …]│   permission: Bash    │
│   floating labels: work key · iter · 3/7 tasks             │   4m · worktree name  │
│                                                            │ ✋ Forge · US-0301     │
├──────────────────── Work in flight ────────────────────────┴───────────────────────┤
│ Work     Agent  Mode  Iter  Tasks  State     Last activity  Worktree              │
│ US-0298  Pixel  loop   14   3/7    hand up   4m             3d-agent-avatars-…    │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Office scene

- One desk per non-ended session, on a grid that grows in rows of 4. Each desk has a
  floating DOM label: work key, mode icon (loop / goal / prompt), iteration count and a
  task bar.
- The resolved character sits at the desk. A character in several sessions appears at
  each desk; second and later instances are slightly translucent.
- **Wall displays** (user request, 2026-12-11): the office's back wall carries static
  dashboard snapshots as virtual monitors and a whiteboard (Plan-Status, Quality, and a
  phase board across sessions). They stay ambient, with lower contrast until hovered.
  Clicking one zooms it into an in-office overlay with "Back to office"; the build adds
  "Open full page". In 3D these are textured planes, and the camera flies to the panel.
- Idle characters (not in any session) stand in a lounge corner. Sleeping loops doze at
  their desk.
- Clicking a desk or a "Needs you" row highlights both and copies `worktreeRel` (§6).

### 7.3 Raised hand

When a hand is up:

- The avatar plays **raise-hand** and the desk glows amber and pulses.
- A ✋ marker floats above, with a label for the kind: permission, question, plan
  approval or blocked task.
- The session sorts to the top of **Needs you**, with its reason and age.
- The page title gains a count prefix (`(2) Pipeline`).

An optional browser notification fires once per new hand-up. It is an opt-in toggle,
off by default.

### 7.4 Avatar interface

```js
// docs/office/avatars/*.js — each module exports:
createAvatar({ agentName, color, portraitUrl, three }) → {
  object3d,          // THREE.Object3D placed by the scene
  setState(state),   // 'idle' | 'working' | 'hand-up' | 'sleeping' | 'stalled' | 'walking'
  update(dt),        // per-frame animation tick
  dispose(),
}
```

The implementations are `procedural.js` (C), `billboard.js` (B) and `gltf.js` (A). A
per-agent `avatarKind` in `agents.config.json` (default `procedural`) selects one. Any
load failure falls back to `procedural`. The scene and data layer never branch on kind.

### 7.5 Rendering budget

- three.js is vendored at a pinned version under `docs/vendor/three/` (module build). It
  is dynamically imported **only** when the office band is shown, and never blocks the
  data panels.
- The data panels ("Needs you", "Work in flight") are plain DOM. They are patched from
  `sessions-status.json` on the existing 5 s tick and work without WebGL. Without WebGL,
  the office band shows static portrait cards.
- The render loop:
  - is capped at **30 fps**
  - clamps the device pixel ratio to **1.5**
  - **pauses** when the tab is hidden **or** the band is off-screen (IntersectionObserver)
  - drops to 5 fps when every session is sleeping or stalled
- Labels are DOM/CSS2D overlays, not 3D text.
- It respects `prefers-reduced-motion`: no idle bob, and the hand-up is a static pose
  plus glow.

### 7.6 Mission Control parity in the office (POC mapping, Fable-reviewed 2026-12-11)

User direction: every Mission Control feature (`tools/generate-dashboard.js`) that the office lacks is
mapped into the office. Interactive controls appear but are disabled and labelled "simulated". The
first draft had 18 new props. A Fable review cut it to about six, because the floor and walls are
already full and a 156×120 px wall screen cannot carry small text. Everything else goes through
surfaces that already exist: the monitors, the Work in flight board, the desk labels, the Conductor
and the HUD.

**Rules**

- **Keep `room-v1`.** Do not regenerate the room: a new render shifts every screen quad, desk slot and
  lounge spot. New props are composited sprites: generated and keyed for the larger props, inline
  SVG for anything under about 40 px. Day/night is a CSS blend layer, not a second render.
- **No baked text.** Images supply blank surfaces only. All text is DOM, placed with `screenMatrix`.
- **One home per signal.** "Needs you" has one hierarchy: the raised hand belongs to one agent, the
  HUD list is the single accessible queue (`aria-live`), and the beacon lights for _blocked_ only.
- **Accessible props.** Every prop is a focusable button with an accessible name and a hover/focus
  label. A "Show labels" toggle acts as the legend. No signal relies on colour or motion alone. The
  `prefers-reduced-motion` block covers every new animation.

**Mapping**

| Mission Control feature                                   | Office home                                                                                                                                    |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Stat tiles: active, blocked, reviews, queue               | Split-flap **scoreboard** above the left monitors: 4 tiles in DOM, plus a digital `CYCLE 007 · 00:42` readout (replaces the wall clock)        |
| Tests, coverage, quality doughnut and sparkline           | **Quality** monitor (adds the trend sparkline and the open-bug total)                                                                          |
| Phase timeline, per-phase elapsed and deliverables        | **Phase board** monitor; its overlay gains a timeline with per-phase elapsed and deliverables                                                  |
| Cycle history, telemetry, cycle detail                    | **Cycles** tab in the Phase board overlay (polaroid styling there; no corkboard)                                                               |
| Epic progress strip                                       | **Plan status** monitor: real epic rows                                                                                                        |
| Event and activity log (filters, Tail)                    | **Conductor**: the bubble shows the newest entry; clicking him opens the full log with All/Errors/Reviews/Tests/Bugs filters and a Tail toggle |
| Conductor dispatch line and count                         | Conductor bubble header and log overlay                                                                                                        |
| Pending approvals (Approve/Reject/reason)                 | The agent raises a **folder** in the hand-up pose; the HUD "Needs you" row expands to disabled Approve/Reject/reason                           |
| Open bugs                                                 | Static **bug critters** on the desk whose story has bugs (max 3, then "+n"); the total sits on the Quality monitor                             |
| GitHub: PRs, CI, latest deploy ref                        | PR and CI **chips on Work in flight rows**, plus a **GitHub** tab in that overlay                                                              |
| Deploy panel, deploy alerts                               | **Server rack** in the back corner: one LED column per environment, each with a state shape and label; visual pulse only, no sound             |
| AI spend                                                  | **Tip jar** by the coffee machine: fill level plus a `$x / budget` label; the only spend display                                               |
| Memory (claude-mem count)                                 | One glowing book on the **bookshelf** with a count badge (pass 2)                                                                              |
| Roster detail: model chip, branch, elapsed, portrait      | **Desk overlay** (and model chip on the desk label)                                                                                            |
| Task list, S/M/L density, review chips, collapsed stories | Click a desk → **laptop close-up** overlay with the task list, review chips and a visible S/M/L toggle                                         |
| Alerts: sound and desktop notifications                   | **Desk bell** on the Conductor's spot, mirrored by a HUD toggle; muted by default                                                              |
| Incident ticker (blocked)                                 | **Ceiling beacon** for blocked only (static glow under reduced motion) plus a HUD text banner: who, and for how long                           |
| LIVE / stale / last updated                               | HUD freshness chip (simulated clock in the POC)                                                                                                |
| About, build and branch metadata                          | HUD About dialog                                                                                                                               |
| Light / dark theme                                        | Day/night CSS lighting layer over the same room                                                                                                |
| Real data every 5 s                                       | Stays simulated; `scenario.js` gains GitHub, deploy, spend, bugs, cycles and freshness data                                                    |

Dropped from the first draft: wall clock, floor-tape phase zones (they would move desks and repeat
the Phase board), corkboard, LED ticker, podium in-tray, envelopes for Lens, paper-stack workload,
a separate GitHub TV, window tint, and a second (night) room render.

**Build order**

1. Extend `scenario.js` with the new simulated data, so every prop is driven by state from the start.
2. Accessibility groundwork: focusable props, the labels toggle, reduced-motion coverage.
3. Desk → laptop close-up overlay (the bulk of Mission Control's content; no new art).
4. Overlay tabs: Conductor log, Phase board timeline and Cycles, Work in flight GitHub, plus chips on
   the Work in flight rows.
5. New props on room-v1: scoreboard, server rack, beacon, tip jar, bell, folder-in-hand, bug critters.
6. Pass 2: bookshelf memory badge, day/night layer.

**Built (2026-12-11).** All six steps are in the spike. Simulated Mission Control data lives in
`docs/office/mission.js` (a pure function of the tick, like `replay()`); panel and wall HTML in
`docs/office/panels.js`. Every prop is a keyboard-focusable button with an accessible name and a
hover/focus label; the **Labels** toggle shows them all as the legend. Status always has a shape
as well as a colour (LEDs: ● ◐ ▲ ■; CI chips: ✓ ✕ ⟳). Approve/Reject in _Needs you_ are disabled
and marked simulated. The server rack is the one new generated sprite (`assets/rack.webp`); the
other props are small inline SVGs. Known gaps: the night tint is subtle, and the rack sits partly
behind the US-0301 plate at some ticks.

**Deploy added (2026-12-14).** The DevOps Engineer from `agents.config.json` was missing from the
cast. Deploy now has its own sprites, a reserved desk beside the server rack (`STATIONS` in
`office.js`, not a grid slot), and session `s8` (US-0312, a loop) in the scenario. It ships to staging at t+12,
and at t+17 raises a hand when dev degrades, asking whether to roll back. That matches the
"escalate ambiguous failures" rule in `docs/agents/DEPLOY_AGENT.md`. The Phase board gains a Deploy
phase, and the rack panel links to Deploy's desk. The Conductor's bubble moved to his right so it
no longer covers that desk.

**Quiet office (2026-12-14).** Agents no longer show plates or bubbles. The raised-hand pose and its
ring (amber, or red when stalled) are the only on-floor signal. Hovering or focusing an agent shows
its label, and the **Labels** toggle shows all of them. Clicking an agent with a raised hand
(or a waiting review gate) opens its laptop on a **Decision** tab whose controls fit the kind:

- permission: tool + input, with Allow once / Always allow / Deny
- question: answer options, plus free text
- plan approval and gates: Approve / Reject with a reason
- blocked: Mark unblocked / Reassign / Skip
- stalled: Nudge / Open / End

Clicking a working agent opens its Tasks tab. The controls are disabled and labelled simulated. The
Conductor's narration bubble stays.

## 8. Stages

0. **Stage 0: Hook spike (about 1 day).** Register a throwaway raw-payload logger
   user-wide and capture real payloads for:
   - `/loop` with an interval, self-paced `/loop`, and `/goal`, over several iterations
   - a permission prompt, `AskUserQuestion` and `ExitPlanMode`
   - user interrupt and `SessionEnd`

   Confirm:
   - how slash commands appear in `UserPromptSubmit`
   - whether loop iterations fire `UserPromptSubmit`
   - whether `idle_prompt` fires between loop iterations
   - `notification_type` values
   - `async` hook support
   - `Stop` behaviour on interrupt

   Adjust §5.3 / §5.5 to what is observed **before** Stage 1a. Output: a short findings
   note appended to this spec.

1. **Stage 1a: Data and panels.** Includes:
   - `session-hook.js` with `--install-user` / `--uninstall-user`
   - `session-fold.js` and `cast-resolver.js` (Stage 1 order)
   - the gitignore entry and `sessions` config keys
   - "Needs you" and "Work in flight" DOM panels on the Pipeline page
   - Pages / 404 behaviour

   This alone meets all three user goals in §1.

2. **Stage 1b: 3D office POC (Option C).** The three.js scene, desks, procedural avatars,
   the raised-hand presentation and the render budget. Iterate on look and signals here.
3. **Stage 2: Option B.** Gemini-generated transparent pose sheets (typing / idle /
   hand-up) per agent under `docs/agents/images/poses/`, plus `billboard.js`.
4. **Stage 3: Option A.** Sized once the user picks the third-party 3D-model skill. Gemini
   full-body turnarounds → 3D-model skill → rigged GLBs with the four clips under
   `docs/agents/models/`, plus `gltf.js`, lazy loading, and procedural placeholders until
   each model arrives.
5. **Stage 4: Package for downstream projects.**
   - Install/update copies `tools/session-hook.js`, the fold/cast modules, `docs/office/`,
     vendored three.js and avatar assets.
   - The installer offers `--install-user` for the hook.
   - The installer's ignore list gets `docs/sessions-status.json`.
   - A `migrate-config.js` step adds the `sessions` / `avatarKind` keys.
   - Doctor checks; installer tests.

Each stage ships on its own through the normal story/PR flow.

## 9. Testing

- **Unit (Jest), `session-fold.js`:**
  - every hand raise and lower path, including permission → approved → heartbeat lowers
    it
  - question answered; plan approved
  - lifecycle hand persists through activity
  - iteration counting and reset rules
  - derived-state precedence (§5.5) at fixed clock times
  - work-key fallback
  - prompt parsing for mode and interval
  - version-skew handling
- **Unit, `session-hook.js`:**
  - resilience: bad stdin, no git, no opt-in marker → exit 0 with no output
  - no prompt text written
  - mtime-throttled lifecycle read
- **Concurrency:** spawn N hook processes against one temp `mainRoot` at the same time and
  assert the final snapshot contains every session's latest facts (lock, `.dirty`
  re-merge, stale-lock recovery).
- **Integration:** a temp repo with two worktrees; fixture hook payloads into each; assert
  one merged snapshot.
- **Playwright:** the Pipeline page with fixture snapshots:
  - panels render, and the hand-up row sorts first
  - 404 hides the band silently
  - a stale snapshot shows the note
  - the WebGL-off fallback renders
- The ≥ 80 % coverage gate applies to new `tools/` code. `docs/office/` browser modules
  are covered by Playwright.

## 10. Left to the builder

- Story breakdown and IDs (EPIC-0053 reserved).
- Exact visual styling (follow the dashboard tokens and handoff §5.7), camera defaults
  and desk layout details.
- The three.js version.
- The Stage 0 logger's exact form.
- Gemini / 3D-model prompts for stages 2–3.
- Fix or remove the stale comment at `tools/generate-dashboard.js:60`. It claims
  `sdlc-status.json` only exists in the main checkout, and `findGitRoot` stops at a
  worktree's `.git` file anyway.
