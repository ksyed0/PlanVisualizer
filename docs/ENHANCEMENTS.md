# ENHANCEMENTS.md — Future Enhancement Roadmap

Append-only roadmap for ideas and improvements not yet scoped into a story or epic. Each entry captures an opportunity, its origin, the impact of acting (or not acting), and the recommended path to convert into work when prioritized. Promote an entry to a story by creating a US-XXXX in `docs/RELEASE_PLAN.md` and referencing the ENH-ID in the story's `Related Enhancement:` field.

---

## ENH-0001 — Agentic pipeline test-scope-decision gap

**Surface:** Agentic orchestration engine (EPIC-0028)
**Status:** Backlog
**Origin:** Session 53 brainstorming (Phase C.5 spec discussion, 2026-05-20)

**Opportunity:**
The BLAST Test phase has two executors — Sentinel (functional) and Circuit (automation) — but no agent owns:

1. **Test-case authorship.** TCs land in `docs/TEST_CASES.md` ad-hoc, often retroactively via "TC audit" stories (e.g. US-0152). No formal step translates ACs into TCs with category, type, and priority.
2. **Test-type decisions.** Only functional + automated unit/component testing is covered. No agent owns performance, security, accessibility, smoke, or end-to-end testing categories.

**Impact if unaddressed:**

- For target projects with broader requirements (multi-tenant SaaS, healthcare, regulated industries) the pipeline can't produce a complete test plan. Performance regressions, security gaps, and accessibility violations slip past the Test phase because no agent is looking for them.
- Even within PlanVisualizer, TC coverage drifts as new ACs land — the gap surfaces as ad-hoc "TC audit" stories rather than continuous coverage.
- The `DM_AGENT.md` spec says "DM will provide specific coverage targets" but does not specify how those targets are derived — no source feeds DM the per-AC test plan.

**Proposed path (when prioritized):**

- Add a **Drafter** agent (or extend `PO_AGENT.md`) with the duty: "For each new AC in RELEASE_PLAN.md, generate corresponding TC entries with `Type: [manual|automated|perf|security|a11y]` and `Category:` fields."
- Extend `docs/TEST_CASES.md` schema with `Type:` and `Category:` fields. Update the regex parser accordingly.
- Add routing logic so Sentinel/Circuit filter TCs by type. Introduce specialist Test-phase agents for the missing categories — e.g. **Anvil** (performance), **Vault** (security), **Beacon** (accessibility), **Scout** (end-to-end).
- Update `DM_AGENT.md` to audit TC coverage before spawning the Test phase, escalating if ACs lack matching TCs of the required types.

**Pre-work:**

- Audit current `TEST_CASES.md` to see whether the existing schema can absorb the new fields without a full parser rewrite (the parser is regex-based per `docs/architecture/ARCHITECTURE.md` §"Regex, not a markdown parser").
- Survey existing AGENT specs to identify any test categories the pipeline already covers implicitly that should be promoted to first-class.
- Decide whether the new specialist agents are part of the default BLAST phase or opt-in via project configuration.

**Reference:** Session 53 conversation log (2026-05-20).

---

## ENH-0002 — Surface ENHANCEMENTS on the status dashboard

**Surface:** Static dashboard (`plan-status.html`)
**Status:** Backlog
**Origin:** Session 53 brainstorming (companion to ENH-0001)

**Opportunity:**
This file (`docs/ENHANCEMENTS.md`) joins BUGS, LESSONS, TEST_CASES, and RELEASE_PLAN as a managed planning artefact, but is not currently parsed or rendered anywhere. The dashboard lacks a view to surface what's queued for future work distinct from bugs (defects) and stories (committed scope).

**Impact if unaddressed:**

- `ENHANCEMENTS.md` becomes "write-only" — entries are added but never reviewed during planning sessions because they don't appear on the dashboard. Backlog drift is invisible.
- Stakeholders can't see proposed-but-not-committed work at a glance, weakening the prioritization conversation.
- The promotion path ENH-XXXX → US-XXXX has no UI affordance, making the bridge between roadmap and committed scope friction-heavy.

**Proposed path (when prioritized):**

- Add `tools/lib/parse-enhancements.js` mirroring `tools/lib/parse-lessons.js` / `tools/lib/parse-bugs.js`. Returns `{id, title, surface, status, origin, opportunity, impact, proposedPath, reference}` per entry.
- Wire the parser into `tools/generate-plan.js`; pass results into `renderHtml(...)`.
- Add an Enhancements section to the dashboard. Placement TBD — natural candidates are (a) a new tab alongside Bugs/Lessons, (b) a card on the Status tab grouped with backlog metrics, or (c) the Settings/About modal.
- Optionally surface a "Promote to story" action that scaffolds a US-XXXX with `Related Enhancement: ENH-XXXX` pre-filled.
- Add an `ENH` row to the SQLite indexer (`enhancements-indexer.js`) for the Phase B+ repository pipeline. Decide at that point whether enhancements are first-class entities in the index (Phase E+ writers) or read-only.

**Pre-work:**

- Decide enhancement-to-story promotion semantics: does promotion archive the ENH entry, or keep it linked to the resulting story?
- Survey existing dashboard tabs to find the least-intrusive placement.

**Reference:** Session 53 conversation log (2026-05-20).

---

## ENH-0003 — Bugs/lessons table CHECK constraint divergence from documented status conventions

**Surface:** Repository schema (`tools/lib/repository/migrations/001_initial_schema.sql`) + `docs/BUGS.md` format convention
**Status:** Backlog
**Origin:** Session 53 Phase C.5 brainstorming audit (2026-05-21)

**Opportunity:**
The `bugs` table CHECK constraint allows `Open | In Progress | Fixed | Wontfix | Done`. The `BUGS.md` format-doc convention line lists `Open | In Progress | Fixed | Verified | Closed`. The schema and the convention disagree on two values (`Wontfix` and `Done` are in the schema but not the docs convention; `Verified` and `Closed` are in the docs convention but not the schema). Future-written bugs using the convention values would be silently dropped by `INSERT OR IGNORE` in `bugs-indexer.js` — the same class of bug as L-0076 in the epics+stories table.

**Impact if unaddressed:**

- No current data loss — the only actual bug status in `docs/BUGS.md` today is `Status: Fixed` (which IS allowed by the CHECK).
- However, the divergence is a latent bug: any contributor who writes `Status: Verified` or `Status: Closed` following the documented convention will have their entry silently dropped from SQLite. The dashboard will be missing that bug from any repo-driven views.
- The convention vs schema mismatch is also confusing for maintainers — which is canonical?

**Proposed path (when prioritized):**

- Decide on a canonical set of bug statuses (probably the union: `Open | In Progress | Fixed | Wontfix | Verified | Closed | Done`, or a curated subset).
- Migration 004 widens the `bugs.status` CHECK to the canonical set.
- Update the `BUGS.md` format-doc line to match.
- Apply the same `try/catch` → `WarningsChannel` pattern (introduced for `release-plan-indexer` in Phase C.5) to `bugs-indexer.js` so future drift is visible at `plan:lint` time.
- Audit `lessons-indexer.js`, `test-cases-indexer.js`, and other indexers for the same class of CHECK-vs-doc drift; widen scope if found.

**Pre-work:**

- Audit other indexers' CHECK constraints vs their source documents.
- Decide whether the same `WarningsChannel` rollout should sweep all indexers in one PR or stay incremental.

**Reference:** Phase C.5 design spec, `docs/superpowers/specs/2026-05-21-phase-c5-indexer-hardening-design.md` §7.

**Resolved (2026-05-21, Session 55):** Migration 004 widened `bugs.status` CHECK to `Open | In Progress | Fixed | Verified | WontFix | Closed`. All 6 indexers (release-plan + bugs + lessons + test-cases + id-registry + sdlc-status) wrap INSERTs via the shared `createTryInsert` helper at `tools/lib/repository/insert-helper.js`. CHECK violations surface as `check-rejected` warnings; duplicate IDs surface as `duplicate-id` errors. `plan:lint` returns `0/0/0` post-cleanup.

---

## ENH-0004 — Clean up duplicate AC declarations in docs/RELEASE_PLAN.md

**Surface:** Repository data (`docs/RELEASE_PLAN.md`)
**Status:** Backlog
**Origin:** Session 54 Phase C.5 (2026-05-21)

**Opportunity:**
Production `docs/RELEASE_PLAN.md` declares AC-0150..AC-0153 and AC-0334..AC-0343 twice — 14 duplicates total. The Phase C.5 indexer rewrite surfaced them as `duplicate-ac` warnings via `plan:lint`. Previously they were silently swallowed by `INSERT OR IGNORE` (L-0076 class).

**Impact if unaddressed:**

- `plan:lint` shows 14 warnings on every run, eroding signal-to-noise.
- The second declaration of each AC is silently ignored by the indexer (only the first hits SQLite). Editors who update the second occurrence see no effect.
- Future dedup logic in entity repos has to keep accounting for these.

**Proposed path (when prioritized):**

- For each duplicate AC ID, diff the two declarations. Decide which is canonical (probably the first, which is the one indexed today).
- Delete the duplicate text. Verify the surrounding story still parses cleanly.
- Confirm `plan:lint` returns `errors: 0, warnings: 0, reports: 0`.

**Pre-work:**

- Audit the duplicates to understand WHY they exist (copy-paste mistake during a story migration? Two stories pointing to the same AC?). The pattern of consecutive IDs (0150-0153, 0334-0343) suggests bulk copy-paste rather than gradual drift.

**Reference:** Session 54 conversation log (2026-05-21). plan:lint output at commit `dd9de5b`.

**Resolved (2026-05-21, Session 55):** 14 AC ID collisions (cluster AC-0150..0153 + cluster AC-0334..0343) resolved by renumbering the second occurrence in each pair to AC-0996..AC-1009 (16 TC cross-references in TEST_CASES.md updated). 3 BUG ID collisions resolved similarly: BUG-0098/0099/0100 second occurrences renumbered to BUG-0262/0263/0261. The "duplicates" turned out to be distinct entities sharing IDs, not redundant data — renumbering preserved all content.

---

## ENH-0005 — Cache-hit ratio metric + optimization surface

**Surface:** AI cost telemetry (`tools/lib/compute-costs.js`, dashboard cost tab)
**Status:** Shipped (US-0273, Session 67, 2026-06-30)
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
`docs/AI_COST_LOG.md` already captures `Cache Read Tokens` per session, but the dashboard never surfaces the cache-hit ratio (`cacheRead / (input + cacheRead)`). This is the single biggest lever for cost reduction on long sessions — cache reads cost $0.30/MTok vs $3/MTok for direct input (10× cheaper).

**Impact if unaddressed:**

- We cannot tell whether a session was expensive because of work volume or because of poor cache utilization (e.g. context resets, frequent tool-output churn that invalidates the prefix).
- No feedback loop to drive prompt-stability discipline (reading files in stable order, batching edits, etc.).
- Cost regressions caused by hook or prompt changes are invisible until the monthly total ticks up.
- **Cache discipline matters disproportionately more on Opus tiers.** Cache reads are always 10% of base input, so an Opus 4.7 cache hit ($0.50/MTok) vs miss ($5.00/MTok) is a 10× swing per token — same multiplier as Sonnet 5 ($0.20 vs $2.00) but ~2.5× more absolute dollars at stake per cached MTok. Sessions that mix Opus + Haiku subagents (which will become more common as ENH-0007 and ENH-0010 land) will see the highest payoff from cache-hit % as an actionable metric.

**Proposed path (when prioritized):**

- Extend `compute-costs.js` to derive `cacheHitRatio` per row, per story, per epic, and a rolling 7-day average.
- Add a Cache Hit % tile to the cost tab next to existing Total / Spent / Remaining cards.
- Add a sparkline of cache-hit % over the last N sessions to spot regressions.
- Define a target threshold (e.g. ≥70%) and badge sessions below it for review.

**Pre-work (resolved in Session 67):**

- `cache-write` tokens count toward "miss": `tools/capture-cost.js` already folds `cacheWriteTokens` into the displayed `Input Tokens` column at capture time, so no separate handling was needed — `cacheHitRatio = cacheRead / (input + cacheRead)` is correct as originally specified.
- `[est]` rows (sessionId suffix `-est`, 54 rows of pre-hook manual estimates) are excluded from the ratio calculation — their cache-read values are fabricated, not real telemetry.

**Shipped (US-0273):** `computeCacheHitSeries()` + extended `cacheHitRatio` fields in `tools/lib/compute-costs.js`; Cache Hit % tile (rolling 14-session average + sparkline, threshold-coloured) on the Costs tab in `tools/lib/render-tabs.js`. Per-story/per-epic table-column surfacing intentionally deferred — see design doc for rationale.

**Reference:** Session telemetry conversation (2026-06-05). Design: `docs/superpowers/specs/2026-06-30-enh-0005-cache-hit-tile-design.md`.

---

## ENH-0006 — Per-turn / per-tool token attribution

**Surface:** AI cost capture (`tools/capture-cost.js`, `docs/AI_COST_LOG.md` schema)
**Status:** Backlog
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
The Stop hook writes one row per session — a single bag of tokens with no breakdown by turn, tool, or activity (Bash vs Read vs Agent fan-out). Without that granularity, we can't answer "what is expensive?" — only "was this session expensive?".

**Impact if unaddressed:**

- Optimization is guesswork. We cannot prove that switching from N Read calls to one batched Read saved tokens, or that a Workflow fan-out is paying for itself.
- Pathological loops (a tool returning huge output on every turn) cannot be detected from the ledger.
- Agent/subagent attribution (ENH-0010) is impossible without per-turn data as a foundation.

**Proposed path (when prioritized):**

- Add a sibling artefact `docs/AI_COST_TURNS.jsonl` (append-only JSONL, one row per turn): `{sessionId, turnIndex, inputTokens, outputTokens, cacheReadTokens, toolCalls: [{name, count}]}`. JSONL keeps the monthly markdown ledger small while enabling drill-down.
- Update `capture-cost.js` to walk the transcript turn-by-turn rather than collapsing the whole session.
- Add a per-tool roll-up view on the dashboard (table of tool name × total tokens × % of session cost).
- Decide retention policy (full history vs rolling 90 days) — JSONL grows fast.

**Pre-work:**

- Sample a few transcripts to confirm the JSONL schema can be derived from existing fields (`message.usage`, `tool_use` blocks).
- Decide whether per-turn rows are committed to the repo (privacy / repo bloat) or kept local-only with the markdown ledger as the committed summary.

**Reference:** Session telemetry conversation (2026-06-05).

---

## ENH-0007 — Multi-model pricing + Model dimension in cost log

**Surface:** AI cost pipeline (`tools/capture-cost.js`, `tools/lib/compute-costs.js`, `plan-visualizer.config.json`)
**Status:** Shipped (US-0274..US-0286, Session 67, 2026-12-07; US-0287 real-sample adapter verification pending)
**Epic:** EPIC-0050
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
Rates are hardcoded to Claude Sonnet 4.6 across both the hook (`RATES` const + header comment at `tools/capture-cost.js:11,26-30`) and `tools/lib/compute-costs.js`. Sessions run on Opus 5.5, Opus 4.8, Sonnet 5.5, or Haiku 5.5 — and mixed-model agent fan-outs — are mispriced. The mispricing compounds as the model mix shifts, and the static rate table cannot represent the **tokenizer change** introduced with Sonnet 5 / Opus 4.7+ (newer tokenizer produces ~30% more tokens for the same English text).

**Impact if unaddressed:**

- Recorded `Cost USD` diverges from actual Anthropic billing — undermines budget tile and per-story cost columns.
- Decisions like "should we move this workflow to Haiku?" or "is Sonnet 5 actually cheaper than Sonnet 4.6 when we include the +30% tokenizer effect?" cannot be A/B'd from the ledger.
- Adding new model tiers (Opus 4.9, future Haiku rev) requires editing code in two places, easy to drift.
- Fast-mode usage (Opus 5.5 $8 / $40, Fable 5.2 $16 / $80 — 2× standard) is invisible — fast-mode sessions read as if they ran at standard rates.

**Authoritative current rates — refreshed 2026-12-04 from the providers' own pricing pages ([Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI](https://developers.openai.com/api/docs/pricing), [Gemini](https://ai.google.dev/gemini-api/docs/pricing)). Supersedes the 2026-06-30 table.** All figures USD per million tokens, standard (synchronous, global) tier. None of the three pages carries an "as of" date, so re-verify before relying on a figure.

### Anthropic

| Model (API ID)                          | Input  | 5m Cache Write | 1h Cache Write | Cache Read | Output | Tokenizer  | Notes                                                                        |
| --------------------------------------- | ------ | -------------- | -------------- | ---------- | ------ | ---------- | ---------------------------------------------------------------------------- |
| Fable 5.2 (`claude-fable-5-2`)          | $8.00  | $10.00         | $16.00         | $0.20      | $40.00 | `claude-5` | read = 0.025×; fast mode $16 / $80                                           |
| Fable 5.1 (`claude-fable-5-1`)          | $10.00 | $12.50         | $20.00         | $0.25      | $50.00 | `claude-5` | read = 0.025×                                                                |
| Fable 5 (`claude-fable-5`)              | $10.00 | $12.50         | $20.00         | $1.00      | $50.00 | `claude-5` |                                                                              |
| Opus 5.5 (`claude-opus-5-5`)            | $4.00  | $5.00          | $8.00          | $0.20      | $20.00 | `claude-5` | read = 0.05×; fast mode $8 / $40                                             |
| Opus 5 (`claude-opus-5`)                | $5.00  | $6.25          | $10.00         | $0.50      | $25.00 | `claude-5` | fast mode $10 / $50 (research preview)                                       |
| Opus 4.8 / 4.7 (`claude-opus-4-8/-7`)   | $5.00  | $6.25          | $10.00         | $0.50      | $25.00 | `claude-5` | no fast mode listed                                                          |
| Opus 4.6 (`claude-opus-4-6`)            | $5.00  | $6.25          | $10.00         | $0.50      | $25.00 | `claude-4` |                                                                              |
| Opus 4.5 (`claude-opus-4-5-20251101`)   | $5.00  | $6.25          | $10.00         | $0.50      | $25.00 | `claude-4` | deprecated 2026-11-23, retires 2027-01-22                                    |
| Sonnet 5.5 (`claude-sonnet-5-5`)        | $2.00  | $2.50          | $4.00          | $0.10      | $10.00 | `claude-5` | read = 0.05×                                                                 |
| Sonnet 5 (`claude-sonnet-5`)            | $2.00  | $2.50          | $4.00          | $0.20      | $10.00 | `claude-5` | intro price made permanent; the 2026-09-01 hike to $3/$15 will **not** occur |
| Sonnet 4.6 (`claude-sonnet-4-6`)        | $3.00  | $3.75          | $6.00          | $0.30      | $15.00 | `claude-4` | **current hardcoded basis in `capture-cost.js`**                             |
| Haiku 5.5 (`claude-haiku-5-5`) ≤100K    | $0.10  | $0.125         | $0.20          | $0.01      | $0.50  | `claude-5` | prompt-length tiered                                                         |
| Haiku 5.5 (`claude-haiku-5-5`) >100K    | $0.50  | $0.625         | $1.00          | $0.05      | $2.50  | `claude-5` | prompt length counts cache reads + writes                                    |
| Haiku 4.5 (`claude-haiku-4-5-20251001`) | $1.00  | $1.25          | $2.00          | $0.10      | $5.00  | `claude-4` |                                                                              |

Retired on Anthropic's platform (keep in config only if historical rows reference them): Sonnet 4.5 (retired 2026-11-30), Opus 4.1 and Opus 4 / Sonnet 4 ($15/$75 and $3/$15; retired Aug and Jun 2026). Mythos 5 / 5.1 / 5.2 are limited-availability at Fable-equivalent rates. Opus 4.7 fast mode from the June table is gone.

### OpenAI (≤272K input; long-context tier is higher — see notes)

| Model                         | Input         | Cached input   | Output          | Long-ctx (>272K) in / out |
| ----------------------------- | ------------- | -------------- | --------------- | ------------------------- |
| `gpt-6.2-astra`               | $8.00         | $0.40          | $40.00          | $16 / $60                 |
| `gpt-6.2-sol`                 | $2.00         | $0.10          | $10.00          | $4 / $15                  |
| `gpt-6.1-sol`                 | $2.00         | $0.10          | $10.00          | $4 / $15                  |
| `gpt-6.1-terra`               | $1.00         | $0.05          | $5.00           | $2 / $7.50                |
| `gpt-6-astra`                 | $10.00        | $1.00          | $50.00          | $20 / $75                 |
| `gpt-6-sol`                   | $2.00         | $0.20          | $10.00          | $4 / $15                  |
| `gpt-6-luna`                  | $0.10         | $0.01          | $0.50           | $0.20 / $0.75             |
| `gpt-5.6-sol`                 | $5.00         | $0.50          | $30.00          | $10 / $45                 |
| `gpt-5.6-terra`               | $2.00         | $0.20          | $12.00          | $4 / $18                  |
| `gpt-5.6-luna`                | $0.20         | $0.02          | $1.20           | $0.40 / $1.80             |
| `gpt-5.5` / `gpt-5.4`         | $5.00 / $2.50 | $0.50 / $0.25  | $30.00 / $15.00 | $10/$45 · $5/$22.50       |
| `gpt-5.4-mini` / `-nano`      | $0.75 / $0.20 | $0.075 / $0.02 | $4.50 / $1.25   | —                         |
| `gpt-5.5-pro` / `gpt-5.4-pro` | $30.00        | —              | $180.00         | $60 / $270                |
| `gpt-5.3-codex` (Codex)       | $1.75         | $0.175         | $14.00          | —                         |

Older rows (`gpt-5.2`, `gpt-5.1`, `gpt-5`, `gpt-4.1`, `gpt-4o`, `o3`, mini/nano variants) remain on the page; transcribe on demand. OpenAI has no cache-write charge — only input / cached-input / output, so the cache-write columns are simply absent for this provider.

- Batch = 0.5× standard; Fast mode (renamed from Priority on 2026-07-30) = 2× standard; Flex is in beta wind-down and not offered on new models. Ultrafast on 6.2-Astra / 6.2-Sol is 3× standard through 2027-02-28, then 6× from 2027-03-01.
- Regional processing endpoints carry a 10% uplift on models released on/after 2026-03-05.
- OpenAI's help-centre ChatGPT Enterprise rate card and some aggregator sites quote different `gpt-5.6-sol` numbers ($4/$0.40/$20 on one aggregator) — the developers pricing page above is treated as authoritative.

### Google Gemini (paid tier)

| Model (API ID)                            | Input                 | Cached input   | Output          | Notes                                                     |
| ----------------------------------------- | --------------------- | -------------- | --------------- | --------------------------------------------------------- |
| Gemini 4 Carbon (`gemini-4-carbon`)       | $4.00                 | $0.20          | $20.00          | most capable reasoning model; implicit caching only       |
| Gemini 4 Neon (`gemini-4-neon`)           | $3.00                 | $0.15          | $15.00          | implicit caching only                                     |
| Gemini 4 Hydrogen (`gemini-4-hydrogen`)   | $1.50                 | $0.075         | $7.50           | implicit caching only; free tier exists                   |
| Gemini 4 Argon (`gemini-4-argon`)         | $4.00                 | $0.20          | $20.00          | **deprecated** — routes to Carbon on 2026-12-15           |
| Gemini 3.8 Flash (`gemini-3.8-flash`)     | $0.75 → $1.50         | $0.075 → $0.15 | $3.75 → $7.50   | **price doubles 2027-01-01**; storage $0.50 → $1.00 /M/hr |
| Gemini 3.6 Flash (`gemini-3.6-flash`)     | $0.75 → $1.50         | $0.075 → $0.15 | $3.75 → $7.50   | same schedule as 3.8 Flash                                |
| Gemini 3.5 Flash-Lite                     | $0.30                 | $0.03          | $2.50           | storage $1.00 /M/hr                                       |
| Gemini 3.1 Pro (`gemini-3.1-pro-preview`) | $2.00 (≤200K) / $4.00 | $0.20 / $0.40  | $12.00 / $18.00 | storage $4.50 /M/hr                                       |
| Gemini 3.1 Flash-Lite                     | $0.25                 | $0.025         | $1.50           | storage $1.00 /M/hr                                       |

- Batch / Flex = 50% of standard; Priority = 1.8× standard (e.g. Carbon $7.20 / $36).
- Gemini 4 Live / Live Translate (audio) are priced per audio minute and are out of scope for a coding-cost ledger.
- **"Gemini 4" resolved:** it is a real model family (Carbon / Neon / Hydrogen, plus deprecated Argon), not a count of four models.

Notes on the rate cards:

- **Cache multipliers are no longer uniform.** Anthropic's defaults are 5m write = 1.25× input, 1h write = 2× input, read = 0.10× input, but Opus 5.5 / Sonnet 5.5 read at **0.05×** and Fable 5.2 / 5.1 at **0.025×**. The config therefore must store all four Anthropic columns explicitly; deriving them from `input` would misprice the newest models. Haiku 5.5 additionally needs a prompt-length tier.
- Batch API: 50% off input and output (Anthropic, OpenAI, Gemini). Not used today; the schema should leave a `batchMultiplier` slot.
- Data residency: Anthropic `inference_geo: "us"` is 1.1× on every category (4.6 and later); OpenAI regional is +10%; Anthropic partner clouds (Bedrock, Vertex) have their own regional premiums. Not used today; leave a slot.
- Fast mode now exists on Anthropic (Fable 5.2, Opus 5.5, Opus 5 — 2× standard), OpenAI (2× standard) and Gemini (Priority, 1.8×). Only the Anthropic flavour is reachable from the Claude Code transcript.

**Tokenizer dimension — why the rate card isn't enough:**

Claude 4.7 and later (Opus 4.7 / 4.8 / 5 / 5.5, Sonnet 5 / 5.5, Haiku 5.5, Fable and Mythos 5.x) use a newer tokenizer that Anthropic says produces approximately **30% more tokens** for the same text vs Sonnet 4.6 and earlier (the exact increase depends on content). The pricing page does not enumerate which models are in the group; assigning the 5.x line to `claude-5` is our inference from "4.7 and later". Gemini and OpenAI tokenizers are different again, so cross-provider comparisons are per-provider approximations. This means:

- **Sonnet 4.6 → Sonnet 5 / 5.5:** rates drop 33% per MTok ($3 → $2), but tokens rise ~30%, so the _effective_ cost reduction is roughly **13%**, not 33%. (With the Sonnet 5 intro price now permanent, this is the steady state, not a temporary window.)
- **Sonnet 4.6 → Opus 4.7 / 4.8:** rates rise 1.67× per MTok, tokens rise ~30%, so _effective_ cost is **~2.17×**, not 1.67×.
- **Sonnet 4.6 → Opus 5.5:** $3 → $4 is 1.33×, ×1.3 tokens = **~1.73×** effective.
- Within the `claude-5` family the comparison is clean: Opus 4.7/4.8 vs Sonnet 5.5 is 2.5×, Opus 5.5 vs Sonnet 5.5 is 2×, Haiku 5.5 vs Sonnet 5.5 is 0.05× at ≤100K prompts.

Implication: rate-card swaps need an effective-cost adjustment when the tokenizer family changes. The dashboard's per-model rollup (proposed below) must call this out, or it will lie to anyone reasoning about model swaps across the 4.x/5.x boundary.

**Proposed path (when prioritized):**

- Add a `Model` column to `docs/AI_COST_LOG.md` (default `claude-sonnet-4-6` for backfill — current hardcoded basis).
- Move pricing out of `tools/capture-cost.js` (`RATES` const) and `tools/lib/compute-costs.js` into `plan-visualizer.config.json` under `costs.modelRates`. Use the full per-model rate object plus a `tokenizer` field:

  ```json
  "costs": {
    "defaultModel": "claude-sonnet-4-6",
    "modelRates": {
      "claude-fable-5-2":     {"provider":"anthropic","input":8.00,"cacheWrite5m":10.00,"cacheWrite1h":16.00,"cacheRead":0.20,"output":40.00,"tokenizer":"claude-5"},
      "claude-opus-5-5":      {"provider":"anthropic","input":4.00,"cacheWrite5m":5.00,"cacheWrite1h":8.00,"cacheRead":0.20,"output":20.00,"tokenizer":"claude-5"},
      "claude-opus-5-5-fast": {"provider":"anthropic","input":8.00,"output":40.00,"tokenizer":"claude-5"},
      "claude-opus-4-8":      {"provider":"anthropic","input":5.00,"cacheWrite5m":6.25,"cacheWrite1h":10.00,"cacheRead":0.50,"output":25.00,"tokenizer":"claude-5"},
      "claude-sonnet-5-5":    {"provider":"anthropic","input":2.00,"cacheWrite5m":2.50,"cacheWrite1h":4.00,"cacheRead":0.10,"output":10.00,"tokenizer":"claude-5"},
      "claude-sonnet-4-6":    {"provider":"anthropic","input":3.00,"cacheWrite5m":3.75,"cacheWrite1h":6.00,"cacheRead":0.30,"output":15.00,"tokenizer":"claude-4"},
      "claude-haiku-5-5":     {"provider":"anthropic","input":0.10,"cacheWrite5m":0.125,"cacheWrite1h":0.20,"cacheRead":0.01,"output":0.50,"tokenizer":"claude-5","longContext":{"overTokens":100000,"input":0.50,"cacheWrite5m":0.625,"cacheWrite1h":1.00,"cacheRead":0.05,"output":2.50}},
      "gpt-6.2-sol":          {"provider":"openai","input":2.00,"cacheRead":0.10,"output":10.00,"longContext":{"overTokens":272000,"input":4.00,"cacheRead":0.20,"output":15.00}},
      "gemini-4-carbon":      {"provider":"google","input":4.00,"cacheRead":0.20,"output":20.00}
    }
  }
  ```

  Both modules read from config; if `modelRates[modelId]` is missing, fall back to `defaultModel` and warn at `plan:lint` time.

- For mixed-model sessions (subagents on a different model), record the **primary** model in the column and capture the per-model breakdown in the per-turn JSONL from ENH-0006.
- Add a per-model rollup on the dashboard. Include a column for `tokenizer` so users see the 4.x↔5.x split at a glance, and an "effective-cost vs Sonnet 4.6 baseline" multiplier on each row that accounts for the tokenizer family.
- Fast mode detection: `capture-cost.js` reads `message.usage.service_tier` or equivalent flag from the transcript; if `fast`, look up the `<model>-fast` variant.

**Pre-work:**

- Audit the Stop hook payload to confirm the active model ID is reachable (it is — `message.model` in the transcript). Also confirm fast-mode flag location.
- Decide migration: re-cost historical rows at their actual model (risky — we don't know what they ran on) vs leave them stamped as `claude-sonnet-4-6` and start clean. Recommended: start clean. The pre-migration rows' tokenizer was `claude-4` and Sonnet-4.6-priced, so leaving them as-is is approximately correct.
- Decide cache-write granularity: store 5m / 1h separately in the rate config (as above) vs collapse to one `cacheWrite` field. Recommended: keep separate, since 1h cache will become relevant when ENH-0006 per-turn data shows long-lived prefix patterns.
- Decide schema additions: `batchInput`/`batchOutput` and `inferenceGeoUsMultiplier` slots in config now, populated when needed. Costs nothing today, future-proofs the table.

**Cross-references:**

- **ENH-0005 (cache-hit ratio):** Cache discipline matters disproportionately more on Opus tiers — an Opus 4.7 cache hit costs $0.50/MTok, but the corresponding _miss_ costs $5.00/MTok (10× difference, same as the cache-multiplier definition). Cache-hit % tile becomes a stronger optimisation signal as the model mix shifts toward Opus.
- **ENH-0006 (per-turn JSONL):** Per-turn model attribution is the prerequisite for accurate cost rollups when a session uses multiple models (e.g. Opus main + Haiku subagents).
- **ENH-0010 (subagent attribution):** Subagent rows in the JSONL must carry their own model ID, since they often run on a different tier than the parent.

**Reference:** Session telemetry conversation (2026-06-05). Pricing re-verified for all three providers on 2026-12-04 (Session 67 follow-up) against the official Anthropic, OpenAI and Gemini pricing pages; the 2026-06-30 Anthropic-only table is superseded. Supersedes earlier placeholder rates in this ENH that incorrectly quoted Opus 4.1 prices ($15 input / $75 output) for Opus 4.7.

---

## ENH-0008 — Cost trend chart + cost-per-unit-of-work metric

**Surface:** Dashboard (Costs tab) + `tools/lib/compute-costs.js`
**Status:** In Progress (US-0288, US-0290, US-0291 Done 2026-12-08; US-0289 open until `tools/backfill-donedate.js --write` is run, Session 67)
**Epic:** EPIC-0051
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
Risk has a trend chart (EPIC-0010); cost does not. There is no way to eyeball "are sessions getting more expensive per story-point?" — the core question for cost optimization. We have the inputs (per-story cost via branch join, per-story t-shirt size) but no derived `$ / story-point` or `$ / AC` metric and no chart.

**Impact if unaddressed:**

- Cost regressions from prompt/hook/model changes blend into noise. We notice only when monthly totals jump.
- No quantitative basis to defend optimization work — "did caching the agent prompt actually help?" remains anecdotal.
- Velocity vs cost cannot be reasoned about together.

**Proposed path (when prioritized):**

- In `compute-costs.js`, derive per-story `costPerPoint = directBranchCost / points` for Done stories with a `Completed:` date, excluding `-est` rows and shared-branch stories (see `docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md`). Note: the config has no points mapping today (only `tshirtHours`); the design adds one shared `tools/lib/tshirt.js` with a `costs.tshirtPoints` override.
- Add a rolling chart on the Costs tab: per-week median `$/point` with min/max band.
- Add a per-epic table column: `Avg $/point` and `Trend` arrow vs prior epic.
- Optional: split AI cost vs human cost on the same chart to show the AI/human cost ratio.

**Pre-work:**

- Decide handling for stories with no cost rows (skip vs flag).
- Decide week boundary (ISO week vs sprint cadence — if sprints exist in config).
- Validate the t-shirt → point mapping is centralised and not duplicated across modules.

**Reference:** Session telemetry conversation (2026-06-05).

---

## ENH-0009 — Token/cost budget alert thresholds

**Surface:** Budget tile (`tools/lib/budget.js`, `tools/lib/render-tabs.js`) + optional Stop-hook warning
**Status:** Backlog
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
The budget tile shows Total / Spent / Remaining but only post-hoc. There is no alerting threshold (e.g. ≥80% spent, ≥95% spent), no projection (`at current burn rate, budget exhausted in N days`), and no per-session warning when a single session crosses a configured cost ceiling.

**Impact if unaddressed:**

- Budget overruns are discovered after the fact — no warning while there is still room to course-correct.
- Outlier sessions (e.g. a runaway agent loop that burns $10 in one turn) are not flagged.
- Stakeholders cannot set "soft caps" that nudge behaviour without hard-stopping work.

**Proposed path (when prioritized):**

- Extend `plan-visualizer.config.json → costs` with `thresholds: {warn: 0.8, critical: 0.95}` and `perSessionWarnUSD: 5.0`.
- `budget.js` returns `{spent, remaining, percentUsed, level: 'ok'|'warn'|'critical', projectedExhaustionDate}` using a 7-day burn-rate average.
- Render-tabs colours the tile and adds a one-line callout when `level !== 'ok'`.
- `capture-cost.js` writes a one-line stderr warning when a session row crosses `perSessionWarnUSD`. Optional: append a `⚠` marker to the row.
- Optional escalation hook: when `level === 'critical'`, surface on every tab header, not just Costs.

**Pre-work:**

- Decide burn-rate window (7d default vs configurable).
- Decide whether alerts also fire in CI (PR comment when the branch's cumulative cost crosses a per-story threshold).

**Reference:** Session telemetry conversation (2026-06-05).

---

## ENH-0010 — Subagent / workflow cost attribution

**Surface:** AI cost capture (`tools/capture-cost.js`) + per-turn ledger (depends on ENH-0006)
**Status:** Backlog
**Origin:** Session telemetry review (2026-06-05)

**Opportunity:**
Agent-tool calls and `Workflow` fan-outs run subagents whose token usage is billed to the parent session row with no breakdown. A 10-agent workflow shows as one row of "expensive session" — we cannot see which subagent burned the budget or whether parallelism is paying off.

**Impact if unaddressed:**

- Cannot quantify ROI of multi-agent orchestration. "Was that workflow worth it?" stays unanswerable.
- Pathological subagents (one finder out of N that loops) hide inside the aggregate.
- Decisions like "swap this subagent to Haiku" lack data.

**Proposed path (when prioritized):**

- **Depends on ENH-0006** (per-turn JSONL) and **ENH-0007** (model dimension) — both are prerequisites.
- In the per-turn schema, add `parentTurnIndex` and `agentLabel` so subagent turns can be rolled up under the parent.
- In `capture-cost.js`, detect subagent invocations via `Agent` / `Workflow` tool-use blocks in the transcript and tag the produced turns with the agent label + model.
- Dashboard view: collapse-by-default tree where a parent session expands into its subagent contributions (label · model · tokens · cost · wall-clock).
- Add a "workflow efficiency" metric: `parallelWallClock / serialWallClock` to show fan-out savings.

**Pre-work:**

- Sample transcripts of a real `Workflow` run to confirm subagent turns are distinguishable in the JSONL (they are — subagent SDK turns carry their own session IDs).
- Decide whether subagent rows appear in the markdown ledger (probably not — too noisy; keep them in JSONL only).
- Coordinate with ENH-0006 schema design to avoid two passes at the per-turn format.

**Reference:** Session telemetry conversation (2026-06-05).

---

## ENH-0011 — Richer BUG schema (root cause, fix, verification, detection)

**Surface:** Bug schema in `AGENTS.md` §9 + parser `tools/lib/parse-bugs.js` + SQLite migration
**Status:** Backlog
**Origin:** Session telemetry / process review (2026-06-29)

**Opportunity:**
The current `BUG-XXXX` schema captures `Severity`, `Steps to Reproduce`, `Expected`, `Actual`, `Status`, `Fix Branch`, `Lesson Encoded`, `Related Story`, `Related Task` — but does not have structured fields for **Root Cause**, **Fix**, **Verification**, **Detected** (when/by-whom/how — user / CI / test / audit), or **Affected Version**. These details exist today only as prose inside bug entries, which means they are unsearchable, not indexed in SQLite, and not parseable for downstream views (audit reports, regression analysis, lesson generation).

**Impact if unaddressed:**

- "How was this bug detected?" cannot be answered across the corpus — we cannot tell whether CI catches most defects, whether users report most, or whether they slip in via audit. Tuning the test pipeline is guesswork.
- Root-cause clusters are invisible. We cannot answer "how many bugs were string-encoding issues?" without re-reading every entry.
- Fix descriptions and verification evidence are not tied to the bug record. Reviewers must hunt through PRs, commits, and progress.md to reconstruct what was actually done.
- The downstream `buildIssueBody` (see ENH-0012) cannot emit a complete defect record because the source schema is incomplete.
- LESSON generation today is manual (`Lesson Encoded: Yes` is a Boolean with a prose link). With structured root cause + fix fields, an agent could draft the LESSON automatically.

**Proposed path (when prioritized):**

- Extend the `BUG-XXXX` template in `AGENTS.md` §9 with:
  - `Detected: <date> by <source: user|CI|test|audit|review> (<context, e.g. PR #1142, TC-0541>)`
  - `Affected Version: <semver or commit SHA>`
  - `Root Cause:` (free prose, single field)
  - `Fix:` (free prose + commit/PR link)
  - `Verification:` (bulleted list — TCs run, CI status, manual steps)
  - Promote `Lesson Encoded` to reference `L-XXXX` directly when applicable (`Lesson Encoded: L-0091` instead of `Yes — see docs/LESSONS.md`).
- Update `tools/lib/parse-bugs.js` regex blocks to capture the new fields. Treat all new fields as optional during migration (only `Detected` and `Root Cause` become required for new bugs once the schema is rolled out).
- Add a SQLite migration (`005_bug_schema_v2.sql`) widening the `bugs` table with the new columns. Reuse the `createTryInsert` helper / `WarningsChannel` pattern (ENH-0003 precedent) so legacy bugs missing the fields surface as `warn` not `error`.
- Add a backfill script that walks `docs/BUGS.md`, infers `Root Cause` and `Fix` from existing prose where possible, flags the rest for manual fill.
- Add a `plan:lint` rule: warn if any new bug created post-migration is missing `Detected` / `Root Cause` / `Fix` / `Verification`.

**Pre-work:**

- Audit `docs/BUGS.md` to estimate how many of the existing ~260 bugs have inferrable root cause/fix in the prose (cheap LLM pass over a sample of 20).
- Decide whether `Detection Source` is a free string or a closed enum (closed enum gives better aggregation; free string is friendlier for edge cases).
- Confirm `WarningsChannel` rollout pattern works for missing-field warnings as well as CHECK violations.

**Dependencies:** None hard. ENH-0012 (richer GitHub issue body) consumes the new fields, so shipping ENH-0011 first unlocks it.

**Reference:** Session conversation 2026-06-29 (GitHub issue body comparison).

---

## ENH-0012 — Richer GitHub Issue bodies for bugs and stories

**Surface:** `tools/lib/github-client.js` (`buildIssueBody`), `tools/sync-github.js` (story-body inline at line ~170)
**Status:** Backlog
**Origin:** Session telemetry / process review (2026-06-29)

**Opportunity:**
The current GitHub issue body is thin:

- **Bug issues** emit only severity, status, Steps to Reproduce, Expected, Actual.
- **Story issues** emit only priority, status, description — the AC list, DOR, DOD, Estimate, Dependencies, Branch, Related Enhancement, and linked Test Cases are all dropped.

This makes GitHub Issues pointers back to the markdown source of truth rather than stand-alone records. Reviewers, stakeholders, and external contributors cannot understand a bug or story from the issue alone — they must clone the repo and read `docs/BUGS.md` or `docs/RELEASE_PLAN.md`.

**Impact if unaddressed:**

- External contributors (or stakeholders who don't read the repo) get an incomplete defect picture. Bug triage on GitHub is harder than it needs to be.
- Story ACs cannot be checked off in the GitHub UI because they don't exist on the issue. Reviewers track AC completion in markdown only.
- Lesson Encoded and Related Story (BUG → US back-link) never appear on the issue, so the "this bug came from US-0246" causal chain is invisible to GitHub watchers.
- Once ENH-0011 ships, the richer schema is wasted unless the issue body surfaces the new fields.

**Proposed path (when prioritized):**

- Split `buildIssueBody(entry)` in `tools/lib/github-client.js` into `buildBugBody(bug)` and `buildStoryBody(story)`. Move the story-body string in `tools/sync-github.js` line ~170 into `buildStoryBody`.
- **Bug body template** (depends on ENH-0011 fields):

  ```markdown
  **BUG-XXXX** — <severity> | <status>
  Detected: <date> by <source> (<context>)
  Affected: <version/commit>
  Related Story: US-XXXX · Related Task: TASK-XXXX

  ### Symptoms (Actual) / Expected / Steps to Reproduce

  ### Root Cause / Fix / Verification

  ### Lesson Encoded
  ```

- **Story body template** — render AC list as GitHub checkbox markdown so reviewers can tick boxes in the GitHub UI:

  ```markdown
  **US-XXXX** — <priority> | <status> · Epic: EPIC-XXXX · Estimate: <T-shirt>
  Branch: <feature/...> · Dependencies: <list> · Related Enhancement: ENH-XXXX

  ### Story / Acceptance Criteria (checkboxes) / Test Cases / DOD
  ```

- Decide round-trip semantics for AC checkboxes:
  - **One-way (markdown → GitHub)** — easy, ships immediately, GitHub ticks are cosmetic.
  - **Two-way (GitHub ticks → markdown)** — requires a webhook or poller; high value but a separate design problem. Defer to a follow-up story if not in scope.
- Update `tests/unit/github-client.test.js` (create if missing) with snapshot tests for both body templates.
- Add a CI check that re-renders all existing issue bodies in dry-run mode and reports diffs, so the migration is auditable before the next sync run pushes to GitHub.

**Pre-work:**

- Audit existing issues on `ksyed0/PlanVisualizer` to confirm sync currently overwrites bodies on update (it does — `sync-github.js` PATCH path). Confirm there is no manual issue-body content that would be clobbered.
- Decide whether `_Synced by PlanVisualizer_` footer should include a timestamp and source commit SHA so reviewers can tell which dashboard build produced the body.
- Decide one-way vs two-way AC sync (see above) and either include in scope or split out.

**Dependencies:** ENH-0011 (richer BUG schema). The bug-body template references fields the parser doesn't capture yet — shipping ENH-0012 before ENH-0011 would surface only the existing fields with the new layout (still valuable but partial).

**Reference:** Session conversation 2026-06-29 (`buildIssueBody` audit at `tools/lib/github-client.js:43`).

---

## ENH-0013 — OpenTelemetry adoption (three-level rollout)

**Surface:** AI cost telemetry pipeline + agentic orchestrator (`tools/capture-cost.js`, `tools/agent-lifecycle.js`, dashboard cost tab)
**Status:** Backlog
**Origin:** Session 66 telemetry conversation (2026-06-29)

**Opportunity:**
The project today runs a DIY telemetry stack — a Stop hook parses transcripts, a markdown ledger stores rows, custom JS recomputes costs, the dashboard renders. OpenTelemetry (OTel) offers a vendor-neutral observability standard with three signal types — traces, metrics, logs — and Claude Code itself already speaks the protocol via `CLAUDE_CODE_ENABLE_TELEMETRY=1` + `OTEL_*` env vars. Adoption could replace bespoke layers with industry-standard ones and unlock GenAI semantic conventions (`gen_ai.usage.input_tokens`, `gen_ai.request.model`, etc.) for free integration with Honeycomb / Datadog / Grafana / Phoenix / Langfuse.

**Impact if unaddressed:**

- Per-turn / per-tool / per-subagent attribution (ENH-0006 / ENH-0010) remains DIY work. OTel solves the parent-child span model natively — distributed tracing is exactly what subagent attribution needs.
- Cannot easily share cost telemetry with stakeholders who don't read markdown. No multi-developer central view.
- Adding alerts (ENH-0009) and trend charts (ENH-0008) requires bespoke code in `tools/lib/budget.js`; OTel Collectors handle thresholds and aggregations natively.
- Mispriced multi-model sessions (ENH-0007) — OTel GenAI conventions already standardise `gen_ai.request.model`, so once instrumented the model dimension drops in automatically.

**Proposed path (when prioritized) — three independently shippable levels:**

- **Level 1 (~30 min):** Turn on Claude Code's built-in OTel exporter. Add `CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_METRICS_EXPORTER=otlp`, `OTEL_LOGS_EXPORTER=otlp`, `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317` to env / `.claude/settings.json`. Run a local `otelcol` Collector that writes to JSON-file. Existing markdown ledger keeps running alongside — OTel is read-only verification at this stage. Wins: ENH-0006 / ENH-0007 partially solved for free. Trade-off: long-running local process.
- **Level 2:** Replace transcript-walking in `capture-cost.js` with Collector → SQLite pipeline. Markdown ledger becomes a projection of the DB rather than the source of truth. Wins: ENH-0006 fully solved; per-tool attribution via span attributes; cache-hit ratio (ENH-0005) is a one-line metric pipeline. Trade-off: `[est]` backfill convention moves into a SQL seed file; some workflow loss.
- **Level 3:** Instrument the orchestrator itself. Replace `tools/agent-lifecycle.js` start/done/blocked events with real OTel spans wrapping each BLAST phase. `cycles[]` in `sdlc-status.json` becomes a derived view of trace data. Wins: full subagent attribution (ENH-0010) via native span nesting; flamegraph view of any cycle. Trade-off: 2-3 story refactor of the orchestrator state machine.

**Pre-work:**

- Sample Claude Code's current OTel output against the GenAI semantic-convention spec to confirm `gen_ai.*` attributes are emitted (and identify gaps that would need extending the SDK or wrapping in a custom Collector processor).
- Decide which Collector exporter backend to standardise on at Level 1 (JSON-file for the experiment; longer-term TBD — Prometheus + Grafana for self-hosted, Honeycomb / Phoenix for SaaS).
- Confirm Claude Code's exporter emits subagent spans (likely incomplete today — would inform Level 3 effort).

**Dependencies:** None to start. Level 1 unblocks ENH-0005, ENH-0006, ENH-0007, ENH-0008, ENH-0009, ENH-0010 by giving them a richer source than the markdown ledger.

**Reference:** Session 66 conversation (2026-06-29).

---

## ENH-0014 — Graph-based retrieval (`graphify`-style) for cost reduction

**Surface:** Agent prompts + `tools/lib/repository/` indexers + `CLAUDE.md` project rules
**Status:** Backlog
**Origin:** Session 66 telemetry conversation (2026-06-29)

**Opportunity:**
Every time the agent reads a 2000-line file to find one symbol, prefill burns ~6k input tokens unnecessarily. A code graph (symbol → file:line, callers, callees, imports) lets the agent fetch just the relevant slice — typically 50–300 lines. On long sessions this compounds: cache hits get larger and more stable. The `claude-mem:smart-explore` skill (tree-sitter AST search) and the project's SQLite repository pattern (`tools/lib/repository/`) already provide ~80% of the infrastructure — this ENH is about wiring them in by default.

**Impact if unaddressed:**

- Token spend stays inflated by whole-file reads when symbol-scoped reads would suffice.
- Cache-hit ratio (ENH-0005) measurement is meaningful only if there is something to optimise — without retrieval-side levers, the metric becomes a passive number rather than a feedback signal.
- Refactor confidence (e.g. "find every caller of `parseReleasePlan` before changing it") costs a full-tree grep (~3k tokens) when a graph lookup would cost ~600 tokens.

**Proposed path (when prioritized) — three layers, smallest first:**

- **Layer 1 (zero new code):** Add a `CLAUDE.md` project rule — "For any file >300 lines, use `claude-mem:smart-explore` (outline first) before `Read`. Read full only when modifying or when the outline is insufficient." Expected ~30–50% input-token reduction on exploratory sessions. Trade-off: one extra tool call per file; worth it past ~300 lines, not below.
- **Layer 2:** Symbol index in SQLite (`tools/lib/repository/migrations/005_symbols.sql`). New table `symbols(name, kind, file, start_line, end_line, signature)`; indexer walks `tools/**/*.js` with tree-sitter at `plan:index` time. New CLI `tools/lookup-symbol.js <name>` emits `file:line-line`. Cost win: "Read budget.js to find `computeBudget`" (200 lines) becomes "lookup `computeBudget` → Read budget.js:42-78" (~36 lines). Trade-off: index drift mitigated by a dirty-flag Stop hook that triggers reindex next session.
- **Layer 3:** Reference graph as a separate table `symbol_refs(from_symbol, to_symbol, file, line)`. Populated by the same indexer. Unlocks caller/callee queries without full-tree grep. Trade-off: tree-sitter is not type-aware; dynamic dispatch and string-based requires will be missed. Acceptable for a markdown-parsing toolchain.

**Pre-work:**

- Measure baseline `inputTokens / turn` on a sample of 5 recent sessions (depends on ENH-0006 per-turn JSONL for accurate numbers).
- A/B Layer 1 with a one-week rule-on / rule-off comparison once ENH-0006 is in place.
- Confirm `claude-mem:smart-explore` handles all source-file types in this repo (JS, MD, SQL, JSON).

**Dependencies:** Layer 1 ships without dependencies. Measurability of impact depends on ENH-0006 (per-turn JSONL) — without it, A/B comparisons are anecdotal. ENH-0005 (cache-hit ratio tile) provides the visible feedback signal.

**Reference:** Session 66 conversation (2026-06-29).

---

## ENH-0015 — Per-session trace viewer (`tools/render-session-trace.js`)

**Surface:** New tool `tools/render-session-trace.js` + new dashboard tab / link from cost-log rows
**Status:** Backlog
**Origin:** Session 66 telemetry conversation (2026-06-29)

**Opportunity:**
Today there is no way to see "what did this session actually do, and where did the time / tokens go?" The cycle lap-strip (US-0133) visualises phase-level durations at the project rollup, but a single Claude Code session — with its tree of tool calls, agent invocations, and subagent fan-outs — is opaque. The transcript JSONL (`~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl`) already contains timestamps on every message and `tool_use` block; pairing them with `tool_result` blocks by `id` yields durations directly. A self-contained HTML flamegraph would close the visibility gap without new infrastructure.

**Impact if unaddressed:**

- "Where did that 2-hour session burn the time?" stays unanswerable. Debugging long sessions or pathological agent loops requires reading the raw JSONL by hand.
- Subagent attribution (ENH-0010) is hard to design without first being able to _see_ the parent-child relationships in a real session.
- Cost-optimisation hypotheses (graphify Layer 1 from ENH-0014, batched Reads, agent-vs-direct-tool tradeoffs) cannot be visually validated.

**Proposed path (when prioritized):**

- Build `tools/render-session-trace.js` (~150 lines):
  1. Read the transcript JSONL by session ID (or path).
  2. Walk turns; pair `tool_use` with `tool_result` by `id`; compute durations.
  3. For `Agent` / `Workflow` tool calls, recursively read the child session's JSONL (each subagent has its own JSONL under the same `projects/` dir) and nest its turns inside the parent's span.
  4. Emit `docs/traces/<sessionId>.html` — a self-contained Gantt / flamegraph using either [d3-flame-graph](https://github.com/spiermar/d3-flame-graph) or the hand-rolled SVG pattern already used in the lap-strip at `tools/generate-dashboard.js:3677`.
- Wire a "Trace" link onto each cost-log row in the dashboard that opens the matching HTML file.
- Add a metric toggle (top-right of the trace view): duration · tokens · cost. Same data, different bar lengths.
- Optional: collapse-by-default tree where the main session row expands to show its subagent contributions (label · model · tokens · cost · wall-clock).

**Pre-work:**

- Inspect a real `Workflow` session transcript to confirm subagent JSONLs are linked by `tool_use_id` in a stable way.
- Decide depth cap for the recursive subagent walk (recommend 2 — sum deeper agents into "deeper agents").
- Decide where the generated HTML lives — committed under `docs/traces/` (full history, repo growth) vs untracked under `.tmp/traces/` (local-only, regeneratable on demand).

**Dependencies:** None hard. Output is richer when ENH-0006 (per-turn JSONL) is in place — the transcript walk would be replaced by direct JSONL reads, eliminating the recursive subagent walk. ENH-0013 Level 1 (OTel) would also obsolete this tool in favour of Jaeger UI; this ENH stays useful for users who don't want a Collector running.

**Reference:** Session 66 conversation (2026-06-29).

## ENH-0016 — Rate-table currency check + guided refresh

**Surface:** `tools/lib/pricing.js`, `tools/lib/default-rates.json`, `plan:lint` / session startup, agent workflow (CLAUDE.md / AGENTS.md)
**Status:** Done (EPIC-0052). Phase 1 (US-0295) and Phase 2 (US-0296) shipped
**Epic:** EPIC-0052
**Spec:** `docs/superpowers/specs/2026-12-08-enh-0016-rate-currency-design.md` supersedes this entry where they differ (see its "Changes from the entry" section).
**Origin:** User request, Session 67 (2026-12-07), during ENH-0007 implementation

**Opportunity:**
ENH-0007 ships a rate table (`default-rates.json`) that prices every ledger row. Provider prices and model names change often (new models, price cuts, retired models). A stale table silently misprices new sessions — costs look precise but are wrong, and unknown new model ids fall back to Sonnet rates. Today nothing tells anyone how old the table is.

**Desired behaviour (from the user):**

1. **Currency check.** Each model entry records when its rates were last verified. If a model's rates are older than **30 days**, the agent asks the user whether to refresh the table.
2. **Guided refresh.** If the user agrees, the agent goes out to the internet (provider pricing pages), finds the latest model names and rates, and updates the table.
3. **History preserved.** Ledger costs are fixed when a row is written and are never re-priced by a refresh. A changed rate closes the current entry (`validUntil` = D-1) and appends a new one (`validFrom` = D), as a **new dated entry** (already supported by `pricing.js` via `Rate[]`). D is the provider's announced effective date, or the fetch date with a `_note` when none is given; never back-date without the user's explicit confirmation. Models are never deleted. A user-confirmed retirement sets `deprecatesOn` only, so re-ingest of old sessions still prices correctly.

**Why history matters (design-review correction):** the earlier premise that keeping old rates protects past costs was wrong, since rows are priced once when written (`ingest-usage.js` then `appendRows`) and read back from the ledger column (`parse-cost-log.js`, summed in `compute-costs.js`). Old models and rates are kept for three real reasons: lint's unknown-model count, the Costs-tab multiplier (shows "–" for an unknown model), and re-ingest of old sessions, which prices by the record's own date (`pricing.js`). A refresh does not fix rows already priced as `fallback` (re-ingest only appends when token totals grow); re-pricing them is out of scope and would be a separate ENH, matching the spec's "never re-costed".

**Target:** refresh edits `tools/lib/default-rates.json` in this repo through a PR. Consumer projects get rate changes by upgrading. Refresh never touches `costs.modelRates` (overrides replace a model's whole value, dated history included).

**Proposed path (when prioritized):**

- Data: `verifiedAt` (YYYY-MM-DD) lives on each Rate entry, and staleness is judged by the entry valid today. Seed values are absent (counts as stale from day 0), because the current table was transcribed from ENHANCEMENTS.md rather than verified against provider pages (see `_comment` in `default-rates.json`). A table-level `ratesVerifiedAt` is used for display only. Future-dated entries already present are never closed or overwritten. `loadRates` exposes it; staleness threshold `costs.ratesMaxAgeDays` (default 30) in config + `migrate-config`.
- Check: `tools/lib/rates-currency.js` — `staleModels(rates, now, maxAgeDays, usedIds) -> [{ id, verifiedAt, ageDays }]`, measured from the `verifiedAt` of the entry valid today, with `now` injected so tests and CI are deterministic. Surfaced (a) as a `rates-stale` entry registered as a WARNING in RULES (`validation.js`; an unregistered code falls to REPORT and only the first 20 reports print), never setting the exit code, and (b) in the Costs-tab caption, which shows the oldest `verifiedAt` among in-use models. Only models used in the last 30 ledger days trigger the prompt; others are listed but don't nag. Ids overridden in `costs.modelRates` are reported as "overridden (user-managed)", never nag, and are never refreshed. `npm run rates:check` runs the check.
- Ask: a documented agent protocol (CLAUDE.md Session Startup + AGENTS.md) — add `npm run rates:check` to AGENTS.md Protocol 0, with CLAUDE.md Mandatory Session Startup pointing to it. When it reports stale rates, ask the user once per session (the agent's own in-conversation state; no stored snooze, and a persistent snooze, if ever added, goes in a gitignored local file); do not fetch without a yes.
- Refresh (on yes): a skill/protocol (`docs/RATE_REFRESH.md`) that fetches the official pricing pages (Anthropic, OpenAI, Google), extracts model ids and USD/MTok rates, and applies them through a small deterministic script (`tools/refresh-rates.js --check / --diff / --apply <proposal.json>`) so edits are reviewable: dry-run diff first, user confirms, script (1) appends dated entries for changed rates (closing the previous entry at `validUntil` = D-1 and opening the new one at `validFrom` = D, carrying forward every non-rate key: `provider`, `tokenizer`, `longContext`, `deprecatesOn`, `_note`), (2) adds new models, (3) lists models absent from the fetched pages in the diff as "not found"; they get `deprecatesOn` only when the user confirms each one (absence alone never retires a model, since one bad parse would retire everything not extracted; never set `validUntil` on a retired model, and `FALLBACK_DEFAULT_MODEL` is never deleted, renamed or retired; it is stamped and changed like any other model), (4) stamps `verifiedAt` on every confirmed entry, (5) records sources + fetch date in a `_sources` note. The script never deletes entries and never rewrites past `validFrom` ranges.
- Safety: refreshed values are only ever proposed from fetched official pages and shown to the user as a diff; unverifiable values keep a `_note` (as ENH-0007 does for inferred rates: re-stamping `verifiedAt` must not promote "inferred" or "id unverified" entries to verified unless the page publishes the value); tokenizer family (`tokenizer`) for new models is asked, not guessed. Agent output is limited to a `proposal.json` with a source URL for each value. The script validates the whole proposal before writing anything, then writes atomically (temp file + rename). Applying the same proposal twice changes nothing. Offline or rate-limited: report "could not refresh" and change nothing. No network in CI or tests. Sources are limited to an allow-list of the official Anthropic, OpenAI and Google pricing pages; fetched text never chooses files, commands or ids, and ids are checked against per-provider prefix allow-lists. Values are per MTok: reject per-1K values by bounds, map cached input to `cacheRead` and cache writes to 5m/1h (OpenAI and Gemini writes = 0), check Anthropic ratios (`cacheWrite5m` about 1.25x input, `cacheWrite1h` about 2x input), and flag any change above 5x for the user. A renamed id is a new key plus `deprecatesOn` on the old one (alias maps deferred). **Out of scope:** `serviceTierMultipliers` (no source page), any new tokenizer family (needs a code change in `compute-costs.js`; the apply script rejects a `tokenizer` value not in the resolved factors), and a `dataResidency` key (do not invent one).

**Acceptance criteria (from Opus design review):**

- After apply, every model's entries cover all dates from the first `validFrom` onward with no gaps and no overlaps, checked by a validator in both `plan:lint` and the apply script.
- Every non-rate key (`provider`, `tokenizer`, `longContext`, `deprecatesOn`) is carried into the new entry.
- A `_note` marking an inferred value is kept unless the proposal cites a published value.
- An unknown tokenizer, a value out of bounds, or an id not on the allow-list rejects the whole proposal, and no file changes.
- Applying the same proposal twice changes no bytes.
- `rates-stale` prints at WARNING tier and `plan:lint` still exits 0.
- Overridden ids are reported as overridden and never prompt the user.
- A test shows a refresh does not change the cost of any ledger row already written.

**Phasing:** Build first (MVP): per-entry `verifiedAt`; `rates-currency.js`; the lint warning and Costs caption; `refresh-rates.js --check / --diff / --apply`. MVP tests all run from fixtures with no network: contiguity, carry-forward of non-rate keys, override skip, idempotence, rejecting an unknown tokenizer, rejecting bad units, the future-dated-entry case, and full-file rollback. Defer: HTML scrapers and golden page fixtures (the agent extracts under a protocol in `docs/RATE_REFRESH.md`), alias maps, snooze state, and a re-price-fallback-rows tool (separate ENH).

**Pre-work / open questions:**

- Whether the check also runs outside an agent session (e.g. in CI as a warning only) — recommend lint warning only, no network in CI.
- Behaviour for models whose rates are unchanged on refresh (just bump `verifiedAt`).
- Per-entry `verifiedAt` is decided (see Data); a table-level date is display-only.
- Interaction with `costs.modelRates` user overrides: resolved. Overrides always win, are reported as user-managed, and are never touched or nagged about.

**Dependencies:** ENH-0007 (pricing module with dated `Rate[]` entries) — P1 merged is sufficient.

**Reference:** Session 67 conversation (2026-12-07); `docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md` (Pending verification list).
