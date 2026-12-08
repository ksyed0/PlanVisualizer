# opencode fixtures (SYNTHETIC)

Every `.json` file under `message/` is synthetic: written purely from the spec's
description of OpenCode's message JSON layout
(`storage/message/<sessionID>/msg_*.json`, assistant messages carrying `modelID`,
`providerID`, `time.created`, `path.cwd`, `cost` and
`tokens { input, output, reasoning, cache { read, write } }`). No real OpenCode
session was available, so these prove only that the adapter matches the
documented format, not the real one. Each file carries a top-level
`"_synthetic": true` marker. The `branch` field is an assumption: OpenCode's
documented message JSON has no branch field, so fixtures invent one to exercise
the branch path (`ses_no_branch` has none).
