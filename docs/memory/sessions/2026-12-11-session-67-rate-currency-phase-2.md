# Session 67 (follow-up 4) — ENH-0016 Phase 2: Guarded Rate Refresh (US-0296)

**Date:** 2026-12-11
**Branch:** `feature/US-0296-rates-guarded-refresh`

## What Shipped

Phase 2 of ENH-0016 (EPIC-0052, US-0296, TASK-0111..0114): `tools/lib/rates-proposal.js` (whole-proposal validation), `tools/lib/rates-apply.js` (pure dated-history transform), `tools/refresh-rates.js` (`--diff` / `--apply --target config|defaults`, atomic writes, `--confirm-backdate`, `--confirm-large-change <id>`), the ledger-unchanged invariant test `tests/unit/rates-refresh-ledger.test.js`, and the finished `docs/RATE_REFRESH.md`. US-0296, EPIC-0052 and ENH-0016 are Done.

## Design Decisions

- A refresh only adds dated entries (close current at D-1, open at D); stored ledger rows are never re-priced.
- The fallback model `claude-sonnet-4-6` is stamped and changed like any other model; it is never deleted, renamed or retired (replaces the earlier "never touched").
- `--diff` exit 0 is not approval; rerun `--apply` with the same flags (a back-dated proposal needs `--confirm-backdate` again).
- A changed model's proposal must resend `longContext` or the stored block (and its `_note`) is dropped. Fields whose `_note` says "inferred" / "id unverified" are stamped only when the proposal supplies that field's value.
- `--target config` rewrites the config as 2-space JSON and touches only `costs.modelRates` / `costs.ratesVerified`.

## Learnings

- L-0104: a review that ran refresh then lint on real output caught a `rates-override-superseded` false positive that fixtures missed.
- The ledger invariant test fails (2 tests) if refreshed history replaces rather than closes the old entry; verified by a throwaway mutation.
