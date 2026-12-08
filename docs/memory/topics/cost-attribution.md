# Cost Attribution

<!-- complexity: medium -->

Branch name in `AI_COST_LOG.md` row must exactly match `Branch:` field in story for attribution to work. Costs are summed per branch then matched by exact string equality.

---

---

## Ledger and Pricing (ENH-0007, Session 67)

- `docs/AI_COST_LOG.md` has 11 columns; the new ones are Model, Provider, Harness and Cost Source. Cost is computed only by `tools/lib/pricing.js` from `costs.modelRates` merged over `tools/lib/default-rates.json` (dated `validFrom`/`validUntil` entries). Rows are priced once when written and are never re-priced by a rate refresh.
- Claude transcript dedupe key is `message.id`/`requestId` (was `uuid`); past rows were not restated.
- Non-Claude adapters (Pi, Codex, OpenCode, Grok Build, Factory, OTLP, Gemini) are off by default and unverified until US-0287 replaces the synthetic fixtures with real samples.
- `cost:ingest` writes sidecar `docs/.cost-reported.json`; the Cost by Model table shows a drift badge when every record of a session has a reported cost and it differs from the computed cost by more than `costs.driftTolerance` (default 0.15, plus a $0.05 floor).

## Cost per Point (ENH-0008, Session 67)

- Per-story `$/point` uses direct, non-estimated per-branch cost only; stories with no DoneDate, no points, no branch, a shared branch, or no real cost are excluded with a named reason. Points come from `tools/lib/tshirt.js` (`costs.tshirtPoints` overrides).
- Weekly series buckets by ISO week of `DoneDate` (median/IQR, needs n>=3); the epic column is `sum(cost)/sum(points)`.
- Every Done story needs a `DoneDate:`; `plan:lint` warns when missing or malformed. `tools/backfill-donedate.js` is dry-run by default.
