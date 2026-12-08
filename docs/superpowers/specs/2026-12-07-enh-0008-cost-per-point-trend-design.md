# ENH-0008: Cost trend chart + $/story-point — Design

**Date:** 2026-12-07 (revised after Opus review) · **Session:** 67 · **Status:** Draft for approval
**Source enhancement:** `docs/ENHANCEMENTS.md` ENH-0008
**Delivery:** three independently shippable deliverables (D1 → D2 → D3)

## Intent and why

Answer "are we getting more or less expensive per unit of delivered work?" on
the Costs tab, so cost regressions from prompt, hook or model changes stop
vanishing into monthly totals and optimisation work can be defended with data.

## Goals

1. `costPerPoint` per story, defined only for finished work with real,
   directly-attributed cost.
2. A weekly trend chart on the Costs tab, bucketed by **completion week**.
3. A per-epic `Avg $/point` column with a trend arrow.
4. One shared t-shirt → points mapping, config-overridable.
5. A trustworthy completion date on stories (existing `DoneDate:` field, backfilled).

## Non-goals / anti-goals

- No AI-vs-human split; no spend-week view; no per-model split (revisit after
  ENH-0007 P2).
- **Anti-goal: a chart that looks precise but plots noise or fabricated data.**
  Review of the real repo showed that the naive design would plot cost that is
  mostly the unattributed spread or hand-estimated rows. When too little real
  data exists the chart must say so, not draw a trend.

## What the review found (why this design differs from the first draft)

Measured on the repo as of 2026-12-07: 241 stories, 225 Done.

- `attributeAICosts` spreads unclaimed branch cost evenly over every story
  ($1,022 of $2,323, about $4.24 each). Using per-story cost as-is makes most
  of the plotted number pure spread. → Use **direct per-branch cost**.
- 19 of the 24 stories that would otherwise qualify have cost only from `-est`
  rows (hand-estimated, $0.29–$0.61 vs $38–$153 for real). → Exclude `-est`.
- Snapshot history is unusable as a completion-date source: 30 of 111
  snapshots are simulated (`commit: null`, from `backfillHistory`), and CI does
  not commit `.history`, so on the published dashboard every recent completion
  would be dated to the build week. → Use the existing `DoneDate:` field, backfilled (this design).
- `loadConfig` (`generate-plan.js:100-106`) rebuilds `costs` with only
  `hourlyRate` and `tshirtHours`, so a `costs.tshirtPoints` override would be
  silently dropped. → Fix in D1.
- The ENH text claims a points mapping exists in config; it does not (only
  `tshirtHours`).

## Approaches considered (completion date source)

| #   | Source                                               | Trade-off                                                                                    | Outcome                       |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------- |
| 1   | First snapshot where story is Done                   | No new data, but simulated snapshots and uncommitted history break it                        | Rejected after review         |
| 2   | `DoneDate: YYYY-MM-DD` on the story (existing field) | Field already parsed; needs a backfill, a lint rule and a close-time step; exact and durable | **Chosen** (user, 2026-12-07) |
| 3   | Git merge date of the story branch                   | Shallow CI clones and squash merges break it                                                 | Rejected                      |

## Design

### D1 — Shared points mapping (ships alone, no dependency)

- New `tools/lib/tshirt.js`: `tshirtPoints(estimate, config) -> number`.
  Defaults `{XS:0.5, S:1, M:3, L:5, XL:8}`; `config.costs.tshirtPoints`
  overrides per size. Unknown or missing size → `0`.
- Replaces the four inline copies: `snapshot.js:158` and `:230`,
  `historical-sim.js:21`, `generate-plan.js:171`. The last one currently falls
  back to **1** for unknown sizes and feeds only `computeCompletion`'s forecast
  date; every Done story has a valid size today, so behaviour is unchanged on
  current data. Call this out in the PR.
- `loadConfig` in `generate-plan.js` passes `costs.tshirtPoints` through;
  `tools/migrate-config.js` adds an empty `costs.tshirtPoints: {}`;
  `plan-visualizer.config.example.json` documents it.

### D2 — `DoneDate:` on every Done story (field already exists)

Discovered while planning: stories already support `DoneDate: YYYY-MM-DD`
(`parse-release-plan.js:120` → `story.doneDate`; `story-serializer.js:45`),
but only 10 of the 225 Done stories carry it (22 epics do). So no new field
and no parser change: **reuse `DoneDate`** instead of adding `Completed:`.

- `plan:lint` rule (emitted from `release-plan-indexer.js`, since the SQLite `stories` table has no `done_date` column for `cross-entity.js` to query): a story with `Status: Done` and no
  valid `DoneDate` is a **warning**, code `story-done-missing-donedate`; a
  malformed date is a warning `story-donedate-invalid`. Existing plans keep
  working.
- Session Close Checklist and the AGENTS.md story-closing step: stamp
  `DoneDate:` when a story moves to Done.
- **Backfill:** one-off `tools/backfill-donedate.js` that, for each Done story
  with a `Branch:` and no `DoneDate`, finds the merged PR via
  `gh pr list --head <branch> --state merged --json mergedAt` and writes
  `DoneDate:` (using the story serializer's field order). Stories with no
  resolvable PR stay blank and are reported. Dry-run by default, `--write` to
  apply. Needs `gh`; not run in CI.

### D3 — Metric and chart

- **Direct cost.** Computed from `costByBranch[branch].costUsd` before the
  even spread, never from `attributeAICosts` output. `-est` sessions are
  excluded (`computeCacheHitSeries` already does this at `compute-costs.js:181`),
  so `costByBranch` needs a variant or flag that excludes them. Cost is read
  from the **live ledger on every build**, never from costs stored in
  snapshots, so a later repricing (ENH-0007) cannot appear as a fake step.
- **Qualifying story:** `status === 'Done'`, `doneDate` set, `points > 0`,
  has a `branch`, the branch is **not** claimed by another story (BUG-0217
  sharing), and direct non-estimated cost > 0. Every other Done story is
  counted under `excluded` with one reason: `no-donedate`, `no-points`,
  `no-branch`, `shared-branch`, `no-real-cost`.
- `computeCostPerPoint(stories, costByBranch, config) -> { perStory, excluded }`
  in `compute-costs.js`.
- **Series:** `costPerPointByWeek(perStory) -> { labels, median, p25, p75, n }`
  by ISO week of `doneDate` (same `isoWeek` as `velocityByWeek`). Band is the
  **interquartile range**, not min/max (min/max on 1–10 stories is just the
  two extremes). Weeks with `n < 3` are plotted as faint points without a band
  and marked low-sample.
- **Known limits, stated on the dashboard:** a session that spans several
  branches bills fully to the last row's branch; cost dated after the
  completion week still counts toward the story.
- **Epic column:** `sum(directCost) / sum(points)` over the epic's qualifying
  stories (not a mean of ratios), epics ordered by their latest `doneDate`
  date, arrow vs the previous epic with data, flat within ±10%. Shows "–" when
  an epic has fewer than 3 qualifying stories.
- **Empty and thin-data states:** fewer than 2 weeks with `n ≥ 3` → no trend
  line, only a message: "N of M Done stories have real attributed cost and a
  completion date; the trend appears as more accumulate." The caption always
  reports plotted vs excluded counts with reasons. Expect this state at first:
  real captured cost exists only for work done since the Stop hook began.
- **Render:** reuse the Chart.js setup of Weekly Velocity in `renderCostsTab`;
  existing tiles unchanged.

## Constraints

No new dependencies; coverage ≥80%; ENH-0007 P1 keeps per-branch totals
byte-identical and ENH-0008 reads only those, so the two do not conflict;
normal PR flow to `develop`; IDs from `docs/ID_REGISTRY.md`.

## Acceptance criteria (draft; IDs allocated at planning)

D1

1. `tshirt.js` is the only source of points; no inline `{XS:0.5…}` copies remain.
2. `costs.tshirtPoints` set in config changes `tshirtPoints()` results end to
   end through `loadConfig` (test through `generate-plan`'s config path).
3. Unknown size → 0; existing forecast-date output unchanged on current data.

D2

4. A Done story with a missing or malformed `DoneDate:` produces a distinct `plan:lint` warning each.
5. The Session Close Checklist and AGENTS.md story-closing step mention stamping `DoneDate:`.
6. `backfill-donedate.js` dry-run lists proposed dates and unresolved stories;
   `--write` updates only stories with a resolved merged PR and never overwrites an existing `DoneDate:`.

D3

7. Per-story `$/point` uses direct per-branch cost, excludes `-est`, shared-branch
   and no-branch stories, each with a named exclusion reason.
8. A fixture with known values yields the exact median, p25, p75 and `n` per
   ISO week, including a 1-story week, an `n<3` week and an empty dataset.
9. The chart on the published (CI-built) dashboard does not depend on `.history`.
10. Epic column uses `sum(cost)/sum(points)`, ordered by latest completion,
    "–" below 3 stories; arrow flat within ±10%.
11. Thin-data message and plotted/excluded caption render as specified.
12. Existing velocity, cost and ENH-0005 tests unchanged and green.

## Left to the builder

Chart styling and tooltip wording, rounding, test fixtures, whether the
backfill also fills `DoneDate:` for stories on `develop` shared branches, and
the lint rule's exact message.

## Calls I made (not discussed with the user)

- Unknown estimate → 0 points (excluded), not 1.
- IQR band, `n ≥ 3` threshold, ±10% flat band, epic ordering by latest completion.
- Reuse the existing `DoneDate:` field rather than adding `Completed:` (the user said "Completed field"; same intent, no duplicate field). `DoneDate` missing is a lint **warning**, not an error, so legacy
  plans stay green; the backfill is dry-run by default.
- Backfill uses merged-PR `mergedAt` from `gh`; unresolved stories stay blank.
- Cost always read from the live ledger, never from snapshots.
