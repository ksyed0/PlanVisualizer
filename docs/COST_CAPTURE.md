# Cost Capture (multi-harness)

PlanVisualizer records AI session cost in `docs/AI_COST_LOG.md` (the ledger).
Rows are priced by `tools/lib/pricing.js` (per model, config-driven) and carry
Model, Provider, Harness and Cost Source columns. This page covers how usage gets
into the ledger from each harness.

## Harness matrix

| Harness                           | Capture path                                                                                                 | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude Code                       | Stop hook (`capture-cost`) and `cost:ingest`                                                                 | **Verified** (default `native`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Antigravity (desktop / IDE / CLI) | `cost:record` (stub adapter, no export)                                                                      | Stub: not implemented                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Warp                              | `cost:record` (stub adapter, no export)                                                                      | Stub: not implemented                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Codex (CLI, desktop)              | `cost:ingest` (opt-in `codex: "native"`)                                                                     | Unverified (synthetic fixtures only; off by default). Assumed envelope: branch from `session_meta` `git.branch`, model from `turn_context.model`, cwd from either. Replayed events in forked rollouts are deduped by fingerprint; fork semantics unverified. Model ids absent from the rates table (e.g. `gpt-5-codex`) price as `fallback` unless mapped via `costs.modelRates`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| OpenCode                          | `cost:ingest` (opt-in `opencode: "native"`)                                                                  | Unverified (synthetic fixtures only; off by default). Layout is **assumed** until a real sample: message JSON under `$XDG_DATA_HOME/opencode/storage/message/<sessionID>/*.json` (default `~/.local/share`), plus best-effort `opencode.db` via the `sqlite3` CLI when the db file exists (a missing CLI or failed query warns and continues). `tokens.reasoning` is added to output (to confirm per provider whether `tokens.output` already includes reasoning, as part of verification); `cost: 0` leaves `reportedCostUsd` null. OpenCode's documented message JSON has no branch field, so the adapter reads an assumed `branch`/`gitBranch`/`path.branch` and skips sessions without one (counted).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Pi                                | `cost:ingest` (opt-in `pi: "native"`)                                                                        | Unverified (synthetic fixtures only; off by default). Branch comes from an assumed `gitBranch`/`branch` header field; sessions lacking it are skipped. Fork file semantics unverified.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Grok Build                        | `cost:ingest` (opt-in `grok-build: "native"`)                                                                | Unverified (synthetic fixtures only; off by default). Layout is **assumed** until a real sample: `grok usage <id>` JSON (preferred when the `grok` binary is on PATH; run without a shell, 5s timeout; a missing binary is silent, any other failure warns and falls back) else `~/.grok/sessions/**/signals.json` (override with the `sessionsDir` option only; the spec names no env var). Both assumed to share one document shape (`session_id`, `cwd`, `git_branch`, `model`, `started_at`, `usage { input_tokens, cached_input_tokens, output_tokens, reasoning_tokens }`, optional `turns[]`, `parent_session_id`, `inherited_usage`). Cached input is subtracted from input and reasoning is added to output (both assumptions). Records are `granularity: session`, so rows are priced `computed-approx` (base tier, no long-context). Inherited history on resume/fork is not double counted (inherited turns dropped, replayed turn ids counted once, `inherited_usage` or the parent's totals subtracted). A session killed mid-turn counts completed turns only (`measured: true` for those). Provider `xai`; no Grok model exists in the shipped rates table, so map it via `costs.modelRates` or rows price as `fallback`. Sessions without a branch are skipped (counted). |
| Factory Droid                     | `cost:ingest` (opt-in `factory: "native"`)                                                                   | Unverified (synthetic fixtures only; off by default). Layout is **assumed** until a real sample: `~/.factory/sessions/<uuid>.settings.json` (override only via the `sessionsDir` option; the spec names no env var) holding one running token total per session (`tokenUsage.inputTokens` / `outputTokens` / `cacheCreationTokens` / `cacheReadTokens`), plus assumed `cwd`, `gitBranch`, `model`, `startedAt` fields (if the real file lacks `cwd` or a branch, every session is skipped, not guessed). Session-level only: every record is `computed-approx`. Factory's own cost is in service credits, not USD, so `reportedCostUsd` is always null. Provider is derived from the model id. Duplicate session ids across files keep the larger total; a fork's assumed `parentSessionId` parent totals are subtracted. No per-response data is read.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Gemini CLI                        | `cost:ingest` (opt-in `gemini-cli: "otlp"`)                                                                  | Unverified (synthetic fixtures only; off by default). OTLP only (no native adapter): `gen_ai.client.token.usage` with `gen_ai.token.type` input/output/thought/cache, session id from `session.id`, model from `gen_ai.request.model` (all assumed). Cached tokens are subtracted from input (spec rule) and thinking tokens are added to output. Session-level, `computed-approx`. Needs `cwd` and `git.branch` attributes on the export or sessions are skipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Any OTLP-file exporter            | `cost:ingest` (opt-in `<harness>: "otlp"` for `claude-code`, `codex`, `grok-build`, `gemini-cli`, `factory`) | Unverified (synthetic fixtures only; off by default). OTLP/JSON-lines metric exports read from `~/.plan-visualizer/otlp/<harness>/*.jsonl` (assumed path; override `PV_OTLP_DIR`). Delta points are summed, cumulative points are differenced per series (counter reset handled), duplicates skipped. Metric names for Codex and Factory and the `cwd` / `git.branch` attribute names are assumptions. Session-level only (`computed-approx`). Mutually exclusive with the harness's native adapter. Series identity is (session, model, token label); `startTimeUnixNano` is ignored. Histogram exports are skipped with a warning. `claude-code: "otlp"` formerly behaved as off and now enables OTLP ingest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Unverified adapters with per-request records (Pi, Codex, OpenCode) write rows with
Cost Source `computed-unverified`, which the dashboard badges. Session-granularity
adapters (Grok Build, Factory Droid, OTLP, `cost:record`) write `computed-approx`,
which outranks `computed-unverified` in the trust order, so their `verified: false`
status is shown only in the matrix above, not as a per-row flag. An adapter is never
marked verified without a real sample.
Exactly one source per harness is configured in `costs.adapters`; mixing native and
otlp for one harness is rejected. Setting `"claude-code": "otlp"` also **turns the
Claude Code Stop hook capture off** (the hook skips and prints a one-line note), so
OTLP is then the only source. Before switching, confirm that the OTLP export's scope
matches the hook's (subagent sessions) and that its model-id format matches the rates
table; otherwise the same usage could be priced under two differing ids, or missed.

## Commands

- `npm run cost:ingest` reads every enabled adapter and appends rows to the
  ledger. It is idempotent: a (session, model) row is appended only when its
  total tokens exceed what the ledger already holds for that key, so re-running
  appends nothing, and a session that grew since the Stop hook ran appends one
  updated cumulative row. Only sessions whose recorded `cwd` belongs to this repo
  (or one of its worktrees) are ingested. It exits 0 even when an adapter warns;
  warnings are printed.
- `npm run cost:record -- --harness <name> --provider <name> --model <id> --in <n> --out <n> --cache-read <n>`
  records usage by hand for a harness without an adapter (Cost Source
  `computed-approx`).
- `npm run rates:check` lists stale, superseded, unverifiable and missing model
  rates (ENH-0016); it always exits 0. To refresh, an agent writes a
  `proposal.json` (per-model rates plus official-page sources) and runs
  `node tools/refresh-rates.js --diff|--apply proposal.json --target config|defaults`.
  `--target defaults` edits `tools/lib/default-rates.json` (this repo, via a PR);
  `--target config` writes changed or new models into `costs.modelRates` and
  verified ids into `costs.ratesVerified` in `plan-visualizer.config.json`. A refresh
  adds dated entries and never re-prices ledger rows. See `docs/RATE_REFRESH.md`.
- The Claude Code Stop hook runs `tools/capture-cost.js` after every turn and
  appends the cumulative usage of the session transcript.

## Configuration (`plan-visualizer.config.json`)

```json
{
  "costs": {
    "adapters": { "claude-code": "native" },
    "modelRates": {
      "my-model": { "provider": "openai", "input": 2.5, "cacheRead": 0.25, "output": 10 }
    },
    "autoIngest": false,
    "driftTolerance": 0.1,
    "ingestSinceDays": 30,
    "reportedPath": "docs/.cost-reported.json",
    "ratesMaxAgeDays": 30,
    "ratesVerified": {}
  }
}
```

- `adapters`: map of harness to `"native"`, `"otlp"` or `"off"`. Default is
  `{ "claude-code": "native" }`; everything else is off. Invalid values are off.
  `"otlp"` selects the OTLP-file adapter with that harness's mapping profile
  (`claude-code`, `codex`, `grok-build`, `gemini-cli`, `factory`; others warn and
  stay off). One source per harness: a value naming both `native` and `otlp`
  (`["native","otlp"]`, `"native+otlp"`) is rejected with a warning and enables
  neither. `cost:ingest` selects adapters from this map and does not call `detect()`.
- OTLP verification note (US-0287): `gen_ai.client.token.usage` may be a Histogram in the GenAI
  semconv (the adapter reads only sum/gauge points and warns on histograms), so confirm the real
  export shape; also confirm that OTLP session scope matches the Stop hook's scope (subagents) and
  that the model-id format matches the rates table.
- `modelRates`: per-model USD per 1M tokens, overriding or extending
  `tools/lib/default-rates.json`.
- `autoIngest` (default `false`): when `true`, `node tools/generate-plan.js` runs
  `cost:ingest` once before reading the ledger. Failures are warnings, never fatal.
- `driftTolerance` (default `0.1`): relative difference between a harness-reported
  cost and the computed cost above which a **drift** badge shows on the Costs tab
  (Cost by Model table). The badge also requires an absolute difference above
  $0.05, and compares only sessions that have a reported value (see `reportedPath`).
  Its tooltip shows both figures. The reported figure never overrides the computed one.
- `reportedPath` (default `docs/.cost-reported.json`): sidecar written by
  `cost:ingest` for harnesses that report their own session cost (e.g. Pi). The
  ledger has no column for it. Flat map `"<sessionId>|<model>"` ->
  `{ reportedCostUsd, harness, updatedAt }`, keys sorted, merge-updated and
  idempotent (a key is rewritten only when its value changes); only finite values
  > = 0 are stored. A missing, corrupt or wrong-shaped sidecar means no badges (one
  > warning, never an error); `cost:ingest` will not overwrite a corrupt sidecar (it
  > warns), so delete it to start again.
- `ratesMaxAgeDays` (default `30`): rate-table currency threshold in days; a model
  whose rates were last verified longer ago than this is reported as stale. A
  non-numeric or non-positive value falls back to `30`.
- `ratesVerified` (default `{}`): map of model id to a `YYYY-MM-DD` date recording
  when you last checked that model's rates yourself. Entries whose value is not a
  real date are ignored; a non-object value is treated as `{}`.
- `ingestSinceDays` (default `30`): sessions that started earlier than this (UTC)
  are not read.

`npm run pv:upgrade` (via `tools/migrate-config.js`) adds empty `costs.adapters`
and `costs.modelRates` blocks, `costs.autoIngest: false`, `costs.driftTolerance: 0.1`, `costs.ingestSinceDays: 30` and `costs.reportedPath`, `costs.ratesMaxAgeDays: 30` and `costs.ratesVerified: {}` to existing configs
without touching other keys.

Pi forks and branches copy earlier turns into a new file with a new session id.
Within one `cost:ingest` run the Pi adapter processes sessions earliest-start first
(file path as tiebreak) and dedupes turns across files by entry id and
timestamp + token fingerprint, so a fork contributes only its new turns. Fork file
semantics are unverified (no real sample). Entry ids dedupe only within one file;
across files turns match on the fingerprint alone, so two unrelated turns with the
same millisecond timestamp and identical token counts would collide (accepted risk).

Codex forked rollouts replay earlier `token_count` events. The Codex adapter reads
sessions the same way (earliest start first, path as tiebreak, one fingerprint set
per run) and dedupes by event timestamp + token counts. Within a file it tracks the
cumulative `total_token_usage` counter, so a turn reported as both `last_token_usage`
and a cumulative total counts once. Cached input is subtracted from `input_tokens`;
`output_tokens` is used as-is (reasoning is believed to be included in it). All of
this is from the spec's description, not a real sample, so Codex stays unverified.

## Claude Code Stop hook

Transcript assumptions (US-0274): usage is deduped per API response by
`message.id`, falling back to `requestId`, then `uuid`, keeping the entry with the
greatest `output_tokens` (one response can span several transcript entries that
repeat the same cumulative usage). Streaming partials without `output_tokens` are
skipped. Ledger rows written before this rule are not restated, so earlier sessions
may read higher than the same transcript re-read today.

As configured in `.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/to/PlanVisualizer/tools/capture-cost.js",
            "timeout": 10,
            "statusMessage": "Capturing session cost..."
          }
        ]
      }
    ]
  }
}
```

With `costs.adapters["claude-code"]` set to `"otlp"` the hook does nothing (see above).
If the Stop hook and `cost:ingest` both read the same Claude Code transcripts (the
default `native` setup) they share one session id, so a session lands once.

The other harnesses do not have a hook integration yet; only `cost:record` works
for harnesses without an adapter yet.

## Known limits

- Ledger formatting: after each append the writer runs `prettier --write` on the
  ledger. `appendRows` itself is an `O_APPEND` write, but prettier rewrites the whole
  file, so a row appended by another process (a second Stop hook, a concurrent
  `cost:ingest`) in that brief window can be lost. The next hook or ingest run
  re-appends the cumulative row, so a session self-heals; a one-off `cost:record` row
  would need re-entering. `cost:record --no-format` skips the rewrite.

## Contributing an adapter

1. Create `tools/lib/usage-adapters/<harness>.js` exporting
   `{ name, verified: false, detect(cwd), read({ sinceDate, repoRoot, cwd, stats }) }`
   returning `UsageRecord[]`. Use harness-scoped session IDs (`<name>:<native id>`)
   and apply the repo filter from `repo-filter.js`.
2. Register it in `ADAPTERS` in `tools/lib/usage-adapters/index.js`.
3. Add synthetic fixtures under `tests/fixtures/usage/<harness>/` (each starting
   with a `SYNTHETIC` marker) and a `tests/unit/usage-adapter-<harness>.test.js`
   covering a normal session, a cache-heavy session, an empty first event, a
   missing file (`measured: false`), duplicated turns, repo-filter exclusion and
   an unknown branch.
4. Add a row to the matrix above. Keep it unverified until a real sample confirms
   the format.

See `tools/lib/usage-adapters/README.md` for the adapter interface details.
