# otlp fixtures (SYNTHETIC)

Every `*.jsonl` under this directory is synthetic: hand-built OTLP/JSON-lines
`resourceMetrics` exports written from the spec's description (metric names
`claude_code.token.usage`, `gen_ai.client.token.usage`; `type` /
`gen_ai.token.type` token labels). The first line of each file is a
`{"_synthetic": true}` marker. All paths use `/example/repo`. No real OTLP export
was available, so these prove only that the adapter matches the documented
format, not the real one. The cwd and branch attributes (`cwd`, `git.branch`)
are assumed names.
