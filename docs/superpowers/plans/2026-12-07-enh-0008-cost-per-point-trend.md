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
5. A session whose ledger rows span the ENH-0007 migration (a legacy `unknown (legacy)` row plus 11-column rows for the same sessionId): `aggregateDirectCostByBranch` must not double count; Task 5 reuses the deduper from ENH-0007 Task 2, which drops the legacy row when new rows exist, and tests it.
6. A `costs.tshirtPoints` override of an unknown size key or a non-numeric value: ignored for that key, defaults intact (Task 2).

---

## D1 — Shared points mapping (US-0288)

### Task 0: Register the epic, stories and tasks

**Files:** Modify `docs/RELEASE_PLAN.md`, `docs/ID_REGISTRY.md`, `docs/ENHANCEMENTS.md` (ENH-0008 → In Progress, link epic).

- [ ] **Step 1:** Add `EPIC-0051: Cost per story-point trend` with stories US-0288…US-0291 above and ACs copied from the spec's AC1–AC12 (IDs from the registry; ENH-0007 Task 0 must already have allocated EPIC-0050, US-0274…0287, TASK-0071…0078).
- [ ] **Step 2:** Allocate one TASK ID per plan task (Tasks 1–10) and record the table in the epic description; update `docs/ID_REGISTRY.md` immediately.
- [ ] **Step 3:** `npm run check:ids && npm run plan:lint` — Expected: clean. Commit `[docs] EPIC-0051 | …: register ENH-0008 epic`.

### Task 1: `tshirt.js`, importable `generate-plan.js`, removal of inline copies

**Files:** Create `tools/lib/tshirt.js`, `tests/unit/tshirt.test.js`, `tests/unit/generate-plan-config.test.js`; modify `tools/lib/snapshot.js` (`velocityByWeek`, `snapshotCumulativeVelocity`, the inline points table inside `extractTrends` ~line 158), `tools/lib/historical-sim.js:21`, `tools/generate-plan.js` (`computeCompletion` ~line 170, `main()` call at line 577) and their tests.

**Interfaces — Produces:**

- `tshirtPoints(estimate: string|null|undefined, config?: { costs?: { tshirtPoints?: Record<string, number> } }) -> number`. Case-insensitive on size; defaults overridden per key by valid (finite, ≥0) numbers from `config.costs.tshirtPoints`; unknown size → 0. Also exports `DEFAULT_TSHIRT_POINTS`.
- `generate-plan.js` becomes importable: `main()` is called only under `if (require.main === module)`; it exports `loadConfig(root = ROOT)` and `computeCompletion(stories, trends, config)`.

- [ ] **Step 1: Failing tests** (`tests/unit/tshirt.test.js`): `tshirtPoints('xs') === 0.5`, `'M' → 3`, `'XL' → 8`; `tshirtPoints(null) === 0`; `tshirtPoints('XXL') === 0`; override `{costs:{tshirtPoints:{M:4}}}` → `'M' → 4`, `'S' → 1`; overrides `{S:'x'}` and `{L:-1}` ignored (defaults kept).
- [ ] **Step 2:** Run it — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `tools/lib/tshirt.js` per the signature.
- [ ] **Step 4:** Make `generate-plan.js` importable (guard + exports above; today it exports nothing and runs `main()` on require, so no test can import it). Add `config` as a new third parameter of `computeCompletion` and pass the in-scope `config` at its call site (`main` defines `config` at ~line 207; call at ~line 476). Replace the four inline copies: `computeCompletion`'s `TSHIRT`/`pts`, the inline table in `extractTrends(snapshots, config)` (new optional second parameter, passed from `generate-plan.js`), `snapshotCumulativeVelocity(snap, config)` and `velocityByWeek(snapshots, config)` (optional trailing params), and `calculateAvgTokensPerEstimate(data, config)` in `historical-sim.js` (optional; it is also called from `backfillHistory` at `historical-sim.js:84` where no config exists, so it must default to the built-in points).
- [ ] **Step 5: Tests for the guard and behaviour** in `tests/unit/generate-plan-config.test.js`: `require('../../tools/generate-plan')` does not run `main()`; `computeCompletion` output on a fixture plan with valid sizes is identical to a stored expected value computed with the pre-change code. **Behaviour note for the PR:** unknown size in `computeCompletion` changes from 1 to 0 points; measured on the real plan, 0 Done or remaining stories have an invalid size, so output is unchanged today.
- [ ] **Step 6:** `grep -rn "XS: 0.5" tools/` returns only `tshirt.js`. Run the full suite — Expected: PASS. Commit `[refactor] US-0288 | TASK-XXXX: single t-shirt points mapping`.

### Task 2: Config passthrough

**Files:** Modify `tools/generate-plan.js` (`DEFAULTS.costs`, `loadConfig` costs block at lines ~96-102), `tools/migrate-config.js`, `plan-visualizer.config.example.json`; extend `tests/unit/generate-plan-config.test.js` and the migrate-config tests.

**Why this also matters to ENH-0007:** `loadConfig` rebuilds `costs` from just `hourlyRate` and `tshirtHours`, which would silently drop every other `costs.*` key ENH-0007 introduces (`modelRates`, `defaultModel`, `adapters`, `autoIngest`, `tokenizerFactors`, `serviceTierMultipliers`, `driftTolerance`). Fix the shape once, here or in ENH-0007's first config-touching task, whichever lands first; the later task keeps the fix.

- [ ] **Step 1: Failing tests:** `loadConfig(root)` with `costs: { tshirtPoints: {M:4}, modelRates: {x:{}}, adapters: {pi:'native'} }` returns all three keys intact and `tshirtHours` still merged with defaults; with no `costs.tshirtPoints` the key is `{}`; unknown `costs` keys pass through; `loadConfig` of a root without a config file returns `DEFAULTS` including `tshirtPoints: {}`; `computeCompletion(..., config)` with `tshirtPoints:{M:4}` counts an M story as 4; `migrate-config` adds `costs.tshirtPoints: {}` to an old config without altering existing keys and is idempotent.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Build `costs` as `{ ...DEFAULTS.costs, ...raw.costs, tshirtHours: { ...DEFAULTS.costs.tshirtHours, ...raw.costs?.tshirtHours }, tshirtPoints: { ...raw.costs?.tshirtPoints } }` and add `tshirtPoints: {}` to `DEFAULTS.costs`; add the migrate step and the example-config entry. **Step 4:** Run full suite — PASS. Commit `[feat] US-0288 | TASK-XXXX: costs.tshirtPoints config override`. Open PR (D1 complete).

## D2 — `DoneDate:` on Done stories (US-0289)

### Task 3: Lint rules and close-step docs

**Files:** Modify `tools/lib/repository/indexers/release-plan-indexer.js` (emit the warnings; today `runCrossEntityChecks` only runs SQL over the SQLite index, and the `stories` table has no `done_date` column), `tools/lib/repository/validation.js` (`RULES`), the indexer tests, `CLAUDE.md` Session Close Checklist, `AGENTS.md` story-closing step. (Alternative rejected as costlier: a `006` migration plus `story-repo` insert changes.)

**Interfaces — Produces:** warning codes `story-done-missing-donedate` (Done story, empty `doneDate`) and `story-donedate-invalid` (not a real `YYYY-MM-DD` calendar date), each shaped `{ code, entityId }` like existing warnings, both registered as `TIER.WARNING` in `RULES`.

- [ ] **Step 1: Failing tests** (indexer tests): Done story without `doneDate` → one `story-done-missing-donedate`; `DoneDate: 2026-13-45` → `story-donedate-invalid` only; valid date → none; non-Done stories → none; both codes classify as `warning`.
- [ ] **Step 2–4:** FAIL → implement from the parsed `stories` (which already carry `doneDate`) → PASS. Run `npm run plan:lint` on the real repo and record the warning count (≈215 expected: 225 Done, 10 with a date, 0 malformed; `plan:lint` prints one line per warning; no errors) in the commit message. Add the "stamp `DoneDate:` when a story moves to Done" step to the checklist and AGENTS.md. Commit `[feat] US-0289 | TASK-XXXX: lint Done stories without a valid DoneDate`.

### Task 4: `backfill-donedate.js`

**Files:** Create `tools/backfill-donedate.js`, `tests/unit/backfill-donedate.test.js`; add `"backfill:donedate": "node tools/backfill-donedate.js"` to `package.json`.

**Interfaces — Produces:** `planBackfill({ stories, ghLookup }) -> { updates: {storyId, doneDate}[], unresolved: {storyId, reason}[] }` (pure; `ghLookup(branch) -> string|null` returns an ISO `mergedAt` date); `applyUpdates(markdown, updates) -> string` inserts `DoneDate: <date>` into the story block using the existing story-serializer field order and never changes an existing `DoneDate`; CLI is dry-run by default, `--write` applies.

- [ ] **Step 1: Failing tests** with a stubbed `ghLookup`: Done story + branch + merged PR → update with the `YYYY-MM-DD` of `mergedAt`; story already having `DoneDate` → untouched; no branch / no PR → `unresolved` with reason; shared branch resolves per story; `applyUpdates` is idempotent and leaves other text byte-identical.
- [ ] **Step 2–4:** FAIL → implement (`gh pr list --head <branch> --state merged --json mergedAt --limit 1` via `execFileSync`, errors → unresolved) → PASS. Commit `[feat] US-0289 | TASK-XXXX: backfill-donedate script (dry-run by default)`.
- [ ] **Step 5 (manual, user-approved):** run dry-run, show the user the proposed dates and the unresolved list; only after their approval run `--write`, then `npm run plan:lint` and commit the `docs/RELEASE_PLAN.md` change as `[docs] US-0289 | TASK-XXXX: backfill DoneDate`. Open PR (D2 complete).

## D3 — Metric and chart (US-0290, US-0291)

### Task 5: Direct, non-estimated branch cost

**Files:** Modify `tools/lib/parse-cost-log.js`, `tests/unit/parse-cost-log.test.js`.

**Interfaces — Produces:** `aggregateDirectCostByBranch(rows) -> Record<branch, { costUsd: number, sessions: number }>`: dedupes with the module's current `deduplicateSessions`, drops sessionIds ending `-est` and rows whose `costSource` is `estimated` (present after ENH-0007 Task 2), drops `est/*` branches (none exist in the ledger today, filter kept for safety), sums per branch; `sessions` counts distinct sessionIds. Does not change `aggregateCostByBranch`.

- [ ] **Step 1: Failing tests:** a branch with one `-est` row and no real row is absent; a branch with an `-est` row and a real row counts only the real row; duplicate cumulative rows for one session count once (last/greatest wins per current dedupe); `est/foo` branch absent; a session with one legacy row and one 11-column row counts once.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0290 | TASK-XXXX: direct non-estimated branch cost aggregate`.

### Task 6: `computeCostPerPoint`

**Files:** Modify `tools/lib/compute-costs.js`, `tests/unit/compute-costs.test.js`.

**Interfaces — Consumes:** `tshirtPoints` (Task 1), `aggregateDirectCostByBranch` output (Task 5). **Produces:** `computeCostPerPoint(stories, directCostByBranch, config) -> { perStory: { storyId, epicId, doneDate, points, costUsd, costPerPoint }[], excluded: { storyId, reason }[] }`. Considers only `status === 'Done'` stories. Reason precedence: `no-donedate` → `no-points` → `no-branch` → `shared-branch` → `no-real-cost`. Shared = another story (any status) claims the same `branch` string (same claim counting as `attributeAICosts`). A `doneDate` that is not a valid `YYYY-MM-DD` counts as `no-donedate`.

- [ ] **Step 1: Failing tests:** fixture of stories covering each reason exactly once plus one qualifying story ($12 direct cost, `M` = 3 points → `costPerPoint 4`); a branch claimed by a Done and a Retired story → the Done story is `shared-branch` and the Retired story appears in neither list (only Done stories are considered); unknown size → `no-points`; cost present only for another branch → `no-real-cost`; empty input → `{ perStory: [], excluded: [] }`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0290 | TASK-XXXX: compute per-story cost per point`.

### Task 7: Weekly series

**Files:** Create `tools/lib/iso-week.js`, `tests/unit/iso-week.test.js`; modify `tools/lib/compute-costs.js`, its tests.

**Note:** deliberately a new UTC-only helper rather than `snapshot.js`'s `isoWeek` (which uses local date getters and takes a `Date`); the spec's "same `isoWeek` as `velocityByWeek`" means the same ISO-8601 week definition, not the same function.

**Interfaces — Produces:** `isoWeekFromDateString(s: string) -> string|null` (`'YYYY-Www'`, computed with UTC arithmetic on the literal date, null if invalid); `quantile(sortedValues: number[], q: number) -> number` (linear interpolation, type 7); `costPerPointByWeek(perStory) -> { weeks: { week, n, median, p25, p75, lowSample }[], plottedWeeks: number }` sorted chronologically; `lowSample = n < 3`; `plottedWeeks` counts weeks with `n ≥ 3`.

- [ ] **Step 1: Failing tests:** `isoWeekFromDateString('2026-12-28') === '2026-W53'`, `'2027-01-01' === '2026-W53'`, `'2027-01-04' === '2027-W01'`, `'2026-02-30' === null`, and the same results with `TZ=America/Los_Angeles` set in the test process; `quantile([1,2,3,4], 0.5) === 2.5`, `0.25 → 1.75`, `0.75 → 3.25`, single value → itself; series for one week with values `[1,2,3,4]` → `{n:4, median:2.5, p25:1.75, p75:3.25, lowSample:false}`; a 2-story week → `lowSample:true`; empty input → `{ weeks: [], plottedWeeks: 0 }`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0291 | TASK-XXXX: weekly cost-per-point series`.

### Task 8: Epic column

**Files:** Modify `tools/lib/compute-costs.js`, its tests.

**Interfaces — Produces:** `costPerPointByEpic(perStory, epics) -> { epicId, title, qualifying: number, avgCostPerPoint: number|null, latestDoneDate: string|null, trend: 'up'|'down'|'flat'|null }[]`. `epics` supplies epic titles and the set of epics to report. Returns one row per epic in `epics` that has ≥1 qualifying story, ordered by `latestDoneDate` ascending (nulls last). `avgCostPerPoint = sum(costUsd)/sum(points)` over the epic's qualifying stories, `null` when `qualifying < 3` or points sum is 0. `trend` compares with the previous row that has a value (`flat` when within ±10% of it, else `up`/`down`); `null` for the first valued row or rows without a value.

- [ ] **Step 1: Failing tests:** three epics with 3+ stories each: values 2.0, 2.1 (flat, +5%), 3.0 (up, +43% vs 2.1) in completion order; an epic with 2 qualifying stories → `avgCostPerPoint null`, `trend null`, still listed; an epic with no qualifying stories is absent; a hand-built `perStory` with points summing to 0 → `null`, no NaN.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0291 | TASK-XXXX: per-epic average cost per point`.

### Task 9: Build the dashboard data and wire it in

**Files:** Modify `tools/lib/compute-costs.js`, `tests/unit/compute-costs.test.js`, `tools/generate-plan.js` (near the `cacheHit` block, ~line 406, and the `data` object). (`tests/unit/generate-dashboard.test.js` covers the unrelated `generate-dashboard.js`; do not use it.)

**Interfaces — Produces:** `buildCostPerPoint({ stories, epics, costRows, config }) -> { perStory, excluded, weeks, plottedWeeks, epics, totals: { done, plotted, excludedByReason } }` in `compute-costs.js` (calls `aggregateDirectCostByBranch`, `computeCostPerPoint`, `costPerPointByWeek`, `costPerPointByEpic`); `generate-plan.js` only calls it and sets `data.costPerPoint`.

- [ ] **Step 1: Failing tests** in `compute-costs.test.js`: on fixtures, `totals.done` equals the count of Done stories and `plotted` plus all `excludedByReason` counts sum to `done`; a fixture with no `DoneDate` values yields `plotted: 0` and empty `weeks`.
- [ ] **Step 2–4:** FAIL → implement → PASS; run `node tools/generate-plan.js` and confirm `data.costPerPoint` appears in the generated output without errors. Commit `[feat] US-0291 | TASK-XXXX: build and wire cost-per-point dashboard data`.

### Task 10: Render chart, epic column and thin-data state

**Files:** Modify `tools/lib/render-tabs.js` (`renderCostsTab`; the existing Weekly Velocity chart lives in `renderTrendsTab`, ~lines 593 and 676, so copy its Chart.js pattern but not its location), `tools/lib/render-scripts.js` (`switchTab` ~lines 59-60 only draws charts for the `charts` and `trends` tabs), render tests.

**Interfaces — Consumes:** `data.costPerPoint` (Task 9). **Produces:** `renderCostPerPointSection(costPerPoint) -> string` placed in the Costs tab, an `initCostPerPointChart()` inline script emitted by `renderCostsTab`, and a `name === 'costs'` branch in `switchTab` that calls it (a canvas drawn while its tab is hidden has zero size, so the chart is created on tab open). Existing tiles unchanged.

- [ ] **Step 1: Failing tests** (string/DOM assertions like the existing render tests): `plottedWeeks ≥ 2` → canvas, serialized median/p25/p75 series (band excluded for `lowSample` weeks) and the `initCostPerPointChart` script; `switchTab` calls it for `costs`; `plottedWeeks < 2` → the exact thin-data message "N of M Done stories have real attributed cost and a completion date; the trend appears as more accumulate." with the real numbers and no canvas; the caption always lists plotted count, excluded counts by reason, and the two known-limit notes ("a session spanning several branches is billed to the last row's branch"; "cost dated after the completion week still counts toward the story"); epic table shows "–" for null values and arrows for trends; zero-data input renders without throwing.
- [ ] **Step 2–4:** FAIL → implement → PASS; run `node tools/generate-plan.js` on the real repo and open the Costs tab in a browser to confirm the thin-data state shows with plausible counts (expect ~5 qualifying stories even after the DoneDate backfill) and that opening the tab throws no console errors. Commit `[feat] US-0291 | TASK-XXXX: render cost-per-point chart and epic column`. Open PR (D3 complete).

## Self-review notes

- **Spec coverage:** D1 mapping, replacement of all four copies, config passthrough and migrate (Tasks 1–2); `DoneDate` lint, close-step, backfill (Tasks 3–4); direct non-estimated cost, qualifying rules and reasons (Tasks 5–6); ISO week, IQR, `n<3` handling (Task 7); epic column (Task 8); published-dashboard independence from `.history` (Task 9 uses only the plan, the ledger and config); thin-data state and caption (Task 10).
- **Known design change recorded:** spec D2 reuses the existing `DoneDate:` field instead of a new `Completed:` field (stories already parse and serialize it; 10 of 225 Done stories have it today).
- **Left to the builder:** chart colours and tooltip wording, rounding of displayed `$/point`, exact lint message text.
