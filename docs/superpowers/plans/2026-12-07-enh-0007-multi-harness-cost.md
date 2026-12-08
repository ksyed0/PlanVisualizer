# ENH-0007 Multi-model, Multi-harness Cost Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Price every AI session by its real model and ingest usage from any coding harness into the cost ledger, with honest "unverified / approximate" labelling.

**Architecture:** A canonical `UsageRecord` (one per API request) is priced by a single `tools/lib/pricing.js` driven by `default-rates.json` plus `costs.modelRates`, aggregated to one ledger row per (session, model). Harness adapters under `tools/lib/usage-adapters/` produce records; the existing Claude Stop hook becomes a thin wrapper; `cost:ingest` and `cost:record` add other harnesses. Delivered in four phases, each shippable alone.

**Tech Stack:** Node (CommonJS), Jest, Prettier, markdown ledger. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md` (approved 2026-12-07; read it alongside this plan).

## Global Constraints

- No new runtime dependencies; adapters read files only and never write to the repo.
- Ledger `docs/AI_COST_LOG.md` is append-only; legacy 7-column rows stay valid; new rows are 11 columns (`... | Cost USD | Model | Provider | Harness | Cost Source |`); 8–10 columns is malformed.
- `Input Tokens` keeps its legacy meaning (input + cache-write); ENH-0005 cache-hit tile must not change.
- Claude Code session IDs stay un-namespaced; other harnesses use `<harness>:<native id>`.
- Cost source values: `computed`, `computed-unverified`, `computed-approx`, `fallback`, `unmeasured`, `legacy`, `estimated`.
- Dedupe key is (sessionId, model); winner = greatest total tokens (ties: latest); a measured row is never displaced by an unmeasured one.
- Adapter failure never fails `generate-plan.js`; unverified adapters are opt-in via `costs.adapters` and `verified: false`.
- Coverage ≥80% on new modules; before every commit: `npm run lint`, `npm run format:check`, `npm run plan:lint`, `npm run check:ids`, full jest. In `.claude/worktrees`, run jest with the BUG-0265 override config and `--rootDir "$(pwd)"` (see `docs/BUGS.md` BUG-0265).
- Branch `feature/US-XXXX-short-name` → PR to `develop`; commit format `[TYPE] US-XXXX | TASK-XXXX: description`; end commit messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- IDs: EPIC-0050; US-0274…US-0287; TASK-0071…TASK-0078 (verification tasks). Plan-task TASK IDs and AC/TC IDs are allocated in Task 0 from `docs/ID_REGISTRY.md`.

## Review Focus

Failure modes the spec implies but no obvious task test covers (each is pinned in the owning task):

1. A transcript message with no `message.model` (older transcripts): must fall back to `costs.defaultModel` with `source: 'fallback'`, not crash or price at 0 (Task 4).
2. Mixed 7- and 11-column rows, and a model cell containing spaces/parentheses (`unknown (legacy)`) in one table (Task 2).
3. A session whose transcript is missing or unreadable: one `unmeasured` $0 row that never displaces an earlier measured row (Tasks 2, 5).
4. Config with no `costs` block at all (every existing install): defaults apply and nothing throws (Task 1).
5. Token values that are negative, NaN or non-integer from an adapter: record becomes `measured: false`, never a negative or NaN cost (Task 1).

---

## Phase 1 — Pricing core and ledger schema

### Task 0: Register the epic, stories and tasks

**Files:** Modify `docs/RELEASE_PLAN.md`, `docs/ID_REGISTRY.md`, `docs/ENHANCEMENTS.md` (ENH-0007 → `Status: In Progress`, link epic).

**Interfaces:** Produces the ID map every later commit message uses.

- [ ] **Step 1:** Add `EPIC-0050: Multi-model, multi-harness cost capture` and stories: US-0274 pricing module; US-0275 ledger schema + parser + writer; US-0276 Claude adapter + capture-cost refactor (P1); US-0277 rollups + tokenizer multiplier; US-0278 Costs tab + badges (P2); US-0279 adapter registry, repo filter, stubs, `cost:record`; US-0280 `cost:ingest` + `costs.adapters` + docs (P3); US-0281 Pi; US-0282 Codex; US-0283 OpenCode; US-0284 Grok Build; US-0285 Factory Droid; US-0286 OTLP-file + Gemini profile; US-0287 verify unverified adapters (P4+), with TASK-0071…TASK-0078 = the eight Pending verification tasks in the spec. Each story gets ACs copied from the matching spec ACs, with AC IDs allocated from the registry.
- [ ] **Step 2:** Allocate one TASK ID per plan task below (Tasks 1–16) and record the table in the epic's description. Update `docs/ID_REGISTRY.md` immediately.
- [ ] **Step 3:** Run `npm run check:ids && npm run plan:lint` — Expected: clean. Commit `[docs] EPIC-0050 | …: register ENH-0007 epic`.

### Task 1: Pricing module (US-0274)

**Files:** Create `tools/lib/pricing.js`, `tools/lib/default-rates.json`, `tests/unit/pricing.test.js`.

**Interfaces — Produces:**

- `loadRates(config) -> { models: Record<string, Rate>, defaultModel: string, serviceTierMultipliers: {fast:number,batch:number} }` — merges `default-rates.json` with `config.costs.modelRates` (config wins per model ID, new IDs added); tolerates missing `config.costs`; `defaultModel` defaults to `claude-sonnet-4-6`.
- `Rate = { provider, input, cacheWrite5m, cacheWrite1h, cacheRead, output, tokenizer, longContext?: { overTokens, input, cacheWrite5m?, cacheWrite1h?, cacheRead, output }, validFrom?, validUntil?, deprecatesOn? }` — USD per 1M tokens.
- `priceRecord(record: UsageRecord, config, opts?: { verified?: boolean }) -> { costUsd: number, source: string }`. Per-request pricing only.
- `priceRecords(records: UsageRecord[], config, opts?) -> AggregatedRow[]` where `AggregatedRow = { sessionId, model, provider, harness, date, branch, tokens: {input, cacheWrite5m, cacheWrite1h, cacheRead, output}, costUsd, source }`, one per (sessionId, model); `source` is the least-trusted source among its records (order: unmeasured > fallback > computed-approx > computed-unverified > computed).

- [ ] **Step 1: Write failing tests** in `tests/unit/pricing.test.js`:
  - `claude-sonnet-4-6` request {input 1e6, cacheWrite5m 1e6, cacheRead 1e6, output 1e6} → `costUsd` 22.05 (3 + 3.75 + 0.30 + 15), `source: 'computed'`; 1h write priced at 6.00.
  - Long-context: forty `claude-haiku-5-5` requests of 80,000 input each → each priced at base input rate (0.10/MTok) not long-context; a single 150,000-input request uses the `longContext` rates (input 0.50). Same boundary test for OpenAI (>272K) and Gemini (>200K) rows using values from the spec's rate tables.
  - Unknown model → priced at `defaultModel`, `source: 'fallback'`.
  - `measured:false`, or any negative/NaN/non-integer token → `{ costUsd: 0, source: 'unmeasured' }`.
  - `granularity: 'session'` → base tier, `source: 'computed-approx'`; `opts.verified === false` → `computed-unverified`.
  - `serviceTier: 'fast'|'batch'` multiplies by `costs.serviceTierMultipliers`.
  - `config` with no `costs` key works; `config.costs.modelRates` overrides one model and adds another.
  - `validFrom`/`validUntil`: a record dated outside the window falls back to `defaultModel` with `fallback`.
  - Mixed models in one session → two `AggregatedRow`s.
- [ ] **Step 2:** Run `npx jest tests/unit/pricing.test.js` (override config) — Expected: FAIL (module missing).
- [ ] **Step 3:** Create `default-rates.json` transcribed from the refreshed tables in `docs/ENHANCEMENTS.md` ENH-0007 (Anthropic, OpenAI, Gemini 4 families, all four Anthropic cache columns explicit, long-context tiers, Gemini 3.8/3.6 Flash price change as `validFrom: 2027-01-01` entries). Implement `pricing.js` with the signatures above; the long-context decision uses the single request's total input-side tokens.
- [ ] **Step 4:** Run the test file — Expected: PASS. Commit `[feat] US-0274 | TASK-XXXX: add config-driven pricing module`.

### Task 2: Parser, dedupe and golden snapshot (US-0275)

**Files:** Modify `tools/lib/parse-cost-log.js`, `tests/unit/parse-cost-log.test.js`; create `tests/fixtures/golden/AI_COST_LOG.snapshot.md`, `tests/fixtures/golden/cost-totals.json`, `tests/unit/cost-golden.test.js`.

**Interfaces:**

- Produces: `parseCostLog(markdown)` rows now also carry `model`, `provider`, `harness`, `costSource`. Legacy 7-col rows → `model:'unknown (legacy)'`, `provider:'anthropic'`, `harness:'claude-code'`, `costSource:'legacy'` (`'estimated'` if sessionId ends `-est`). 11-col rows read the four trailing cells (model cell may contain spaces and parentheses). 8–10-col rows parse as legacy and set `malformed: true`.
- `deduplicateSessions(rows)` keys on sessionId + model; winner per spec rule. `aggregateCostByBranch` `sessions` counts distinct sessionIds per branch (not rows).

- [ ] **Step 1 (before touching code):** Copy the current `docs/AI_COST_LOG.md` to `tests/fixtures/golden/AI_COST_LOG.snapshot.md`; with the **unmodified** parser compute `aggregateCostByBranch(parseCostLog(snapshot))` and save as `cost-totals.json`. `cost-golden.test.js` asserts the new code reproduces it exactly (float tolerance 1e-9) — this is the P1 golden test.
- [ ] **Step 2: Write failing tests:** mixed 7/11-col rows in one table; model with spaces; malformed width flagged; two models for one session both kept, neither overwrites; greater-token row wins regardless of order; unmeasured row after a measured row does not win; `-est` rows → `estimated`; `sessions` counts distinct sessions on a mixed-model branch.
- [ ] **Step 3:** Run — golden test passes already, new tests FAIL.
- [ ] **Step 4:** Extend `COST_LOG_REGEX`/row building for the optional trailing cells; implement the (session, model) dedupe. Do not end-anchor the regex (legacy compatibility).
- [ ] **Step 5:** Run the full parse/golden tests — Expected: PASS. Commit `[feat] US-0275 | TASK-XXXX: parse new ledger columns, dedupe by session+model`.

### Task 3: Ledger writer, header migration and lint (US-0275)

**Files:** Create `tools/lib/ledger-writer.js`, `tests/unit/ledger-writer.test.js`; modify `tools/lib/repository/validators/cost-log.js`, `tests/unit/cost-log-validator.test.js`, `docs/AI_COST_LOG.md` (header + separator rows only).

**Interfaces — Produces:**

- `formatRow(row: AggregatedRow) -> string` — one 11-column markdown row (cost to 4 decimals; `Input` = input + cacheWrite5m + cacheWrite1h).
- `appendRows(logPath: string, rows: AggregatedRow[]) -> void` — appends via `O_APPEND`, writes the header only into an empty file, runs prettier non-fatally.
- `HEADER` text (moved from `capture-cost.js`, rewritten to describe config-driven pricing, with the 11-column table header).
- `lintCostLogContent(content) -> warnings[]` adds `{ code: 'cost-log-malformed-width' }`; new `summarizeCostLog(content) -> { fallback, unmeasured, unknownModel }` counts; existing conflict-marker warnings unchanged.

- [ ] **Step 1: Failing tests:** `formatRow` exact string for a known row; header written once into an empty temp file and not again; appended rows survive prettier and parse back; malformed-width row warns; mixed legacy+new table produces no width warning for legacy rows; `summarizeCostLog` counts; BUG-0269 corruption fixtures still flagged.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement the module and lint changes; `plan-lint` prints the summary as one line, never per-row. One-time commit of the header and separator rows in `docs/AI_COST_LOG.md` to 11 columns (rows untouched); run prettier on the file.
- [ ] **Step 4:** Run jest + `npm run plan:lint` — Expected: PASS, no new warnings on the existing ledger. Commit `[feat] US-0275 | TASK-XXXX: ledger writer, 11-column header, lint summary`.

### Task 4: Claude Code adapter (US-0276)

**Files:** Create `tools/lib/usage-adapters/claude-code.js`, `tests/fixtures/usage/claude-code/session-mixed-model.jsonl`, `tests/unit/usage-adapter-claude-code.test.js`.

**Interfaces — Produces:** adapter object `{ name: 'claude-code', verified: true, detect(cwd) -> boolean, readSession(transcriptPath, { sessionId, branch }) -> Promise<UsageRecord[]>, read({ sinceDate, cwd }) -> Promise<UsageRecord[]> }` (`read` is completed in Task 8 with the repo filter; here it returns `[]`).

- [ ] **Step 1:** Create the fixture from a **real, redacted** local transcript (`~/.claude/projects/**/*.jsonl`): it must contain a model switch (two distinct `message.model` values), `cache_creation` 5m/1h fields if present, one duplicate-`uuid` line, one streaming partial (no `output_tokens`), and one message with `model` removed. Strip content text; keep usage and ids. If the local data lacks a field, say so in the fixture header comment and flag it in the PR.
- [ ] **Step 2: Failing tests:** one record per unique-`uuid` assistant message with output tokens; each carries its own `message.model`; cache-write maps to 5m/1h (all to 5m if no split); missing model → record `model` set to `null` so Task 1 prices it as `fallback`; missing/unreadable file → one `measured:false` record; `harness:'claude-code'`, `provider:'anthropic'`, `granularity:'request'`.
- [ ] **Step 3:** Run — FAIL. **Step 4:** Implement `readSession` by moving the parsing logic out of `capture-cost.js` `sumTokensFromTranscript` (same uuid dedupe and partial-skip rules). **Step 5:** Run — PASS. Commit `[feat] US-0276 | TASK-XXXX: Claude Code usage adapter with per-message models`.

### Task 5: Refactor the Stop hook, delete hardcoded rates (US-0276)

**Files:** Modify `tools/capture-cost.js`, `tools/generate-plan.js:47,330`, `tests` for capture-cost (find existing; else create `tests/unit/capture-cost.test.js`).

**Interfaces — Consumes:** `claudeCode.readSession`, `priceRecords`, `appendRows`, `loadRates`. **Produces:** `capture-cost.js` exports `captureSession({ transcriptPath, sessionId, branch, config, logPath }) -> Promise<AggregatedRow[]>` (main stays the stdin wrapper).

- [ ] **Step 1: Failing tests:** a mixed-model fixture session appends two correctly priced 11-column rows; a sonnet-4-6-only session produces the same `Cost USD` the old `RATES` code produced (parity fixture computed by hand: input/cacheWrite/cacheRead/output at 3 / 3.75 / 0.30 / 15); missing transcript appends one `unmeasured` $0 row and a second capture of a later real transcript for the same session wins on dedupe; hook wall-time check reads exactly one file (assert no directory scan).
- [ ] **Step 2:** Run — FAIL. **Step 3:** Rewrite `capture-cost.js` as a thin wrapper; remove `RATES`; in `generate-plan.js` replace `TOKEN_RATES` (used for projected story cost via `estimateStoryCost`) with rates from `loadRates` for `costs.defaultModel`. Remove the file's pricing-basis comment lines that name Sonnet 4.6.
- [ ] **Step 4:** Run the full suite, including `cost-golden.test.js` and `compute-costs.test.js` — Expected: PASS and golden unchanged. Generate the dashboard (`node tools/generate-plan.js`) and confirm Costs-tab totals equal the pre-change run. Commit `[refactor] US-0276 | TASK-XXXX: Stop hook uses pricing module; remove hardcoded rates`. Open PR to `develop` (P1 complete).

## Phase 2 — Dashboard

### Task 6: Rollups and tokenizer multiplier (US-0277)

**Files:** Modify `tools/lib/compute-costs.js`, `tests/unit/compute-costs.test.js`.

**Interfaces — Produces:**

- `rollupCostByModel(rows) -> ModelRollup[]` and `rollupCostByHarness(rows) -> HarnessRollup[]`: `{ key, provider, costUsd, inputTokens, outputTokens, cacheReadTokens, sessions (distinct), cacheHitRatio, flags: { unverified, fallback, unmeasured, approximate, legacy } }`, sorted by cost desc; uses deduped rows.
- `tokenMix(rows, { days = 30, now }) -> { input, cacheRead, output }` (shares summing to 1; documented default mix `{input:0.03, cacheRead:0.80, output:0.17}` when no rows).
- `effectiveCostMultiplier(model, baseline, mix, rates, factors) -> number` = `(Σ w·rate(model) / Σ w·rate(baseline)) × (factor(model)/factor(baseline))`, where `factor` comes from the model's `tokenizer` key in `costs.tokenizerFactors` (default `{'claude-4':1,'claude-5':1.3}`, others 1).

- [ ] **Step 1: Failing tests:** with a synthetic rates table (base `{input 3, cacheRead 0.3, output 15}`, model `{2, 0.1, 10}`, both tokenizers factor 1.3 vs 1) and mix `{input:1, cacheRead:24, output:2}` the multiplier is `0.789` (3 d.p.); input-rate-only would give `0.867` and must not match; Haiku-subagent + Opus session rolls to two model rows; legacy rows roll up under `unknown (legacy)` with `legacy` flag; cacheHit ratio equals ENH-0005 `cacheHitRatio`.
- [ ] **Steps 2–4:** run FAIL → implement → PASS. Commit `[feat] US-0277 | TASK-XXXX: model/harness rollups and mix-weighted tokenizer multiplier`.

### Task 7: Costs tab table and badges (US-0278)

**Files:** Modify `tools/lib/render-tabs.js` (`renderCostsTab`), render tests, `tests/unit/generate-dashboard.test.js`.

**Interfaces — Consumes:** Task 6 outputs. **Produces:** `renderCostByModelTable(rollups, multiplierBasis) -> string` HTML below the budget section.

- [ ] **Step 1: Failing tests:** table lists model rows with cost, tokens, cache-hit, tokenizer, multiplier; a state badge renders for each flag (`unverified`, `fallback`, `unmeasured`, `approximate`, `legacy`) and never shows `$0.00` for an unmeasured row (shows "unmeasured"); a drift badge appears when `reportedCostUsd` differs from computed by >15% (tolerance from `costs.driftTolerance`); caption states the multiplier basis ("weighted by your last-30-day token mix"); empty state when no rows; existing tiles' HTML unchanged.
- [ ] **Step 2–4:** FAIL → implement (dependency-free, existing styles) → PASS. Commit `[feat] US-0278 | TASK-XXXX: Costs tab cost-by-model table and badges`. Open PR (P2 complete).

## Phase 3 — Harness-neutral ingestion

### Task 8: Adapter registry, repo filter, stubs (US-0279)

**Files:** Create `tools/lib/usage-adapters/index.js`, `repo-filter.js`, `stubs/antigravity.js`, `stubs/warp.js`, `README.md`; modify `claude-code.js` (`read`); tests `tests/unit/usage-adapter-registry.test.js`, `repo-filter.test.js`.

**Interfaces — Produces:**

- `ADAPTERS: Adapter[]`; `enabledAdapters(config) -> Adapter[]` reading `config.costs.adapters` (`{ [harness]: 'native'|'otlp'|'off' }`; default `claude-code: 'native'`, everything else `off`; exactly one source per harness).
- `listWorktrees(repoRoot) -> string[]` (from `git worktree list --porcelain`, includes `.claude/worktrees/*`); `belongsToRepo(sessionCwd, repoRoot, worktrees) -> boolean` (path-prefix on resolved real paths).
- Stubs export `{ name, verified: false, stub: true, detect: () => false, read() { throw NotImplemented } }` whose message names `npm run cost:record`.

- [ ] **Step 1: Failing tests:** other-repo cwd → excluded; repo root and a linked worktree → included; sibling directory sharing a name prefix (`/x/repo-old` vs `/x/repo`) → excluded; unknown branch → session skipped and counted; `enabledAdapters` honours the map and never returns both native and otlp for one harness; Claude `read` scans only top-level `<project>/*.jsonl` (not `subagents/`), matching the hook's scope; stubs throw with the `cost:record` pointer.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `[feat] US-0279 | TASK-XXXX: adapter registry, repo filter, Antigravity/Warp stubs`.

### Task 9: `cost:record` CLI (US-0279)

**Files:** Create `tools/pv-cost-record.js`, `tests/unit/pv-cost-record.test.js`; add `"cost:record": "node tools/pv-cost-record.js"` to `package.json`.

**Interfaces — Produces:** `parseArgs(argv) -> UsageRecord-input`; `record({ args, config, logPath, now }) -> AggregatedRow`. Flags: `--harness --provider --model --in --out --cache-read [--cache-write --cache-write-1h --session --branch --date --tier]`; defaults: branch from git HEAD, date today, session `<harness>:manual-<timestamp>`.

- [ ] **Step 1: Failing tests:** valid call appends one priced row (`Cost Source = computed-approx` since totals are session-granularity, `Harness` as given, session prefixed `<harness>:`); missing required flag → non-zero exit with usage text; unknown model → `fallback`; `--branch` overrides git.
- [ ] **Step 2–4:** FAIL → implement via `priceRecords` + `appendRows` → PASS. Commit `[feat] US-0279 | TASK-XXXX: add cost:record CLI`.

### Task 10: `cost:ingest`, config, docs (US-0280)

**Files:** Create `tools/ingest-usage.js`, `tests/unit/ingest-usage.test.js`, `docs/COST_CAPTURE.md`; modify `tools/migrate-config.js`, `plan-visualizer.config.example.json`, `tools/generate-plan.js` (autoIngest hook), `CLAUDE.md` Session Close Checklist, `MIGRATION_LOG.md`, `package.json` (`cost:ingest`).

**Interfaces — Produces:** `ingest({ root, config, logPath, adapters?, now }) -> Promise<{ appended: number, skipped: { otherRepo: number, noBranch: number, notGreater: number }, warnings: string[] }>`. Per-adapter errors are caught into `warnings`. Appends a (session, model) row only when its totals exceed the ledger's current winner.

- [ ] **Step 1: Failing tests:** re-running ingest appends nothing (idempotent); hook-written row then ingest of the same session → no second row, and a larger ingest total appends once; adapter that throws → warning, other adapters still ingested; unverified adapter rows carry `computed-unverified`; `costs.autoIngest` false by default so `generate-plan.js` does not call ingest; true → called once, failure non-fatal; migrate-config adds an empty `costs.adapters`/`modelRates` block without touching existing keys.
- [ ] **Step 2–4:** FAIL → implement → PASS. Write `docs/COST_CAPTURE.md` (harness matrix with verified status, config examples, hook snippets for harnesses with hooks, how to contribute an adapter); add the ingest step to the Session Close Checklist; note in `MIGRATION_LOG.md`. Commit `[feat] US-0280 | TASK-XXXX: cost:ingest, costs.adapters config, COST_CAPTURE.md`. Open PR (P3 complete).

## Phase 4+ — One adapter per story (opt-in, unverified)

**Adapter story template (applies to Tasks 11–16).** Each adapter story:

- **Files:** `tools/lib/usage-adapters/<name>.js`, fixtures under `tests/fixtures/usage/<name>/` (each file starts with a `SYNTHETIC` marker line/field), `tests/unit/usage-adapter-<name>.test.js`; register in `index.js`; add a row to `docs/COST_CAPTURE.md`.
- **Interface:** `{ name, verified: false, detect(cwd), read({ sinceDate, cwd }) -> Promise<UsageRecord[]> }` plus the repo filter from Task 8; harness IDs `<name>:<native id>`.
- **Steps:** (1) write fixtures from the format described in the spec's normalisation rules; (2) failing tests for: normal session, cache-heavy session, empty/null first event, missing file → `measured:false`, duplicated turns, repo-filter exclusion, branch-unknown skip; (3) implement; (4) run suite; (5) commit `[feat] US-02xx | TASK-XXXX: <name> usage adapter (unverified)`. Off by default; never `verified: true` without a real sample.

### Task 11: Pi (US-0281, build first)

Source `~/.pi/agent/sessions/**/*.jsonl` (override `$PI_CODING_AGENT_DIR`); per-message `usage` {input, output, cacheRead, cacheWrite} plus `cost.total` → `reportedCostUsd`. Extra tests: branched session repeats turns → dedupe by fingerprint of timestamp + token counts; compaction summary usage is counted.

### Task 12: Codex (US-0282)

Source `$CODEX_HOME` or `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` `token_count` events. Extra tests: cached input subtracted from input; `output_tokens` used as-is (reasoning **not** added again); cumulative `total_token_usage` vs `last_token_usage` never double counts; replayed events in a forked session skipped.

### Task 13: OpenCode (US-0283)

Source message JSON layout (required) and `opencode.db` via `sqlite3` CLI if present (best-effort, else warn and skip). Extra tests: `cost: 0` leaves `reportedCostUsd` null; `tokens.cache.{read,write}` mapping.

### Task 14: Grok Build (US-0284)

Source `grok usage <id>` JSON when the binary is on PATH, else `~/.grok/sessions/**/signals.json`. Extra tests: inherited history on resume/fork not double counted; killed mid-turn session counts completed turns only; `signals.json` emits `granularity:'session'`.

### Task 15: Factory Droid (US-0285)

Source `~/.factory/sessions/<uuid>.settings.json` running totals. All records `granularity:'session'` (→ `computed-approx`); `reportedCostUsd` stays null (credits are not USD).

### Task 16: OTLP-file adapter and Gemini profile (US-0286)

Source OTLP/JSON-lines export plus a mapping-profile table (metric name, token-type label values, session-id attribute) for `claude-code` (`claude_code.token.usage`), `codex`, `grok-build` (`grok_code.token.usage`), `gemini-cli` (`gen_ai.client.token.usage`), `factory`; `gemini-cli.js` is a thin wrapper. Extra tests: cumulative vs delta temporality handled explicitly; Gemini thinking tokens added to output; `costs.adapters` rejects enabling both `native` and `otlp` for one harness.

### US-0287 verification story (TASK-0071…TASK-0078, no code until samples exist)

Eight tasks from the spec's Pending verification list. Each: obtain a redacted real session, replace the synthetic fixture, run the adapter tests, flip `verified: true`, update `docs/COST_CAPTURE.md`. Created in Task 0; executed whenever a sample is available.

---

## Self-review notes

- **Spec coverage:** contract + per-request pricing (T1), (session, model) rows and dedupe (T2), 11-col schema + lint summary + header (T3), Claude per-message models (T4), hook refactor and removal of `RATES`/`TOKEN_RATES` (T5), rollups + mix-weighted multiplier (T6), badges incl. drift (T7), repo filter, one-source-per-harness, stubs (T8), `cost:record` (T9), ingest idempotence, autoIngest, docs (T10), all adapters and verification tasks (T11–16, US-0287), golden test (T2/T5), Stop-hook single-read (T5).
- **Open for the builder:** exact rate values transcribed in Task 1; plan-lint output wording; SQLite access for OpenCode.
