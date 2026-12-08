# grok-build fixtures (SYNTHETIC)

Every `signals.json` under `sessions/` is synthetic: written from the spec's
description of Grok Build (`~/.grok/sessions/<cwd>/<id>/signals.json`, and the
JSON from `grok usage <id>`). No real Grok Build session was available, so the
field names (`session_id`, `cwd`, `git_branch`, `model`, `started_at`, `usage`
with `input_tokens` / `cached_input_tokens` / `output_tokens` /
`reasoning_tokens`, optional `turns[]`, `parent_session_id`, `inherited_usage`,
per-turn `completed` / `inherited`) are all assumptions. These fixtures prove
only that the adapter matches the documented format, not the real one. Each
file carries a top-level `"_synthetic": true` marker.
