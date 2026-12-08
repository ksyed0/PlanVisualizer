# claude-code fixture: session-mixed-model.jsonl

Redacted Claude Code transcript used by `tests/unit/usage-adapter-claude-code.test.js`.
JSONL has no comments, so provenance is documented here.

## Source and redaction

Derived from a real local transcript (main transcript, not `subagents/`) that
switched from `claude-opus-4-7` to `claude-sonnet-4-6`. Only the fields the
adapter reads were kept: `type`, `uuid`, `sessionId`, `cwd`, `gitBranch`,
`timestamp`, `message.model`, `message.usage`. All message content, tool
inputs/outputs, file paths and user text were dropped. `uuid` values were
replaced with sequential fake ids, `sessionId` with a fixed fake UUID,
`cwd` with `/example/repo`, `gitBranch` with `feature/example`. Usage numbers and
timestamps are real. Unneeded usage sub-fields (`iterations`, `server_tool_use`,
`inference_geo`, `speed`) were dropped.

## Lines (file order)

| uuid suffix | model      | origin                                                    |
| ----------- | ---------- | --------------------------------------------------------- |
| 101         | opus-4-7   | real; cache_creation is 1h-only                           |
| 102         | sonnet-4-6 | real; 1h-only                                             |
| 103         | sonnet-4-6 | real; has cache_read                                      |
| 103 (again) | sonnet-4-6 | real duplicate-uuid line (copy of the line above)         |
| 105         | sonnet-4-6 | synthetic streaming partial: `output_tokens` removed      |
| 104         | sonnet-4-6 | real                                                      |
| 106         | sonnet-4-6 | synthetic: cache_creation set to 5m=1000 / 1h=500         |
| 107         | opus-4-7   | synthetic: `cache_creation` object removed (legacy shape) |
| 108         | (none)     | synthetic: `message.model` removed                        |

Synthesised lines carry `"_synthetic": true`.

## Real data limitations

Every real line with a `cache_creation` object had the whole cache write in the
**1h** bucket (5m = 0); no real line had a non-zero 5m value, and none had both
buckets non-zero. The 5m/1h-split line (106) and the legacy line without a
`cache_creation` object (107) are therefore synthetic. Two distinct real models
(opus-4-7, sonnet-4-6) were present, so no model ID was altered.

## session-split-response.jsonl (synthetic)

Fully synthetic (every line carries `"_synthetic": true`); used by the
message-id dedupe tests in `tests/unit/usage-adapter-claude-code.test.js`.
One API response can be split across several transcript entries with different
`uuid`s but the same `message.id` / `requestId`, each repeating the same
cumulative `usage`. The adapter dedupes by `message.id`, then `requestId`, then
`uuid`, keeping the entry with the greatest `output_tokens`. Ledger rows written
before this rule are not restated.

| uuid suffix | message.id | requestId | output   | expectation                         |
| ----------- | ---------- | --------- | -------- | ----------------------------------- |
| 201-203     | msg_A      | req_A     | 20/75/40 | one record, output 75 (the largest) |
| 204         | msg_B      | req_B     | 30       | distinct id, counted                |
| 205-206     | (none)     | req_C     | 11/22    | requestId fallback, output 22       |
| 207 (twice) | (none)     | (none)    | 7        | uuid fallback, counted once         |
| 208         | (none)     | (none)    | 9        | different uuid, counted             |
