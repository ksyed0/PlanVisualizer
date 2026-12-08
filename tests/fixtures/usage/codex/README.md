# codex fixtures (SYNTHETIC)

Every file here is synthetic: written purely from the spec's description of the
Codex rollout format (`session_meta` with `cwd` and `git.branch`, `turn_context`
with `model`, `event_msg` `token_count` events whose `info` carries cumulative
`total_token_usage` and per-turn `last_token_usage`). No real Codex session was
available, so these prove only that the adapter matches the documented format,
not the real one. Each file begins with a `{"_synthetic": true}` marker line.
The `payload` envelope and the `git.branch` location are assumed.
