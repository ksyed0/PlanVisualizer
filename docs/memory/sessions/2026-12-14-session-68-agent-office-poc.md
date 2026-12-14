# Session 68 — EPIC-0053 Agent Office POC (PR #1244)

**Date:** 2026-12-11 to 2026-12-14
**Branch:** `feature/EPIC-0053-agent-office` (squash-merged, deleted)

## What Shipped

A simulated 2.5D "Agent Office" spike at `docs/office/` (`index.html`, `office.js`, `scenario.js`, `mission.js`, `panels.js`, `office.css`, `assets/`).

- Sessions are characters at desks. Raised hand = needs you; red ring = stalled; idle → lounge.
- Wall screens and props carry everything Mission Control shows.
- Clicking a raised hand opens a Decision tab.
- The Plan-Status Pipeline link opens the office.

Design: `docs/superpowers/specs/2026-12-11-epic-0053-agent-office-design.md` (§7.6 Mission Control mapping; stage plan in §8).

## Design Decisions

- POC is visualization only: scripted scenario, no hooks or backend. State is a pure function of the tick (`replay(tick)`, `mission(tick, sessions)`), so Step/Reset need no extra state.
- **2.5D, not real 3D:**
  - One generated room (`room.webp`) on a fixed 1376×768 stage.
  - HTML screens are mapped onto the monitor quads with an affine `matrix()`.
  - Floor items are stacked by floor y.
- One signal per home; status never by colour alone (shapes on LEDs, CI chips, phase rows); everything clickable is a focusable button with an accessible name.
- **Quiet by default:**
  - Agent plates and bubbles are hidden (hover/focus or the Labels toggle shows them).
  - The Conductor's narration bubble stays, on his right so it doesn't cover Deploy's desk.
- Deploy sits at a reserved `STATIONS` desk by the rack, not a grid slot.
- Decision controls are rendered but disabled and labelled simulated; hand events carry `detail` (`{tool, input}` or `{options}`), the shape a live hook would fill.

## Learnings

- **Sprite art:**
  - Gemini art on a magenta backdrop, keyed with `tools/office-spike/key-sprites.py`: flood-fill from the borders, a pocket pass for enclosed key colour, then despill.
  - Seated sprites must face their desk (front-left); mirror any that don't.
- Browsers cache ES module imports: `?v=` on the page URL does not refresh them; refetch with `cache: 'reload'` or hard-refresh (L-0106).
- Parallel sessions appending PROMPT_LOG rows next to another session's new section conflict on every develop merge (L-0105).
