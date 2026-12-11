# CLAUDE.md — Claude Code Session Instructions

> **Platform file for Claude Code.** The authoritative operating standards are in `AGENTS.md`. This file adds Claude-specific directives and serves as the session entry point.

---

## Mandatory Session Startup

1. Read `AGENTS.md` in full before writing any code or using any tools.
2. Read `MEMORY.md` and all linked topic files.
3. Read `PROMPT_LOG.md` to understand the prompt history and where the last session ended.
4. Check `docs/ID_REGISTRY.md` before creating any new artefact (epic, story, task, AC, TC, bug).
5. Run `npm run rates:check`. If it prints an `ACTION:` line, ask the user once whether to refresh model rates (see `docs/RATE_REFRESH.md`).

---

## Project at a Glance

- **Repo:** `ksyed0/PlanVisualizer`
- **Purpose:** Parse project markdown files and generate a static HTML dashboard.
- **Entry point:** `node tools/generate-plan.js`
- **Dashboard:** `https://ksyed0.github.io/PlanVisualizer/plan-status.html`
- **Project Constitution:** `PROJECT.md` (create if missing; see AGENTS.md §3)
- **Agentic Orchestration Engine (opt-in):** see AGENTS.md §Orchestration Engine and `docs/architecture/AGENTIC_PIPELINE.md`. CLI: 21 `agent:*` npm scripts covering spec/plan gate, lifecycle, context, and review gate.

---

## Key Protocols (from AGENTS.md)

| Protocol                | Rule                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| §1 Sequential Execution | **Disabled** — parallel agents permitted                                                           |
| §4 Prompt Logging       | Log every user prompt to `PROMPT_LOG.md` with timestamp                                            |
| §8 Unit Testing         | ≥80% coverage; all tests pass before any commit                                                    |
| §11 Git Workflow        | `feature/*` → `develop` (PR) → `main` (PR). Never push directly to `main` or `develop`             |
| §14 Session Close       | Update `progress.md`, `MEMORY.md`, `PROMPT_LOG.md`, `LESSONS.md`, `MIGRATION_LOG.md` before ending |

---

## Git Branching Quick Reference

```
feature/US-XXXX-short-name    → squash-merge into develop via PR
bugfix/BUG-XXXX-short-name    → squash-merge into develop via PR
release/X.Y.Z                 → merge into main via PR
hotfix/BUG-XXXX-short-name    → branch from main, merge into main + develop
```

Both `main` and `develop` are **protected** — all 8 CI checks must pass: Lint, Prettier Format Check, Test & Coverage Gate, Build, Orchestrator Validation, Dependency Audit, Secret Scanning, and CodeQL (Analyze JavaScript). **Exception:** CodeQL is skipped on docs-only PRs (changes limited to `*.md` / `docs/**`).

---

## Commit Message Format

```
[TYPE] US-XXXX | TASK-XXXX: Short imperative description (max 72 chars)
```

Types: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `style`, `perf`

---

## Session Close Checklist

- [ ] All changes committed to feature branch, PR opened to `develop`
- [ ] `progress.md` updated with what was done, test results, blockers
- [ ] `MEMORY.md` updated with new learnings
- [ ] `PROMPT_LOG.md` updated with all prompts from this session
- [ ] `MIGRATION_LOG.md` updated if cross-platform changes were made
- [ ] `docs/LESSONS.md` updated if bugs were fixed or lessons learned
- [ ] `docs/AI_COST_LOG.md` committed if the Stop hook accumulated rows during this session (fixes BUG-0251 — the hook writes locally every turn but never commits, so the committed tree drifts unless we sync at session close)
- [ ] If non-Claude harness adapters are enabled (`costs.adapters`), run `npm run cost:ingest` before committing `docs/AI_COST_LOG.md` (idempotent; see `docs/COST_CAPTURE.md`)
- [ ] **Before any `git stash` or branch-switch:** commit `docs/AI_COST_LOG.md` first (`git add docs/AI_COST_LOG.md && git commit -m "chore: sync AI_COST_LOG before branch-switch"`). Rows trapped in stashes are orphaned and never reach develop — see BUG-0252 / L-0051.
- [ ] Coverage verified above 80%
- [ ] All stories shipped this session show `Status: Done` with all ACs checked in `docs/RELEASE_PLAN.md` (fixes BUG-0182)
- [ ] Every story moved to `Done` this session has a `DoneDate: YYYY-MM-DD` line in `docs/RELEASE_PLAN.md` (`npm run plan:lint` warns on `story-done-missing-donedate`; ENH-0008 uses it for the cost-per-point trend)
