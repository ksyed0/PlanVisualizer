# ENH-0008 Cost Trend Chart and $/Story-Point Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a weekly `$/story-point` trend (by completion week) and a per-epic `Avg $/point` column on the Costs tab, built only from real, directly-attributed cost.

**Architecture:** D1 centralises the t-shirt → points mapping; D2 makes `DoneDate:` reliable on Done stories (lint, close-step, `gh`-based backfill); D3 computes per-story `$/point` from direct per-branch cost, buckets by ISO week of `doneDate`, and renders a median + IQR chart with explicit thin-data and exclusion reporting.

**Tech Stack:** Node (CommonJS), Jest, existing Chart.js rendering in `render-tabs.js`, Prettier. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md` (approved 2026-12-07; read alongside this plan).

## Global Constraints

- No new runtime dependencies; coverage ≥80% on new code; before each commit run `npm run lint`, `npm run format:check`, `npm run plan:lint`, `npm run check:ids`, and the full jest suite. In `.claude/worktrees` run jest with the BUG-0265 override config and `--rootDir "$(pwd)"` (see `docs/BUGS.md` BUG-0265).
- Points defaults `{XS:0.5, S:1, M:3, L:5, XL:8}`; unknown or missing size → 0; override key `costs.tshirtPoints`.
- Cost is read from the live ledger each build, never from snapshots; `-est` rows, no-branch stories and shared-branch stories (BUG-0217 claim counting over all stories) are excluded from `$/point`.
- Exclusion reason codes (exact strings): `no-donedate`, `no-points`, `no-branch`, `shared-branch`, `no-real-cost`.
- Chart: weekly median with p25–p75 band (linear-interpolation quantiles, "type 7"); weeks with `n < 3` plot as faint points without a band; fewer than 2 weeks with `n ≥ 3` → no trend line, message only. Epic column: `sum(directCost)/sum(points)`, "–" below 3 qualifying stories, arrow flat within ±10%.
- Ordering dependency: **D1 and D2 are independent of ENH-0007; D3 Tasks 5–9 must start after ENH-0007 Task 2 (`parse-cost-log.js` dedupe by session+model) has merged**, because Task 5 edits the same file and reuses its row shape.
- Branch `feature/US-XXXX-short-name` → PR to `develop`; commit format `[TYPE] US-XXXX | TASK-XXXX: description`; end commit messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- IDs: EPIC-0051; US-0288 (D1), US-0289 (D2), US-0290 (D3 metric), US-0291 (D3 chart + epic column). Plan-task TASK IDs and AC/TC IDs are allocated in Task 0.

## Review Focus

1. A `DoneDate` that is malformed, or a date string parsed in a negative-UTC-offset timezone: week must come from the literal `YYYY-MM-DD`, not local `Date` getters (`2026-12-28` and `2027-01-01` both → `2026-W53`; Task 7).
2. A branch claimed by two stories where one is `Retired` or `Superseded`: sharing is counted exactly as `attributeAICosts` counts claims, so the story is still `shared-branch` (Task 6).
3. Zero qualifying stories, exactly one qualifying week, and an epic whose points sum to 0: no NaN, no crash, thin-data message shown (Tasks 6–9).
4. A story with cost only from `-est` rows and a story with real cost on the same branch as an `-est` row: only the real rows count (Task 5).
5. A `costs.tshirtPoints` override of an unknown size key or a non-numeric value: ignored for that key, defaults intact (Task 2).

---

## D1 — Shared points mapping (US-0288)

### Task 0: Register the epic, stories and tasks

**Files:** Modify `docs/RELEASE_PLAN.md`, `docs/ID_REGISTRY.md`, `docs/ENHANCEMENTS.md` (ENH-0008 → In Progress, link epic).

- [ ] **Step 1:** Add `EPIC-0051: Cost per story-point trend` with stories US-0288…US-0291 above and ACs copied from the spec's AC1–AC12 (IDs from the registry; ENH-0007 Task 0 must already have allocated EPIC-0050, US-0274…0287, TASK-0071…0078).
- [ ] **Step 2:** Allocate one TASK ID per plan task (Tasks 1–10) and record the table in the epic description; update `docs/ID_REGISTRY.md` immediately.
- [ ] **Step 3:** `npm run check:ids && npm run plan:lint` — Expected: clean. Commit `[docs] EPIC-0051 | …: register ENH-0008 epic`.

### Task 1: `tshirt.js` and removal of inline copies

**Files:** Create `tools/lib/tshirt.js`, `tests/unit/tshirt.test.js`; modify `tools/lib/snapshot.js:158,230`, `tools/lib/historical-sim.js:21`, `tools/generate-plan.js:171` and their tests.

**Interfaces — Produces:** `tshirtPoints(estimate: string|null|undefined, config?: { costs?: { tshirtPoints?: Record<string, number> } }) -> number`. Case-insensitive on size; defaults overridden per key by valid (finite, ≥0) numbers from `config.costs.tshirtPoints`; unknown size → 0. Also exports `DEFAULT_TSHIRT_POINTS`.

- [ ] **Step 1: Failing tests** (`tests/unit/tshirt.test.js`): `tshirtPoints('xs') === 0.5`, `'M' → 3`, `'XL' → 8`; `tshirtPoints(null) === 0`; `tshirtPoints('XXL') === 0`; override `{costs:{tshirtPoints:{M:4}}}` → `'M' → 4`, `'S' → 1`; override with `{S:'x'}` and `{L:-1}` ignored (defaults kept).
- [ ] **Step 2:** Run it — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `tools/lib/tshirt.js` per the signature.
- [ ] **Step 4:** Replace the four inline copies. Thread an optional trailing `config` param through `velocityByWeek(snapshots, config)`, `snapshotCumulativeVelocity(snap, config)`, the `snapshot.js:158` helper, and `calculateAvgTokensPerEstimate(data, config)`; in `generate-plan.js` `computeCompletion` use `tshirtPoints(s.estimate, config)` (callers pass `config` where it is in scope). **Behaviour note for the PR:** unknown size in `computeCompletion` changes from 1 to 0 points; existing tests and the current plan (every Done story has a valid size) must produce identical output. Add a test pinning that `computeCompletion` output on the fixture plan is unchanged.
- [ ] **Step 5:** `grep -rn "XS: 0.5" tools/` returns only `tshirt.js`. Run the full suite — Expected: PASS. Commit `[refactor] US-0288 | TASK-XXXX: single t-shirt points mapping`.

### Task 2: Config passthrough

**Files:** Modify `tools/generate-plan.js:100-106` (`loadConfig` costs block), `tools/migrate-config.js`, `plan-visualizer.config.example.json`, tests for each.

- [ ] **Step 1: Failing tests:** `loadConfig` with `costs.tshirtPoints: {M: 4}` returns it unchanged under `config.costs.tshirtPoints`, and `computeCompletion` (via config path) uses 4 for an M story; with no `costs.tshirtPoints`, key is `{}`; `migrate-config` adds `costs.tshirtPoints: {}` to an old config without altering existing keys and is idempotent.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement the passthrough, the migrate step and the example entry. **Step 4:** Run full suite — PASS. Commit `[feat] US-0288 | TASK-XXXX: costs.tshirtPoints config override`. Open PR (D1 complete).

## D2 — `DoneDate:` on Done stories (US-0289)

### Task 3: Lint rules and close-step docs

**Files:** Modify `tools/lib/repository/validators/cross-entity.js`, `tools/lib/repository/validation.js` (`RULES`), `tests/unit/` cross-entity tests, `CLAUDE.md` Session Close Checklist, `AGENTS.md` story-closing step.

**Interfaces — Produces:** warning codes `story-done-missing-donedate` (Done story, empty `doneDate`) and `story-donedate-invalid` (not a real `YYYY-MM-DD` calendar date), each `{ code, storyId }`, both registered as `TIER.WARNING`.

- [ ] **Step 1: Failing tests:** Done story without `doneDate` → one `story-done-missing-donedate`; `DoneDate: 2026-13-45` → `story-donedate-invalid` only; valid date → none; non-Done stories → none; both codes classify as `warning`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Run `npm run plan:lint` on the real repo and record the warning count (expected ≈215 warnings, no errors) in the commit message. Add the "stamp `DoneDate:` when a story moves to Done" step to the checklist and AGENTS.md. Commit `[feat] US-0289 | TASK-XXXX: lint Done stories without a valid DoneDate`.

### Task 4: `backfill-donedate.js`

**Files:** Create `tools/backfill-donedate.js`, `tests/unit/backfill-donedate.test.js`; add `"backfill:donedate": "node tools/backfill-donedate.js"` to `package.json`.

**Interfaces — Produces:** `planBackfill({ stories, ghLookup }) -> { updates: {storyId, doneDate}[], unresolved: {storyId, reason}[] }` (pure; `ghLookup(branch) -> string|null` returns an ISO `mergedAt` date); `applyUpdates(markdown, updates) -> string` inserts `DoneDate: <date>` into the story block using the existing story-serializer field order and never changes an existing `DoneDate`; CLI is dry-run by default, `--write` applies.

- [ ] **Step 1: Failing tests** with a stubbed `ghLookup`: Done story + branch + merged PR → update with the `YYYY-MM-DD` of `mergedAt`; story already having `DoneDate` → untouched; no branch / no PR → `unresolved` with reason; shared branch resolves per story; `applyUpdates` is idempotent and leaves other text byte-identical.
- [ ] **Step 2–4:** FAIL → implement (`gh pr list --head <branch> --state merged --json mergedAt --limit 1` via `execFileSync`, errors → unresolved) → PASS. Commit `[feat] US-0289 | TASK-XXXX: backfill-donedate script (dry-run by default)`.
- [ ] **Step 5 (manual, user-approved):** run dry-run, show the user the proposed dates and the unresolved list; only after their approval run `--write`, then `npm run plan:lint` and commit the `docs/RELEASE_PLAN.md` change as `[docs] US-0289 | TASK-XXXX: backfill DoneDate`. Open PR (D2 complete).

## D3 — Metric and chart (US-0290, US-0291)

### Task 5: Direct, non-estimated branch cost

**Files:** Modify `tools/lib/parse-cost-log.js`, `tests/unit/parse-cost-log.test.js`.

**Interfaces — Produces:** `aggregateDirectCostByBranch(rows) -> Record<branch, { costUsd: number, sessions: number }>`: dedupes with the module's current `deduplicateSessions`, drops sessionIds ending `-est`, drops `est/*` branches, sums per branch; `sessions` counts distinct sessionIds. Does not change `aggregateCostByBranch`.

- [ ] **Step 1: Failing tests:** a branch with one `-est` row and no real row is absent; a branch with an `-est` row and a real row counts only the real row; duplicate cumulative rows for one session count once (last/greatest wins per current dedupe); `est/foo` branch absent.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0290 | TASK-XXXX: direct non-estimated branch cost aggregate`.

### Task 6: `computeCostPerPoint`

**Files:** Modify `tools/lib/compute-costs.js`, `tests/unit/compute-costs.test.js`.

**Interfaces — Consumes:** `tshirtPoints` (Task 1), `aggregateDirectCostByBranch` output (Task 5). **Produces:** `computeCostPerPoint(stories, directCostByBranch, config) -> { perStory: { storyId, epicId, doneDate, points, costUsd, costPerPoint }[], excluded: { storyId, reason }[] }`. Considers only `status === 'Done'` stories. Reason precedence: `no-donedate` → `no-points` → `no-branch` → `shared-branch` → `no-real-cost`. Shared = another story (any status) claims the same `branch` string (same claim counting as `attributeAICosts`). A `doneDate` that is not a valid `YYYY-MM-DD` counts as `no-donedate`.

- [ ] **Step 1: Failing tests:** fixture of stories covering each reason exactly once plus one qualifying story ($12 direct cost, `M` = 3 points → `costPerPoint 4`); a branch claimed by a Done and a Retired story → both `shared-branch`; unknown size → `no-points`; cost present only for another branch → `no-real-cost`; empty input → `{ perStory: [], excluded: [] }`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0290 | TASK-XXXX: compute per-story cost per point`.

### Task 7: Weekly series

**Files:** Create `tools/lib/iso-week.js`, `tests/unit/iso-week.test.js`; modify `tools/lib/compute-costs.js`, its tests.

**Interfaces — Produces:** `isoWeekFromDateString(s: string) -> string|null` (`'YYYY-Www'`, computed with UTC arithmetic on the literal date, null if invalid); `quantile(sortedValues: number[], q: number) -> number` (linear interpolation, type 7); `costPerPointByWeek(perStory) -> { weeks: { week, n, median, p25, p75, lowSample }[], plottedWeeks: number }` sorted chronologically; `lowSample = n < 3`; `plottedWeeks` counts weeks with `n ≥ 3`.

- [ ] **Step 1: Failing tests:** `isoWeekFromDateString('2026-12-28') === '2026-W53'`, `'2027-01-01' === '2026-W53'`, `'2027-01-04' === '2027-W01'`, `'2026-02-30' === null`, and the same results with `TZ=America/Los_Angeles` set in the test process; `quantile([1,2,3,4], 0.5) === 2.5`, `0.25 → 1.75`, `0.75 → 3.25`, single value → itself; series for one week with values `[1,2,3,4]` → `{n:4, median:2.5, p25:1.75, p75:3.25, lowSample:false}`; a 2-story week → `lowSample:true`; empty input → `{ weeks: [], plottedWeeks: 0 }`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0291 | TASK-XXXX: weekly cost-per-point series`.

### Task 8: Epic column

**Files:** Modify `tools/lib/compute-costs.js`, its tests.

**Interfaces — Produces:** `costPerPointByEpic(perStory, epics) -> { epicId, qualifying: number, avgCostPerPoint: number|null, latestDoneDate: string|null, trend: 'up'|'down'|'flat'|null }[]`. `avgCostPerPoint = sum(costUsd)/sum(points)` over the epic's qualifying stories, `null` when `qualifying < 3` or points sum is 0. Epics with a value are ordered by `latestDoneDate`; `trend` compares with the previous epic that has a value (`flat` when within ±10% of it, else `up`/`down`); `null` for the first or for epics without a value.

- [ ] **Step 1: Failing tests:** three epics with 3+ stories each: values 2.0, 2.1 (flat), 3.0 (up) in completion order; an epic with 2 qualifying stories → `avgCostPerPoint null`, `trend null`; epic with points sum 0 → `null`, no NaN.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0291 | TASK-XXXX: per-epic average cost per point`.

### Task 9: Wire into `generate-plan.js`

**Files:** Modify `tools/generate-plan.js` (near the `cacheHit` block, ~line 406), `tests/unit/generate-dashboard.test.js`.

**Interfaces — Produces:** `data.costPerPoint = { perStory, excluded, weeks, plottedWeeks, epics, totals: { done, plotted, excludedByReason } }`.

- [ ] **Step 1: Failing test:** generating from fixtures yields `data.costPerPoint.totals` with `done`, `plotted` and per-reason counts that sum to `done`; a fixture with no `DoneDate` values yields `plotted: 0` and empty `weeks`.
- [ ] **Step 2–4:** FAIL → implement using `aggregateDirectCostByBranch(costRows)`, `computeCostPerPoint`, `costPerPointByWeek`, `costPerPointByEpic` → PASS. Commit `[feat] US-0291 | TASK-XXXX: wire cost-per-point into dashboard data`.

### Task 10: Render chart, epic column and thin-data state

**Files:** Modify `tools/lib/render-tabs.js` (`renderCostsTab`, reuse the Weekly Velocity Chart.js pattern), render tests.

**Interfaces — Consumes:** `data.costPerPoint` (Task 9). **Produces:** `renderCostPerPointSection(costPerPoint) -> string` placed in the Costs tab; existing tiles unchanged.

- [ ] **Step 1: Failing tests** (string/DOM assertions like the existing render tests): `plottedWeeks ≥ 2` → canvas for the chart and serialized median, p25, p75 series (band excluded for `lowSample` weeks); `plottedWeeks < 2` → the exact thin-data message "N of M Done stories have real attributed cost and a completion date; the trend appears as more accumulate." with the real numbers and no canvas; caption always lists plotted count and excluded counts by reason; epic table shows "–" for null values and arrows for trends; zero-data input renders without throwing.
- [ ] **Step 2–4:** FAIL → implement → PASS; run `node tools/generate-plan.js` on the real repo and confirm the Costs tab shows the thin-data state with plausible counts. Commit `[feat] US-0291 | TASK-XXXX: render cost-per-point chart and epic column`. Open PR (D3 complete).

---

## Self-review notes

- **Spec coverage:** D1 mapping, replacement of all four copies, config passthrough and migrate (Tasks 1–2); `DoneDate` lint, close-step, backfill (Tasks 3–4); direct non-estimated cost, qualifying rules and reasons (Tasks 5–6); ISO week, IQR, `n<3` handling (Task 7); epic column (Task 8); published-dashboard independence from `.history` (Task 9 uses only the plan, the ledger and config); thin-data state and caption (Task 10).
- **Known design change recorded:** spec D2 reuses the existing `DoneDate:` field instead of a new `Completed:` field (stories already parse and serialize it; 10 of 225 Done stories have it today).
- **Left to the builder:** chart colours and tooltip wording, rounding of displayed `$/point`, exact lint message text.
