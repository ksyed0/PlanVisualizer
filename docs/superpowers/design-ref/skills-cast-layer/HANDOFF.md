# Handoff — Skills-based pipeline & "cast layer" visualization

**From session:** `claude/planvisualizer-skill-based-agents-47096a` (worktree `jovial-wilbur-faec6e`)
**Date:** 2026-12-11
**Status:** Assessment + POC only. No repo code changed, nothing committed.

Use this file to bring another session up to speed on the inputs, findings and design decisions. It also covers the simulated mockup, whose source is in `mockup/`.

---

## 1. Artifacts produced

| What                                               | Link                                              | Notes                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Impact assessment (Claude Doc)                     | https://claude.ai/artifact/GnuXiGb4iPP7GNExcsqbyf | Summary, coupling table, gains/risks, options A/B/C with ROM estimates, visualization and cast layer section, recommendation |
| Cast layer POC mockup (Design canvas, interactive) | https://claude.ai/artifact/MoxUAvm5HFcyoTHf8HchH4 | Simulated only, with no tie to the pipeline backend. Source is in `mockup/`                                                  |

Both are private to the owner until shared.

---

## 2. Session inputs (user prompts, in order)

1. **Assessment request:** The AI SDLC roadmap is moving away from named agents toward a skill-based approach, where the harness dispatches agents as needed and loads the skills each task requires. If PlanVisualizer adopts this model, how does it affect us functionally? Is there a benefit or advantage? What is the ROM effort estimate (impact analysis)?
2. "Yes, publish it": publish the assessment as a shareable page.
3. **Visualization question:** If I chose a fully skills-based implementation, how would that affect visualization? An anthropomorphized pipeline helps users understand what's happening and adds friendly whimsy. Is there a different way to provide that?
4. "Yes, add it": add the visualization and cast layer section to the doc.
5. **POC request:** Create a POC mockup (simulated only, no tie to the current pipeline backend) to show how this would look and work.
6. **This handoff:** Capture the session inputs and design so they can transfer to a parallel session that is iterating on another visualization POC.

---

## 3. Codebase findings (what's coupled to named agents today)

PlanVisualizer is **already a hybrid**. Each of the 9 named agents is a persona file that names the superpowers skills it loads (`docs/skills-integration.md`, US-0126). The Conductor already dispatches per task and picks the model and context (US-0180 / US-0184 / US-0185). So the move is not "agents → skills". It is that **the persona stops being the unit of dispatch**, and the Conductor becomes the harness.

| Layer           | Where                                                                                                                                                                                                                          | Coupling                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Agent registry  | `agents.config.json` (9 agents: Conductor, Compass, Keystone, Lens, Palette, Forge, Pixel, Sentinel, Circuit; role, icon, `oklch` colour, avatar, instructionFile; `orchestrator.dmAgent`/`reviewer`/`avatarGrid`; `phases[]`) | Central: every consumer reads it                                                                                                          |
| Agent behaviour | `docs/agents/*.md`, ~2,050 lines (`DM_AGENT.md` is 869)                                                                                                                                                                        | Each file mixes a persona with a skill list; Startup, Commit SHA Reporting, Model Selection and PV Integration sections are duplicated    |
| Skills          | `docs/skills-integration.md`                                                                                                                                                                                                   | Fixed agent → skill pairs                                                                                                                 |
| Dispatch        | `orchestrator/spawn.js` + 7 adapters (`claude-code`, `codex-cli`, `gemini-cli`, `aider`, `codemie`, `opencode`, `elitea`)                                                                                                      | Loose: every adapter sends `"Read <instructionFile> for your full instructions. <task>"`, so composing skill files works on all platforms |
| Autonomous loop | EPIC-0028: `tools/agent-spec-plan.js`, `agent-lifecycle.js`, `agent-task-review.js`, `agent-context.js` + `tools/lib/*-state.js`                                                                                               | Moderate: `forge-retry` and "dispatch Lens" are built into the review state machine                                                       |
| Telemetry       | `docs/sdlc-status.json` per-agent counters (`reviewsCompleted`, `testsPassed`, `coveragePercent`); `tools/update-sdlc-status.js` auto-creates unknown names                                                                    | Loose in code; the dashboard depends on it                                                                                                |
| Dashboard       | `tools/generate-dashboard.js` (~260 agent references): roster + avatars, Agent Workload widget (US-0147), spotlight "now working" card, model chip (US-0180), Event Log                                                        | **Tight: the feature users see**                                                                                                          |
| Lessons         | `docs/LESSONS.md` entries tagged `@agent: Forge`; `filterLessons()` in `tools/lib/agent-context-assembler.js`                                                                                                                  | Moderate                                                                                                                                  |
| Distribution    | `scripts/install.sh`, `update.sh`, `tools/migrate-config.js`                                                                                                                                                                   | Any schema change needs a v1→v2 migration                                                                                                 |
| CI              | The "Orchestrator Validation" job runs `spawn.js --list-agents`                                                                                                                                                                | That required check breaks if the schema changes                                                                                          |
| Cost log        | `docs/AI_COST_LOG.md` is per session/branch                                                                                                                                                                                    | Not affected                                                                                                                              |

Existing drift: `sdlc-status.json` contains a `Deploy` agent that is not in `agents.config.json`.

Avatars: `docs/agents/images/optimized/<name>-{64,160,320}.png`.

---

## 4. Decisions & estimates

| Option                      | Description                                                                                   | ROM (dev-days)                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| A: Status quo               | Keep personas; the cost of duplicated instructions keeps growing                              | 0                                                                      |
| **B: Hybrid (recommended)** | Skills are the dispatch unit; a role → skills map in config; personas remain dashboard labels | **20–32 (4–6 wks)**                                                    |
| C: Fully skill-based        | No personas; telemetry keyed by task or skill                                                 | 33–51 (7–10 wks)                                                       |
| C + cast layer              | C, but characters are worked out from skills for display                                      | **30–47** (dashboard work drops from 8–12 to 5–8; cast layer adds 3–5) |

**Recommendation:** B in stages, gated by a **2–3 day spike**:

1. Extract about 3 skills from Forge and Pixel.
2. Run one story both ways (persona dispatch vs. skill composition).
3. Compare `AI_COST_LOG` cost, Lens pass rate and retry count.

If the spike fails, still do the duplicate removal on its own (about 4–6 days).

---

## 5. Cast layer design (the core idea to carry forward)

**Principle:** keep what runs separate from what's shown. Execution dispatches **skills**. Characters are a **display-only lens** worked out from those skills. Today `agents.config.json` drives both; a separate `cast` mapping lets each side change on its own.

### 5.1 Data model

Telemetry records **dispatches**, not agents:

```json
{
  "id": "D-105",
  "task": "TASK-3",
  "title": "Wire panel to alerts API",
  "station": "Build",
  "skills": ["frontend-impl", "backend-impl", "tdd", "verification"],
  "model": "sonnet",
  "status": "running|blocked|changes|done",
  "startT": 6,
  "endT": null
}
```

Per-character counters (active, finished) are totals **worked out** from dispatches. Nothing is assigned to a character.

### 5.2 `cast.json` (proposed; display only)

```json
{
  "narrator": "Conductor",
  "characters": {
    "Compass": { "family": "Product", "skills": ["story-writing", "spec-refinement"] },
    "Keystone": { "family": "Architecture", "skills": ["system-design", "scaffold"] },
    "Palette": { "family": "Design", "skills": ["ui-mockup", "design-tokens"] },
    "Pixel": { "family": "Frontend", "skills": ["frontend-impl"] },
    "Forge": { "family": "Backend", "skills": ["backend-impl", "schema-design", "api-design"] },
    "Lens": { "family": "Review", "skills": ["review-spec", "review-quality"] },
    "Sentinel": { "family": "Functional test", "skills": ["functional-test"] },
    "Circuit": { "family": "Test automation", "skills": ["test-automation", "coverage"] }
  },
  "supportSkills": ["tdd", "verification", "systematic-debugging", "brainstorming", "writing-plans"]
}
```

### 5.3 Character selection rule

- Count each dispatch's skills per character family. Support skills never count.
- The character with the **highest count wears the costume**.
- A **tie pairs** them: Pixel + Forge for a full-stack task, drawn as overlapping avatars.
- Two concurrent dispatches with the same lead show as **"Forge ×2"** in the roster.
- Every card carries a **"Why this character"** line, e.g. "2 of 4 skills are backend (backend-impl, api-design)". This keeps the whimsy truthful: a character never suggests a persistent worker with memory.

### 5.4 The four visualization options considered

1. **Characters as costumes picked from skills.** Recommended.
2. **Characters with visible skill badges.** Recommended in combination with 1.
3. **Stations instead of staff.** A workshop metaphor: Blueprint desk, Forge anvil, review booth, test lab. The POC uses stations as its column layout.
4. **The Conductor as narrator.** The only persistent agent; it narrates the log in first person. Recommended.

Chosen combination for the POC: **1 + 2 + 4**, laid out by station (3).

### 5.5 POC screen anatomy (`mockup/Main.dc.html`)

- **Header:** title, a "POC · simulated, no backend" pill, a **Cast view / Raw dispatch view** toggle, and Play/Pause, Step, Speed 1×/2× and Reset controls.
- **Narrator banner:** Conductor avatar, its current first-person line, story progress (t+NN / 21), and a dispatch count.
- **Stations (5 columns, auto-fit grid):** Blueprint, Architect, Build, Review, Test. Finished cards stay visible for 2 ticks with a status-coloured border.
- **Work card:** avatar(s), character headline, dispatch id · task, title, skill badges (dot coloured by owning character; support skills grey), model chip, status (Running pulses; Blocked, Changes requested, Done), a progress bar in the character colour, and "Why this character".
- **Raw view:** the same cards with a generic chip icon, "Dispatch D-1xx" headlines, neutral colours and no "why" line. It shows the characters are only a display layer.
- **Cast roster:** 8 characters with "×N" when several are active, "· active" for one, and an "N finished" count. Idle characters are greyed.
- **Event log:** newest first. Conductor lines are highlighted; dispatch lines show the lead character in cast view and the dispatch id in raw view.
- **Cast map:** the skill → character table plus the support skills list.

### 5.6 Simulated scenario (US-0421 "Budget alerts", 21 ticks, 15 dispatches)

| t     | Event                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------ |
| 0     | D-101 Blueprint: spec refinement → Compass, haiku                                                            |
| 3     | D-102 Architect: system-design + scaffold + schema-design → Keystone (2 vs. 1 Forge), opus                   |
| 6     | Parallel build: D-103 Forge (TASK-1), D-104 Pixel (TASK-2), D-105 **Pixel + Forge** tie (TASK-3, full-stack) |
| 8–9   | D-104 **blocked → UPGRADE_MODEL**; re-sent as D-106 on opus with systematic-debugging                        |
| 11–12 | D-107 and D-108 spec reviews → Lens                                                                          |
| 13    | D-107 **REQUEST_CHANGES** → D-109 Forge retry 1/2; D-110 review of TASK-2                                    |
| 14–16 | Quality reviews D-111 and D-112 (**Lens ×2**); D-113 re-review of TASK-1                                     |
| 18    | D-114 Sentinel (functional) and D-115 Circuit (E2E + coverage) in parallel                                   |
| 21    | Done: "5 of 5 ACs pass and coverage is 91%" (simulated)                                                      |

Implementation: the script is a fixed event list (`{t, say, ops:[start|finish]}`). `replay(tick)` rebuilds all state from scratch each render, so Step and Reset are trivial. This is the same pattern proposed for `sdlc-status.json`.

### 5.7 Visual tokens (dark theme, matching the existing agentic dashboard)

- Background `oklch(13% 0.016 230)`; panels `oklch(17% 0.022 245)`; cards `oklch(21% 0.025 245)`; borders `oklch(28–36% 0.03 255)`.
- Character colours were lifted to about 74–84% lightness for the dark background: Conductor `oklch(70% 0.19 25)`, Compass `74% 0.14 264`, Keystone `74% 0.15 315`, Palette `78% 0.12 175`, Pixel `76% 0.13 225`, Forge `76% 0.15 50`, Lens `84% 0.14 95`, Sentinel `76% 0.15 145`, Circuit `76% 0.15 350`.
- Status colours: Running `oklch(82% 0.1 250)` (pulsing), Blocked `72% 0.19 25`, Changes requested `82% 0.15 80`, Done `78% 0.15 150`.
- Fonts: Inter (UI) and JetBrains Mono (ids, skills, ticks).
- Avatars: the 160px PNGs from `docs/agents/images/optimized/`, uploaded as canvas blobs. The blob URLs in `Main.dc.html` only resolve inside that canvas; re-upload them in any new artifact.

---

## 6. Files in this bundle

- `HANDOFF.md`: this file.
- `mockup/Main.dc.html`: full POC source (Design canvas `.dc.html` format: `<x-dc>` markup + a `DCLogic` class). Matches the published version.
- `mockup/canvas.json`: the canvas index (one artboard, `expand: fill`, `is_interactive: true`).

This folder is **untracked** in the worktree. Commit it or copy it out if it needs to outlive the worktree.

---

## 7. Open questions / ideas for the next iteration

- Should the **roster also switch to raw** in raw view? It currently stays in cast form.
- Add a **"loadout" hover or detail panel** per card showing full skill descriptions and the model-selection rationale (US-0180).
- Try the **stations-as-places** variant (option 3) as its own artboard for comparison.
- Show **pairing** as two worker cards linked together, rather than one card with two avatars, when the Conductor really dispatches two workers.
- **Persona drift check:** what if a dispatch has no family skills (support only)? The POC never hits this case. Proposed default: show the Conductor or a neutral "Generalist" character.
- Telemetry: emit `skills[]` from `update-sdlc-status.js agent-start --skills …` so the live dashboard can use the same `leadsFor()` rule.

---

## 8. Suggested prompt for the receiving session

> Read `handoff/skills-cast-layer/HANDOFF.md` from the `jovial-wilbur-faec6e` worktree (or the copy I've attached). It captures a skills-based pipeline assessment and a "cast layer" visualization POC. In it, characters are worked out from the skills each dispatch loads (most skills wins, ties pair), the Conductor narrates, and a cast/raw toggle shows the characters are display only. Reuse the data model (§5.1), `cast.json` (§5.2), selection rule (§5.3) and visual tokens (§5.7) where they fit the POC you're iterating, and note where your design diverges.
