# Session 67 (continued) — ENH-0007 Multi-Model/Harness Cost Capture Shipped + ENH-0008 Cost-per-Point Implemented

**Date:** 2026-12-04 to 2026-12-08 (continuation of Session 67, which opened 2026-06-30 with BUG-0269 and ENH-0005)
**Branch for ENH-0008:** `feature/ENH-0008-cost-per-point` (not yet merged at close)

## What Shipped

**ENH-0007 (EPIC-0050), merged to `develop`** as PRs #1197 (docs) and #1200-#1209. US-0274..US-0286 and US-0281 Done (DoneDate 2026-12-07).

- `tools/lib/pricing.js` plus `tools/lib/default-rates.json`: multi-model, dated rates, per-request long-context pricing, service tiers.
- 11-column ledger in `docs/AI_COST_LOG.md`: adds Model, Provider, Harness, Cost Source. Legacy rows still parse.
- Claude Code adapter, adapter registry with repo filter, `cost:record`, `cost:ingest`, and cost-by-model / cost-by-harness tables on the Costs tab.
- Adapters for Pi, Codex, OpenCode, Grok Build, Factory, generic OTLP file and Gemini CLI: all **unverified**, off by default, built against synthetic fixtures.
- Final-review fixes: unknown-model labelling, Stop hook skipped when `claude-code=otlp`, parse-safe ledger cells, replay-window dedupe fix.
- #1209 follow-ups: Claude transcript dedupe key changed from `uuid` to `message.id`/`requestId` (past ledger rows were **not** restated, user decision: correcting forward matters more than history); AC-1119 drift badge via sidecar `docs/.cost-reported.json` written by `cost:ingest`.

**ENH-0016** (rate-table currency check, 30-day staleness ask, guided refresh preserving dated history) logged as Backlog in `docs/ENHANCEMENTS.md` with the Opus review recommendations folded in (merged in #1197).

**ENH-0008 (EPIC-0051), implemented on `feature/ENH-0008-cost-per-point`** in 11 plan tasks (TASK-0095..TASK-0105, US-0288..US-0291, AC-1120..AC-1131):

- `tools/lib/tshirt.js` is the single t-shirt to points source; `costs.tshirtPoints` override; `generate-plan.js` is now importable; `costs.*` config keys pass through `loadConfig`/`migrate-config`.
- `plan:lint` warnings `story-done-missing-donedate` and `story-donedate-invalid` (215 warnings, 0 errors on the current plan).
- `tools/backfill-donedate.js`: dry-run by default (139 proposed, 77 unresolved). `--write` has **not** been run.
- Direct, non-estimated per-branch cost; `computeCostPerPoint`; ISO-week series (median and IQR, n>=3); per-epic Avg $/point with trend arrow; Costs tab chart plus thin-data state.

## Status at Close

| Story            | Status      | Note                                                                      |
| ---------------- | ----------- | ------------------------------------------------------------------------- |
| US-0288          | Done        | DoneDate 2026-12-08                                                       |
| US-0289          | In Progress | AC-1125 open until `backfill-donedate.js --write` is run on the real plan |
| US-0290, US-0291 | Done        | DoneDate 2026-12-08                                                       |
| US-0287          | Planned     | Needs real harness samples (TASK-0071..TASK-0078)                         |

On real data today: 238 Done stories, 0 plotted (215 lack a DoneDate), so the Costs tab shows the thin-data message until the backfill runs.

## Process Notes

- Subagent-driven: Sonnet implementers, Opus/Sonnet reviewers. PR stack merged by squash, each rebased onto `develop` first. The repo requires the branch to be up to date and a version-bump bot commit lands after each merge.
- Task IDs: `TASK-0071..0094` were already taken by ENH-0007 when EPIC-0051 was registered, so ENH-0008 uses `TASK-0095..0105`.
- `jest` finds no tests in a worktree under `.claude/` (BUG-0265 ignore patterns); run with a temp config that clears `testPathIgnorePatterns`/`modulePathIgnorePatterns`.

## Open Decisions / Next Steps

1. Review the `backfill-donedate.js` dry-run, then run `--write` (shared feature branches would stamp identical dates on many stories).
2. Verify the unverified adapters when real samples exist (US-0287).
3. Implement ENH-0016.
4. Deferred minors on ENH-0008: backfill swallows `gh` errors as `no-merged-pr`, CRLF and subdirectory edge cases, median line breaks at low-sample weeks, chart colours not re-themed on theme toggle, `computeCompletion` unknown size is now 0 points instead of 1.
