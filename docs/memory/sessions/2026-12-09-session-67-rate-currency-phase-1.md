# Session 67 (follow-up 3) — ENH-0016 Rate-Currency Design + Phase 1 (US-0295)

**Date:** 2026-12-09
**Branch:** `feature/US-0295-rates-currency-check`

## What Shipped

Phase 1 of ENH-0016 (EPIC-0052, US-0295): `rates:check`, `plan:lint` rate WARNINGs with an imperative `ACTION:` line, config keys `costs.ratesMaxAgeDays` and `costs.ratesVerified`, a Costs-tab caption, and the agent protocol `docs/RATE_REFRESH.md`. Phase 2 (US-0296, guarded `refresh-rates.js`) is pending.

## Design Decisions

- Installers refresh into their own config: only changed or new models go into `costs.modelRates`; unchanged-but-verified models go into `costs.ratesVerified`, so verification never pins prices or shadows later shipped fixes.
- A local override wins; `rates-override-superseded` fires only when rate values differ from the shipped entry valid today, not merely because `verifiedAt` is newer.
- `rates:check` and `plan:lint` both print the `ACTION:` line (installers run lint but have no startup hook). Ask once per session, no stored snooze, never fetch without a yes.
- Seeds are not stamped; day-one noise is handled by aggregating into one `rates-stale` warning. Future-dated entries may be edited by a refresh; past or current ones never.
- Ledger rows are never re-priced.

## Learnings

- `validateHistory` exists to report bad config, so it must never throw on malformed raw entries (L-0103).
- Jest tip (BUG-0265): in a worktree, put test paths **before** `--testPathIgnorePatterns`, otherwise the pattern swallows the path argument. Full run: `npx jest --testPathIgnorePatterns='/node_modules/' --modulePathIgnorePatterns='/zzz-none/'`.
