# factory fixtures (SYNTHETIC)

Every `*.settings.json` under `sessions/` is synthetic: written from the spec's
description of Factory Droid (`~/.factory/sessions/<uuid>.settings.json` holding
one running token total per session). No real Droid session was available, so
the field names (`sessionId`, `cwd`, `gitBranch`, `model`, `startedAt`,
`tokenUsage` with `inputTokens` / `outputTokens` / `cacheCreationTokens` /
`cacheReadTokens`, `parentSessionId`) and where they live are all assumptions.
These fixtures prove only that the adapter matches the documented format, not
the real one. Each file carries a top-level `"_synthetic": true` marker.
