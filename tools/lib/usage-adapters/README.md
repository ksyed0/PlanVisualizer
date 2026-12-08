# Usage adapters (ENH-0007)

Adapters turn a harness's local usage data into canonical `UsageRecord`s
(`harness, provider, sessionId, date, branch, model, tokens, serviceTier,
reportedCostUsd, measured, granularity`) which `pricing.js` prices.

## Interface

```js
{ name, verified, detect(cwd) -> boolean, read(opts) -> Promise<UsageRecord[]> }
```

`claude-code` also exposes `readSession(path, {sessionId, branch, date})`.

## Registry and config

`index.js` exports `ADAPTERS`, `enabledAdapters(config)` and
`resolveAdapters(config)` (`{ adapters, warnings }`; `cost:ingest` surfaces the
warnings). Modes come from `config.costs.adapters`, a map
`{ [harness]: 'native' | 'otlp' | 'off' }`. Default: `{ 'claude-code': 'native' }`,
everything else off. Invalid values are `off`. Each harness has exactly one source:
`native` selects its file/transcript adapter, `otlp` selects the OTLP-file adapter
with that harness's mapping profile (`claude-code`, `codex`, `grok-build`,
`gemini-cli`, `factory`; any other harness warns and enables nothing). A value that
names both (`['native','otlp']`, `"native+otlp"`, `"native,otlp"`) is rejected with a
warning and enables NOTHING for that harness. `gemini-cli` has no native adapter
(`native` warns, `otlp` enables it). Unverified adapters (`verified: false`) run
only when explicitly opted in.

## Repo filter

`repo-filter.js`: `listWorktrees(repoRoot)` (`git worktree list --porcelain`,
includes `.claude/worktrees/*`; `[repoRoot]` if git fails) and
`belongsToRepo(sessionCwd, repoRoot, worktrees)` (real-path prefix match with a
separator boundary, so `/x/repo-old` is not `/x/repo`). Claude `read()` applies
it using the `cwd` recorded in each transcript.

## claude-code `read(opts)`

Scans `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<project>/*.jsonl`
(top-level only; `subagents/` excluded, as in the Stop hook). Options:
`sinceDate`, `cwd` (repo root), `repoRoot`, `worktrees`, `projectsDir`, `stats`.
The repo filter is mandatory: with neither `repoRoot` nor `cwd`, the root defaults to the git toplevel of `process.cwd()` (or `process.cwd()` if git fails), so other projects' sessions are never ingested. Worktrees that were pruned or live outside the tree no longer appear in `git worktree list`, so their sessions are excluded. Outside a git repository the root falls back to `process.cwd()`, so run `cost:ingest` from the repository root.

Dedupe (US-0274): one API response can be split across several transcript entries
with different `uuid`s but the same `message.id` / `requestId`, each repeating the
same cumulative `usage`. `readSession` dedupes by `message.id`, falling back to
`requestId`, then `uuid` (only when neither exists), and keeps the entry with the
greatest `output_tokens` (final streamed usage). Ledger rows written before this
rule are not restated, so history may sit higher than the same session re-read now.

Session date is the first entry's UTC timestamp, falling back to file mtime; a session that started before `sinceDate` is skipped even if it continued after it.
Branch and cwd come from the first transcript lines carrying them. Sessions
without a branch are skipped.

Pass an optional `stats` object to receive counts:
`stats.sessions` (read), `stats.skippedOtherRepo`, `stats.skippedNoBranch`, `stats.skippedNoCwd` (empty or cwd-less files).
The return value stays a plain `UsageRecord[]`.

## pi `read(opts)`

Unverified (synthetic fixtures). Scans `<PI_CODING_AGENT_DIR or ~/.pi/agent>/sessions/**/*.jsonl`
(override with `sessionsDir`). One record per assistant message and per
`compaction` entry with usage; `cacheWrite` maps to the 5m bucket; `cost.total`
(> 0) is carried as `reportedCostUsd` (never used for pricing). Repeated turns
in branched sessions, and turns copied into a forked session file, are deduped (sessions are read earliest-start first, path as tiebreak, sharing one fingerprint set per `read()`; fork semantics unverified; entry ids dedupe within a file only, so an unrelated turn with identical timestamp and counts in another file would collide: accepted risk) by timestamp + token fingerprint. In-repo sessions older than `sinceDate` still seed that dedupe but emit nothing (and are not counted in `stats.sessions`); out-of-repo ones never seed it. Session ids
are `pi:<header id>`. The branch comes from the header's `gitBranch` / `branch`;
sessions without one are skipped (`stats.skippedNoBranch`). Opt in with
`costs.adapters.pi = "native"`.

## codex `read(opts)`

Unverified (synthetic fixtures). Scans `<CODEX_HOME or ~/.codex>/sessions/**/rollout-*.jsonl`
(override with `sessionsDir`). One record per `token_count` turn (null `info` is
ignored). `input = input_tokens - cached_input_tokens` (never negative),
`cacheRead = cached_input_tokens`, `output = output_tokens` as-is (reasoning is
believed to be included, so it is not added again), no cache-write bucket. The
per-turn `last_token_usage` is the record when present, otherwise consecutive
cumulative `total_token_usage` values are differenced; an unchanged cumulative
total is a repeat and is skipped, so nothing double counts. Replayed events in
forked rollouts are deduped by timestamp + token fingerprint across files
(earliest start first, path as tiebreak; in-repo sessions older than `sinceDate` still seed the dedupe but emit nothing and are not counted in `stats.sessions`). Session ids are `codex:<session_meta id>`;
provider is `openai`. Assumed (unverified) locations: `cwd` and `git.branch` in
`session_meta`'s `payload`, `model` in `turn_context`'s `payload`; sessions without
a branch are skipped (`stats.skippedNoBranch`). Events lacking a timestamp are not
fingerprinted, so a fork replaying them would double count. Model ids not in the
rates table (e.g. `gpt-5-codex`) price as `fallback` unless mapped via
`costs.modelRates`. Opt in with `costs.adapters.codex = "native"`.

## opencode `read(opts)`

Unverified (synthetic fixtures); the whole layout below is **assumed** until a real
sample confirms it. Primary source: message JSON files
`<XDG_DATA_HOME or ~/.local/share>/opencode/storage/message/<sessionID>/*.json`
(override with `storageDir`). One record per assistant message (user messages carry
no `tokens` and are skipped), granularity `request`. `input = tokens.input`,
`cacheRead = tokens.cache.read`, `cacheWrite5m = tokens.cache.write`,
`output = tokens.output + tokens.reasoning` (reasoning is billed as output; assumes
OpenCode's `output` excludes it). `cost` is carried as `reportedCostUsd` only when
greater than 0 (`cost: 0` means unknown and leaves it null); it never overrides the computed
cost. Provider is `providerID`; session ids are `opencode:<sessionID>` (directory
name). Messages are deduped across the whole `read()` by message id (timestamp + token
counts only when a message has no id; earliest session first, session id as tiebreak; in-repo sessions older than `sinceDate` still seed the dedupe but emit nothing). OpenCode's documented
message JSON has no branch field: the adapter reads an assumed optional `branch`,
`gitBranch` or `path.branch`, and sessions without one are skipped
(`stats.skippedNoBranch`), so real sessions may all be skipped until a branch
source is verified. Secondary, best-effort: when `<data dir>/opencode.db` exists
the `sqlite3` CLI is run read-only (`-readonly -json`, no shell, 5s timeout) over
an assumed `message(id, session_id, data)` table and merged with the JSON files;
a missing CLI or failing query adds a warning (`opts.warnings` / `stats.warnings`)
and JSON-only reading continues. Model ids not in the rates table price as
`fallback` unless mapped via `costs.modelRates`. Opt in with
`costs.adapters.opencode = "native"`.

## grok-build `read(opts)`

Unverified (synthetic fixtures); the whole layout below is **assumed** until a real
sample confirms it. Sources: `grok usage <id>` JSON when the `grok` binary is on PATH
(execFile with an args array, no shell, 5s timeout; inject `exec` in tests, `cli: false`
disables it), else `~/.grok/sessions/**/signals.json` (override with `sessionsDir`;
the spec names no env var). `signals.json` is always read for the session's `cwd`,
`git_branch` (sessions without one are skipped, `stats.skippedNoBranch`), `model` and
`started_at`. A missing binary (ENOENT) is silent and probed once; any other failure or
unusable output adds a warning (`opts.warnings` / `stats.warnings`) and that session
falls back to `signals.json`. `input = input_tokens - cached_input_tokens` (never
negative), `cacheRead = cached_input_tokens`, `output = output_tokens + reasoning_tokens`
(both assumptions). Records are `granularity: 'session'` (priced `computed-approx`), one
per (session, model); session ids are `grok-build:<session_id>`; provider is `xai`.
Inherited history on resume/fork is not double counted: turns flagged `inherited` are
dropped, a turn id (or timestamp + token fingerprint) already counted under an earlier
session is dropped (earliest start first, path as tiebreak, state shared across the
whole `read()`), and in totals mode `inherited_usage` is subtracted, else the
`parent_session_id` session's own totals (assumes the fork's totals contain the parent's
at fork time; when the parent has only `turns` (no totals) and the child has totals but no
`inherited_usage`, nothing is subtracted and the inherited part counts again). Sessions older
than `sinceDate` still seed the replayed-turn dedupe but emit nothing. A session killed mid-turn counts completed turns only (`completed: false`
or usage-less turns are ignored). No Grok model is in `default-rates.json`, so map one
via `costs.modelRates` or rows price as `fallback`. Opt in with
`costs.adapters["grok-build"] = "native"`.

## factory `read(opts)`

Unverified (synthetic fixtures); the whole layout below is **assumed** until a real
sample confirms it. Source: `~/.factory/sessions/<uuid>.settings.json` (flat directory;
override with `sessionsDir`; the spec names no env var), one running token total per
session: `tokenUsage.{inputTokens, outputTokens, cacheCreationTokens, cacheReadTokens}`,
plus assumed `sessionId`, `cwd`, `gitBranch`, `model`, `startedAt` and `parentSessionId`
fields. If the real file has no `cwd` or branch, sessions are skipped
(`stats.skippedNoCwd` / `stats.skippedNoBranch`), never guessed. Tokens map straight
across (input assumed uncached-only; thinking tokens assumed inside `outputTokens`).
Records are `granularity: 'session'` (priced `computed-approx`), ids are
`factory:<sessionId>` (file name if none). Provider is the `provider` field, else derived
from the model id (claude, gpt/o-series, gemini, grok), else `unknown`. Factory bills in
credits, not USD: `reportedCostUsd` is always null and no credits field is read. The
settings file is a snapshot of cumulative totals, so the record is the totals themselves;
the same session id in two files keeps the larger total (ties: first file by name). A fork
is assumed to inherit its parent's totals (marker `parentSessionId`, unverified), which
are subtracted per bucket, never below zero (caveat: the parent's FINAL totals, not its totals at fork time, so a parent that kept running after the fork undercounts the fork, floored at 0); every parsed file seeds that lookup even when
before `sinceDate`, in another repo or without a branch. Malformed files are skipped with
a warning (`opts.warnings` / `stats.warnings`); `readSession` of a missing file returns one
`measured: false` record. Opt in with `costs.adapters.factory = "native"`.

## otlp-file `read(opts)` and gemini-cli

Unverified (synthetic fixtures); the whole layout below is **assumed** until a real
export confirms it. `otlp-file.js` exports `forHarness(name)`, one adapter per
profile in `otlp-profiles.js` (`claude-code`: `claude_code.token.usage`, `type`
input/output/cacheRead/cacheCreation; `grok-build`: `grok_code.token.usage`;
`gemini-cli`: `gen_ai.client.token.usage`, `gen_ai.token.type`; the `codex` and
`factory` metric names and all non-Claude label values are assumptions). `gemini-cli.js`
is `forHarness('gemini-cli')`. Source: OTLP/JSON-lines `resourceMetrics` exports at
`<otlpDir>/<harness>/*.{jsonl,ndjson,json}` (`otlpDir` option, else env `PV_OTLP_DIR`,
else `~/.plan-visualizer/otlp`; the spec names no path; the `files` option replaces
discovery). Each point's session id, model, token type, `cwd` and git branch come from the
profile's attribute names (resource attributes under data-point attributes; `cwd` /
`working_directory` and `git.branch` / `vcs.ref.head.name` are assumed, normally set through
`OTEL_RESOURCE_ATTRIBUTES`). The repo filter is mandatory: a session without a cwd, outside
the repo, or without a branch is skipped and counted (`stats.skippedNoCwd` /
`skippedOtherRepo` / `skippedNoBranch`), never ingested unfiltered.

Temporality is explicit: DELTA points are summed; CUMULATIVE points are differenced per
(session, model, token type) series in time order (first point in full; a drop is a counter
reset and counts in full); a `gauge` is treated as a cumulative snapshot (assumed); a `sum`
with unspecified temporality is skipped with a warning. A repeated series + `timeUnixNano` is
skipped (`stats.skippedDuplicate`), across all files of the read. Records are one per
(session, model), `granularity: 'session'` (priced `computed-approx`), dated at the
session's first point, and are whole-session totals (cumulative snapshots, so incremental
ingest cannot double count): a session whose first point is before `sinceDate` is not emitted,
but its points still count toward that session's total and dedupe. Thinking tokens (Gemini
`thought` / `thinking`, Grok `reasoning`) are ADDED to output; Codex cached tokens are
subtracted from input for Codex (`cached_input`), Gemini (spec rule) and Grok (matching the
native adapter's assumption). Session ids are `<harness>:<id>`, except `claude-code`, which stays un-namespaced
so the Stop hook and legacy rows share a key. Models not in the rates table price as `fallback`.
`readSession(file)` of a missing file returns one `measured: false` record. Series identity is (session, model, token label), narrower than OTel's full attribute set, and
`startTimeUnixNano` is ignored; a session that started before `sinceDate` and is still running is
not re-emitted. Histogram metrics are skipped with a warning. Mode strings are trimmed and
case-folded; invalid values warn and turn the harness off. Opt in with
`costs.adapters.<harness> = "otlp"` (instead of `native`, never both; `claude-code: "otlp"` used
to behave as off).

## Stubs

`stubs/antigravity.js` and `stubs/warp.js` are `{ verified: false, stub: true,
detect: () => false }`; `read()` throws `NotImplemented`, pointing at
`npm run cost:record` for manual recording.

## Adding an adapter

1. Create `<harness>.js` exporting the interface above (set `verified`
   honestly; cite fixtures).
2. Append it to `ADAPTERS` in `index.js`.
3. Add tests with redacted fixtures under `tests/fixtures/usage/<harness>/`.
