# ENH-0007: Multi-model, multi-harness cost capture — Design

**Date:** 2026-12-04 (revised 2026-12-07, Opus review folded in) · **Session:** 67 · **Status:** Draft for approval · **Delivery:** 4 phases (see Phasing)
**Source enhancement:** `docs/ENHANCEMENTS.md` ENH-0007 (rate table refreshed 2026-12-04)

## Intent and why

PlanVisualizer is a general tool: any team, using any model, in any coding
harness, should get an honest cost picture on the dashboard. Today cost
capture is a Claude-Code-only Stop hook (`tools/capture-cost.js`) that prices
every session at hardcoded Sonnet 4.6 rates. Consequences: sessions on other
Claude models are mispriced, sessions from other harnesses (Codex, OpenCode,
Gemini CLI, …) never reach the ledger at all, and the 4.x/5.x tokenizer change
makes raw rate cards misleading for model-swap decisions.

The user's instruction: design for any model and any harness (Claude CLI and
desktop, OpenAI Codex CLI and desktop, Grok Build, Antigravity desktop/IDE/CLI,
OpenCode, Pi, Warp, Factory, others). Approach 1 (neutral contract + per-harness
adapters) was chosen. A research pass on 2026-12-07 (web docs and community
trackers; first-party for Pi and Grok Build, secondary for the rest) found no
cross-harness standard carrying per-turn tokens and cache splits, but found
documented local usage sources for Pi, Grok Build and Factory Droid, so those
are adapters, not stubs. Antigravity and Warp have no usable export and stay
stubs. The user has no real sample sessions to hand, so every adapter that
cannot be built from a real local transcript ships with synthetic fixtures and
is marked **unverified** until a real sample confirms it.

## Goals

1. One canonical, harness-neutral usage record and one place that prices it.
2. Correct per-model pricing for Anthropic, OpenAI and Google models, driven by
   config, not code.
3. `Model`, `Provider`, `Harness` recorded on every new ledger row; dashboard
   can roll cost up by each.
4. Adapters for harnesses with a documented or community-described local usage
   source: **Claude Code, Codex, OpenCode, Pi, Grok Build, Factory Droid**,
   plus a **generic OTLP-file adapter** (mapping profiles for Claude Code,
   Codex, Grok Build, Gemini CLI, Factory) as the closest thing to a
   cross-harness standard path.
5. A documented, tiny contributor surface for harnesses with no usable export
   (**Antigravity, Warp**, any other): a stub adapter file plus a `pv-cost
record` CLI any hook or script can call.
   5a. Every adapter declares `verified: true|false`. Unverified adapters (no real
   sample yet) tag their rows so the dashboard and `docs/COST_CAPTURE.md` never
   present their cost as verified.
6. Fully backward compatible: existing rows keep parsing and keep their cost.

## Non-goals

- No live API calls, no scraping provider billing dashboards.
- No re-costing of historical rows (they stay stamped Sonnet 4.6).
- No per-turn / per-tool attribution (ENH-0006) and no subagent attribution
  (ENH-0010) — the canonical record leaves room for them, nothing more.
- No adapters for Antigravity or Warp in this ENH (no machine-readable export
  exists; stubs only). No adapter for Agent Client Protocol: its `usage_update`
  carries context size and cumulative session cost but not per-turn tokens, and
  the per-turn RFD is unimplemented. Revisit when ACP agents ship per-turn usage.
- No claim that any adapter is verified against a real session without a real
  sample (see Pending verification tasks).
- No dashboard redesign. Per-model rollup is a table on the Costs tab, not a
  new tab.

## Anti-goals (would make this a failure even if it "works")

- A ledger that silently reports `$0.00` for a harness it could not read. An
  unreadable session must be reported as _unmeasured_, never as free.
- Prices that drift between two files again (today: `capture-cost.js` and
  `compute-costs.js`).
- Adapters that crash `generate-plan.js` or CI when a harness updates its log
  format. Adapter failure degrades to a warning.

## Constraints

- Node, no new runtime dependencies (repo convention; `sparkline()` and the
  other renderers are dependency-free).
- `docs/AI_COST_LOG.md` is an append-only markdown ledger parsed by
  `tools/lib/parse-cost-log.js`. Its row regex is **not end-anchored**, so new
  columns appended after `Cost USD` do not break old or new parsing.
- `plan:lint` and the BUG-0269 conflict-marker guard must keep working.
- Provider formats are undocumented and change; vendor facts below are as
  observed 2026-12-04 and must be verified against a real fixture before an
  adapter is trusted.
- Branch protection + 8 CI checks; coverage ≥80%; PR to `develop`.

## Approaches considered

| #   | Approach                                                                                           | Trade-off                                                                                                                                              | Outcome                                                  |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| 1   | Neutral ledger contract + one reader (adapter) per harness, run at session close / dashboard build | Undocumented log formats can break; each adapter needs fixtures + version notes. Works with no hook support.                                           | **Chosen**                                               |
| 2   | OpenTelemetry only: every harness exports OTLP to a local collector                                | Least code, but metric names differ per harness (GenAI conventions are still Development status), requires a collector per user, no branch attribution | Folded in as the generic OTLP-file adapter; not the core |
| 3   | Shell out to ccusage / tokscale                                                                    | Fastest coverage, but external dependency the repo does not control                                                                                    | Deferred; possible optional importer later               |

The user chose approach 1 and asked that unverified harnesses be stubs. After the
2026-12-07 research the stub list shrank to Antigravity and Warp.

## Design

### 1. Canonical usage record (the contract)

Every adapter returns an array of `UsageRecord`:

```
{
  harness:        'claude-code' | 'codex' | 'opencode' | 'gemini-cli' | <string>,
  provider:       'anthropic' | 'openai' | 'google' | <string>,
  model:          string,            // provider's model ID, e.g. 'claude-sonnet-5-5'
  sessionId:      string,            // claude-code: native ID, un-namespaced (matches
                                     // all existing rows). Every other harness: '<harness>:<native id>'
  date:           'YYYY-MM-DD',
  branch:         string | null,     // from cwd / git at capture time
  tokens: {
    input:        number,   // uncached input only
    cacheWrite5m: number,   // 0 where the provider has no cache-write charge
    cacheWrite1h: number,
    cacheRead:    number,
    output:       number,   // includes reasoning/thinking tokens
  },
  serviceTier:    'standard' | 'fast' | 'batch',   // default 'standard'
  reportedCostUsd: number | null,   // harness-reported USD cost if any (> 0); reconciliation only, never the billed figure
  measured:       boolean,           // false => tokens unreadable; cost must not be trusted
  granularity:    'request' | 'session'  // 'request' = one record per API call/message (required for
                                         // long-context tiers); 'session' = only session totals exist
}
```

**One record per API request, with that request's own model.** A Claude Code
session can switch models with `/model` and run Haiku subagents, so a session
has no single model. Adapters emit one record per assistant message / API call
carrying `message.model`; the ledger aggregates to one row per
**(sessionId, model)** (see §3/§4). Harnesses that only expose session totals
(Factory Droid, Grok `signals.json`) emit `granularity: 'session'` records and
are priced approximately (§2).

Normalisation rules adapters must apply (the part that actually differs per
provider):

- **Codex/OpenAI:** `cached_input` is _included_ in `input` in the raw log;
  adapters subtract it so `tokens.input` is uncached-only. OpenAI's
  `output_tokens` is believed to _already include_ reasoning tokens
  (`reasoning_output_tokens` is a subset), so reasoning is **not** added again;
  the Codex fixture must pin this (unverified until a real sample). Codex cumulative `total_token_usage` vs per-call
  `last_token_usage` must be handled so nothing is double counted; replayed
  events at session start (forked sessions) are skipped.
- **Anthropic:** `cache_creation_input_tokens` maps to cache-write (5m/1h split
  if the transcript reports it, else 5m).
- **OpenCode:** `tokens.cache.{read,write}` map directly; its `cost` field is
  often 0, so `reportedCostUsd` is set only when > 0.
- **Gemini:** from the documented `gen_ai.client.token.usage` OTel metrics read
  from the configured telemetry outfile; cached tokens subtracted from input.
  Gemini reports thinking tokens separately from output but bills them as
  output, so the Gemini profile adds them. The rule is per provider, never a
  global one.
- **Pi:** each assistant message carries `usage` (input, output, cache read,
  cache write) and a `cost.total` per Pi's published session format; branched
  session files repeat turns, so dedupe by a fingerprint of timestamp + token
  counts. Compaction summaries also carry usage and count toward totals.
- **Grok Build:** `signals.json` under `~/.grok/sessions/<cwd>/<id>/` or the
  JSON from `grok usage <session-id>` (preferred when the binary is on PATH);
  totals include inherited history on resume/fork, and a session killed
  mid-turn records no usage for that turn (→ `measured: true` for completed
  turns only, noted in COST_CAPTURE.md).
- **Factory Droid:** `~/.factory/sessions/<uuid>.settings.json` holds one running
  token total per session, so records are session-level; Factory's own cost is
  in service credits, not USD, so `reportedCostUsd` stays null.
- **Generic OTLP file:** a mapping-profile table (metric name, token-type label
  values, session-id attribute) per harness, e.g. Claude Code
  `claude_code.token.usage` with `type` input/output/cacheRead/cacheCreation;
  Grok `grok_code.token.usage`; Gemini `gen_ai.client.token.usage`. Cumulative
  vs delta temporality must be read from the export and handled explicitly.
- **Reported cost is evidence, not truth** (see precedence below): Pi
  `cost.total`, Claude Code `cost.usage` (an in-app estimate), OpenCode `cost`
  (often 0) are stored as `reportedCostUsd` for reconciliation only.

### 2. Pricing: one module, config-driven

- New `tools/lib/pricing.js`: `priceRecord(record, config) -> { costUsd,
source }`. It is the **only** place cost is computed. `capture-cost.js` and
  `generate-plan.js` (which holds a second hardcoded `TOKEN_RATES`, line 47) both
  call it; both hardcoded rate tables go away. `compute-costs.js` itself holds
  no rates.
- **Priced per request, then aggregated.** Long-context tiers (Haiku 5.5
  > 100K, Gemini >200K, OpenAI >272K) are per-request thresholds, so `priceRecord`
  > runs on each `granularity: 'request'` record _before_ summing. Pricing a
  > session's summed tokens would put forty 80K Haiku turns in the >100K tier,
  > roughly 5× too high. `granularity: 'session'` records cannot be tiered; they
  > are priced at the base tier and get `source: 'computed-approx'`.
- **Rate source of truth:** a shipped file `tools/lib/default-rates.json`
  (transcribed from the refreshed tables in `docs/ENHANCEMENTS.md` ENH-0007,
  Anthropic / OpenAI / Gemini 4 families, with long-context thresholds: Haiku
  5.5 >100K, Gemini 3.1 Pro >200K, OpenAI >272K). It works with zero user
  config, so existing users upgrade with no action. `costs.modelRates` in
  `plan-visualizer.config.json` **overrides or extends** it per model ID. The
  `ENHANCEMENTS.md` table is reference documentation only and is not read by
  code. A model in neither file is "unknown" (fallback rule below);
  `costs.defaultModel` itself defaults to `claude-sonnet-4-6`.
- Rates (default file and config override) are keyed by
  model ID, each with `provider`, `input`, `cacheWrite5m`, `cacheWrite1h`,
  `cacheRead`, `output`, `tokenizer`, optional `longContext` tier
  (`overTokens`, plus overriding rates), optional `validFrom` / `validUntil` /
  `deprecatesOn`. All four Anthropic columns are stored explicitly because cache
  multipliers are no longer uniform (0.10× / 0.05× / 0.025×).
- `costs.serviceTierMultipliers` (`fast`, `batch`) and slots for
  `dataResidencyMultiplier`, default 1.
- Cost source precedence (**computed-first**, revised 2026-12-07 because
  harness-reported costs are inconsistent: some are 0, some are credits, some
  are in-app estimates): (1) computed from `modelRates`, `source: 'computed'`
  (`'computed-unverified'` when the adapter is unverified, `'computed-approx'`
  for session-granularity records); (2) unknown model →
  fall back to `costs.defaultModel`, `source: 'fallback'`, with a `plan:lint`
  warning naming the model; (3) `measured: false` records get `costUsd = 0` and
  `source: 'unmeasured'`. `reportedCostUsd`, when present, is kept for a
  reconciliation view: if it differs from computed cost by more than a
  configurable tolerance (default 10%), the Costs tab shows a "drift" badge.
- `plan-visualizer.config.example.json` shows the override shape with one or two
  entries, not the full table (avoids a second copy drifting).
- `npm run migrate-config` is therefore optional for rates; it only adds the
  empty `costs` block.

### 3. Ledger schema (additive, backward compatible)

`docs/AI_COST_LOG.md` row becomes:

```
| Date | Session ID | Branch | Input | Output | Cache Read | Cost USD | Model | Provider | Harness | Cost Source |
```

- New columns are appended **after** `Cost USD`, so the existing parser regex and
  all existing rows keep working. Old rows parse with `model:'unknown (legacy)'`
  (their cost was computed at Sonnet 4.6 rates, but the log never recorded which
  model ran, so the model rollup must not assert one), `provider:'anthropic'`,
  `harness:'claude-code'`, `costSource:'legacy'`; `-est` session IDs get
  `costSource:'estimated'`. Defaults are assigned in `parseCostLog`, never
  written back; the ledger stays append-only.
- **One row per (sessionId, model).** A mixed-model session writes one row per
  model it used, each a cumulative snapshot for that pair.
- `Input Tokens` keeps its legacy meaning (input + cache-write) so every
  existing consumer, including the ENH-0005 cache-hit tile, is unchanged.
  Cache-write split is not stored in the markdown row in this ENH (YAGNI until
  ENH-0006); the JSON detail is internal to cost computation.
- Row-width rule for parser and lint: a row is valid with **7 columns
  (legacy) or 11 (new)**; 8–10 columns is malformed (lint warning, parser still
  reads the first 7 fields). `capture-cost.js` only writes the header into an
  empty file (line 173), so there is no header rewrite on append: P1 makes a
  one-time committed edit of the header and separator rows to the 11-column
  form. Prettier tolerates 7- and 11-column rows in one table (tested), and old
  rows stay valid.
- The `HEADER` text and the pricing-basis line are rewritten to describe
  config-driven pricing.
- `plan:lint` cost-log validator (`validators/cost-log.js`, today conflict
  markers only) learns the new columns and both widths; malformed widths and
  conflict markers stay hard errors. Unknown models and `fallback` /
  `unmeasured` rows are reported as a **single summary count**, never per-row
  warnings: an append-only ledger can never clear a per-row warning, so they
  would pile up as permanent noise.

### 4. Adapters and ingestion

```
tools/lib/usage-adapters/
  index.js            // registry + detectHarnesses()
  claude-code.js      // ~/.claude/projects/**/<session>.jsonl  (existing logic, moved)
  codex.js            // $CODEX_HOME or ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl
  opencode.js         // storage/message JSON or opencode.db (SQLite) — version-detected
  pi.js               // ~/.pi/agent/sessions/**/*.jsonl ($PI_CODING_AGENT_DIR override)
  grok-build.js       // `grok usage <id>` JSON, else ~/.grok/sessions/**/signals.json
  factory-droid.js    // ~/.factory/sessions/*.settings.json (session-level totals)
  otlp-file.js        // generic OTLP/JSON-lines reader + per-harness mapping profiles
                      // (claude-code, codex, grok-build, gemini-cli, factory)
  gemini-cli.js       // thin wrapper: otlp-file with the gemini-cli profile
  stubs/
    antigravity.js  warp.js   // each throws NotImplemented with a "how to contribute" comment block
                              // (no machine-readable export exists; point users at `pv-cost record`)
  README.md           // contributor guide: contract, normalisation rules, fixture + test requirements
```

- Each adapter exports `{ name, verified, detect(cwd), read({sinceDate, cwd}) }` and is
  **pure with respect to the repo** (reads harness files, writes nothing).
- **Dedupe rule (revised after review).** Rows are cumulative snapshots keyed
  by **(sessionId, model)**. The winner is the row with the greatest total
  tokens (ties: latest), and a `measured: true` row is never displaced by a
  `measured: false` one. For monotonic cumulative data this equals today's
  last-row-wins, so legacy results do not change (a golden test proves it);
  it is safe when a $0 unmeasured row (capture-cost.js already writes these) or
  a differently-scoped total is appended after a good row. Claude Code IDs stay
  un-namespaced so the hook, ingest and all legacy rows share a key; other
  harnesses are `<harness>:<id>`. Ingest appends only when its totals exceed
  the ledger's current winner. Legacy 7-column and `estimated` rows keep
  last-row-wins (they are not compared by total tokens) and are dropped once
  the session has any measured new-format row.
- **Scope consistency.** The Claude adapter's session scope must match the
  Stop hook's (the hook excludes subagent transcripts; the adapter's
  `**/*.jsonl` glob must too, else adapter totals beat the hook's and the next
  hook row loses). **One source per harness:** `costs.adapters` selects exactly
  one source per harness (native adapter _or_ OTLP profile, never both), so a
  Codex or Claude session cannot land twice under different IDs.
- **Repo filter (required).** Session stores hold every project on the
  machine. `read({cwd})` must return only sessions whose recorded working
  directory is the repo root or one of its `git worktree list` entries; others
  are skipped silently-but-counted. Branch comes from the session log (git
  branch / cwd). If it cannot be determined the session is **skipped**, never
  stamped with today's `HEAD` (that would attribute last week's sessions to
  the current branch). `--branch` on `cost:record` is the explicit override.
- `tools/ingest-usage.js` (new CLI, `npm run cost:ingest`): runs every adapter
  enabled in `costs.adapters` (it does not call `detect()`; that is for diagnostics), prices each record via `pricing.js`, dedupes against
  existing ledger rows by `sessionId` (last cumulative row wins, matching
  existing semantics), appends rows. Idempotent; safe to run repeatedly.
- `tools/capture-cost.js` stays as the Claude Code Stop hook (low latency,
  per-turn rows) but becomes a thin wrapper: Claude adapter → `pricing.js` →
  append. Adapters therefore also export `readSession(transcriptPath)` so the
  hook reads one transcript, not a `read({sinceDate})` directory scan; hook
  latency must not regress (AC). No duplicated parsing or rates.
- `tools/pv-cost-record.js` (`npm run cost:record -- --harness X --provider Y
--model Z --in N --out N --cache-read N [--cache-write N] [--session ID]`):
  flags also include optional `--branch` (default: git HEAD), `--date`
  (default: today), `--tier standard|fast|batch`, `--cache-write-1h`; records
  written this way have `measured: true` and `Cost Source = computed-approx` (session-granularity totals are priced at the base tier, per §3).
  The escape hatch for any harness with a hook but no adapter, and the intended
  path for the stub harnesses until someone writes an adapter.
- Attribution to branch: adapters take branch from the harness log when present
  (cwd / git info), else from `git rev-parse --abbrev-ref HEAD` at ingest time.
  Ingest is intended to run at session close, so branch is current.
- **When ingest runs:** manual `npm run cost:ingest` plus a documented session
  close step (added to the Session Close Checklist); `generate-plan.js` runs it
  only when `costs.autoIngest: true` (default `false`) so a plain dashboard
  build never reads files outside the repo unasked. Claude Code keeps its Stop
  hook. No CI wiring (CI machines have no harness logs). Non-Claude cost
  therefore reaches the dashboard only after ingest or `pv-cost record` runs;
  `docs/COST_CAPTURE.md` documents hook snippets for harnesses that support
  hooks.
- Fault isolation: an adapter throwing or returning malformed data logs a
  warning, contributes nothing, and never fails `generate-plan.js`.

### 5. Dashboard

- `compute-costs.js`: new `rollupCostByModel(rows)` and `rollupCostByHarness(rows)`
  returning cost, tokens, cache-hit ratio, session count and a `tokenizer`
  field per model; `effectiveCostMultiplier` vs a configurable baseline model
  (default Sonnet 4.6). Definition: for the same text, model M produces
  `factor(M)` tokens per baseline token, so
  `multiplier(M) = (blendedRate(M) / blendedRate(base)) × (factor(M) / factor(base))`.
  `costs.tokenizerFactors` defaults to `{ 'claude-4': 1, 'claude-5': 1.3 }`
  (claude-5 emits ~30% _more_ tokens); other tokenizers default to 1 and carry
  an "approximate" flag because cross-provider tokenisation can't be compared
  exactly. `blendedRate(X) = Σ_k w_k · rate_k(X)` over the token kinds (input,
  cache-write, cache-read, output), weighted by a **token mix**: the ledger's
  own aggregate mix (default, last 30 days), else a documented default mix.
  An input-rate-only multiplier is wrong here: this ledger is roughly 24×
  cache-read to input (32.6M vs 1.36M on the last row) and Sonnet 4.6 → 5.5
  cuts the cache-read rate 3×, so the input-only 0.87× (= 2/3 × 1.3) is too
  high for a cache-heavy mix. Pinned example: rates {3, 0.3, 15} vs
  {2, 0.1, 10} with mix input:cacheRead:output = 1:24:2 gives a rate ratio of
  0.607, and 0.789× after the 1.3 tokenizer factor. The result moves with the
  mix, so it is never hardcoded. The tile states its basis ("weighted by
  your last-30-day token mix"). Tests assert the formula on a **fixed
  documented mix** with expected values derived from `default-rates.json`;
  the builder fills in the numbers (they are not hardcoded in this spec).
- `render-tabs.js#renderCostsTab`: a "Cost by model / harness" table below the
  budget section. Rows flagged `unmeasured` or `fallback` get a visible badge.
- Existing tiles (budget, ENH-0005 cache-hit) remain; cache-hit rolling
  average keeps working because `Input Tokens` semantics are unchanged.

### 6. Migration and rollout

- No rewrite of historical rows. Rows before the migration date parse with the
  legacy defaults above.
- `npm run migrate-config` (existing `tools/migrate-config.js`) adds an empty
  `costs` override block when missing; rates themselves ship in
  `default-rates.json`.
- Documentation: update `docs/ENHANCEMENTS.md` ENH-0007 to Shipped, add a
  `docs/COST_CAPTURE.md` (harness support matrix: verified / stub / how to
  record manually), and note in `MIGRATION_LOG.md` (cross-platform change).

## Phasing (four deliverables, each shippable alone)

Review found the original scope too large to ship as one change, and an
append-only ledger makes a wrong row permanent. So:

| Phase   | Delivers                                                                                                                                                                                                     | Gate                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| **P1**  | `pricing.js` + `default-rates.json` + `costs.modelRates`; per-message, per-request Claude pricing; one row per (session, model); new columns, parser defaults, lint; delete both hardcoded rate tables; docs | Golden test: dashboard totals on the current ledger identical before/after |
| **P2**  | `rollupCostByModel` / `ByHarness`, tokenizer multiplier (mix-weighted), badges (unmeasured, fallback, approximate, unverified, drift)                                                                        | P1                                                                         |
| **P3**  | `ingest-usage`, `cost:record`, adapter contract + registry + stubs, repo filter, dedupe rules, `costs.adapters`, `docs/COST_CAPTURE.md`                                                                      | P1                                                                         |
| **P4+** | One story per adapter (Pi first, then Codex, OpenCode, Grok Build, Factory, OTLP-file + profiles), each opt-in via `costs.adapters` and **off by default until a real sample verifies it**                   | P3                                                                         |

Pending verification tasks (below) attach to P4+ stories. Because unverified
adapters are opt-in, an unvetted format can no longer write permanent wrong
rows into a user's ledger by default.

## Harness support matrix (v1)

| Harness                                 | v1 status                                                                                                   | Source of usage                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Claude Code (CLI, desktop)              | Adapter; token fields verified, **model + cache-write split verified in P1** from a real transcript fixture | `~/.claude/projects/**/*.jsonl` transcripts                                    |
| Codex (CLI, desktop)                    | Adapter, unverified                                                                                         | `~/.codex/sessions/**/rollout-*.jsonl` `token_count` events; also OTLP profile |
| OpenCode                                | Adapter, unverified                                                                                         | message JSON or `opencode.db`, version-detected                                |
| Pi                                      | Adapter, unverified (best documented format)                                                                | `~/.pi/agent/sessions/**/*.jsonl` per-message `usage`                          |
| Grok Build                              | Adapter, unverified                                                                                         | `grok usage <id>` JSON or `signals.json`; OTLP profile                         |
| Factory Droid                           | Adapter, unverified, session-level only                                                                     | `~/.factory/sessions/*.settings.json`; OTLP profile                            |
| Gemini CLI                              | Adapter, unverified                                                                                         | OTel telemetry file (user must enable file telemetry)                          |
| Any OTLP-file exporter                  | Generic adapter, unverified                                                                                 | OTLP/JSON lines + mapping profile                                              |
| Antigravity (desktop / IDE / CLI), Warp | **Stub**                                                                                                    | no export; `pv-cost record` or contribute an adapter                           |
| Any other                               | Stub path                                                                                                   | `pv-cost record`                                                               |

## Testing

- Fixture-driven unit tests per adapter in `tests/fixtures/usage/<harness>/`,
  covering: normal session, cache-heavy session, null/empty first event (Codex),
  replayed events in a forked session, `cost: 0` (OpenCode), duplicate branched
  turns (Pi), killed mid-turn session (Grok), missing transcript
  (→ `measured:false`). **Claude Code fixtures are redacted real transcripts;
  every other adapter's fixtures are synthetic**, built from the published or
  community-documented format, each fixture file starting with a `SYNTHETIC`
  marker. Each synthetic fixture is replaced by a redacted real sample when one
  is obtained (see Pending verification tasks); until then the adapter is
  `verified: false`.
- `pricing.js`: every provider's cache semantics, long-context tier boundary
  (272K / 200K / 100K), `serviceTier` multipliers, unknown-model fallback,
  `validFrom` / `validUntil` selection, unmeasured → `0` with source.
- `parse-cost-log`: old 7-column rows and new 11-column rows in one file.
- Cost-log lint: unknown model, fallback source, mixed widths, conflict markers
  (existing BUG-0269 guard unchanged).
- `ingest-usage`: idempotent re-run appends nothing; adapter exception is
  isolated; dedupe by `sessionId`.
- `compute-costs` / `render-tabs`: model + harness rollups, badges, effective-cost
  multiplier math, mix-weighted with the default mix 0.03/0.80/0.17 (Sonnet 4.6 → Sonnet 5.5 ≈ 0.83×, → Opus 4.8 ≈ 2.17×; the input-only 0.87× is wrong, see §5).
- **Golden test (P1):** dashboard cost totals, per-branch and per-story
  attribution on the current ledger (836 rows) are byte-identical before and after.
- Mixed-model session (Opus then Haiku, plus a Haiku subagent) prices each
  message at its own model; two rows, neither overwrites the other.
- Long-context tier applied per request, not on session totals (forty 80K
  Haiku turns stay in the base tier).
- Other-repo sessions and sessions with unknown branch are skipped by ingest;
  worktree sessions of this repo are included.
- Hook + ingest + OTLP profile for one session count once; an unmeasured row
  never replaces a measured one; adapter scope matches the hook's.
- Stop-hook wall time does not regress (single-transcript `readSession`).
- Coverage ≥80% on all new modules; whole suite green.

## Acceptance criteria (draft; IDs to be allocated from `docs/ID_REGISTRY.md`)

1. New ledger rows carry Model, Provider, Harness, Cost Source; legacy rows
   parse unchanged with documented defaults.
2. Cost for a record is computed only by `tools/lib/pricing.js` from
   `costs.modelRates`; the `RATES` const no longer exists.
3. Each adapter passes its contract tests against its fixture and produces
   correct canonical records and ledger rows. (Passing synthetic fixtures proves
   only that the adapter matches the documented format, not the real one; that
   is exactly why those adapters stay `verified: false` and off by default.)
   3a. Mixed-model sessions, per-request long-context pricing, the repo filter
   and the dedupe rules (see Dedupe rule) each have a named test.
   3b. Golden test: dashboard totals on the current ledger are unchanged by P1.
4. Stub adapters for Antigravity and Warp exist, are listed in
   `docs/COST_CAPTURE.md`, and fail with a clear message pointing at
   `pv-cost record`.
   4a. Rows from `verified: false` adapters carry `Cost Source = computed-unverified`
   and the Costs tab shows an "unverified" badge; `docs/COST_CAPTURE.md` lists
   the verification status of every adapter.
   4b. Harness-reported cost never overrides computed cost; a difference above the
   tolerance shows a drift badge.
5. `pv-cost record` writes a valid priced row for an arbitrary harness/model.
6. Unmeasured, fallback-priced, approximate (session-granularity) and legacy
   rows are never shown as exact; each carries a visible badge, and `plan:lint`
   reports them as one summary count.
7. Costs tab shows cost by model and by harness with tokenizer column and a
   mix-weighted effective-cost multiplier vs baseline, with its basis stated.
8. An adapter failure never fails `generate-plan.js`.
9. Coverage ≥80%; `plan:lint`, `check:ids`, lint, prettier all clean.

## Left to the builder

- Exact synthetic-fixture contents (derive from the published Pi format, the
  Grok Build user guide and community-documented Codex/OpenCode/Factory
  formats) and the redaction process for the real Claude samples.
- SQLite access for OpenCode without a new dependency (shell out to `sqlite3`
  if present, else skip with a warning) — builder decides; JSON-layout path is
  required, SQLite is best-effort.
- Whether `Cost Source` is a markdown column or folded into the existing
  columns for width reasons — keep it a column unless row width proves a problem.
- Story/task decomposition and ID allocation: one epic following the four
  phases above (P1 ≈ 2–3 stories, P2 ≈ 1–2, P3 ≈ 2, P4+ one story per adapter).
  Build Pi first among the new adapters: it has the best-documented format.

## Pending verification tasks (no real samples available 2026-12-07)

These are follow-up tasks, created at planning time as real stories/tasks in
`docs/RELEASE_PLAN.md` with IDs from `docs/ID_REGISTRY.md`. Each: obtain a
redacted real session from a real install, replace the synthetic fixture, run
the adapter test suite, flip `verified: true`, update `docs/COST_CAPTURE.md`.

- Verify Codex adapter (rollout JSONL and OTLP profile) against a real session.
- Verify OpenCode adapter against both storage layouts (JSON and SQLite).
- Verify Pi adapter against a real session (including a branched session).
- Verify Grok Build adapter (`grok usage` JSON and `signals.json`).
- Verify Factory Droid adapter (`settings.json` totals) and decide whether
  per-response data in its logs is worth reading.
- Verify Gemini CLI OTLP profile against a real telemetry outfile.
- Verify the generic OTLP-file adapter against a real Claude Code OTLP export.
- Re-check Antigravity and Warp for a machine-readable export; promote from stub
  if one ships.

## Calls I made (not discussed with the user)

- Computed-first cost precedence (reported cost is reconciliation-only). This
  reverses the earlier draft; flagged to the user 2026-12-07.
- Synthetic fixtures for every non-Claude adapter, shipped as `verified: false`.

- Opus review (2026-12-07) accepted in full: per-request/per-model pricing,
  (sessionId, model) rows, max-tokens dedupe, required repo filter, one source
  per harness, mix-weighted multiplier, `unknown (legacy)` label, summary-count
  lint, four phases, adapters opt-in until verified.
- Cache-write split is not persisted in the markdown row yet.
- Fast / batch pricing is handled via `serviceTier` multipliers, not separate
  model entries (the June draft used `-fast` model keys; multipliers generalise
  better across providers, since OpenAI and Gemini both have 2× / 1.8× tiers).
- Gemini adapter reads an OTel _file_, so users must enable file telemetry; no
  attempt to wrap the Gemini CLI.
- Historical rows are never re-costed or rewritten.
- Tokenizer factor for non-Anthropic models is 1 and flagged approximate.
- Ingest at session close (hook where available, otherwise manual or CI run),
  not a daemon.
