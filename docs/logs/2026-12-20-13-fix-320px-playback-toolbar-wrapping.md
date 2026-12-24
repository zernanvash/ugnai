# Fix 320px playback toolbar wrapping

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-12-approved-dictionary-ui-baseline](2026-12-20-12-approved-dictionary-ui-baseline.md)

## Goal and changes

Fixed mobile playback toolbar crowding/overflow at `320px` in [styles.css](../../apps/web/app/styles.css) for both the Habi 3D player (3 buttons) and Demonstrations player (5 buttons) inside [EntryDetail.tsx](../../apps/web/app/components/EntryDetail.tsx).

Inside `@media (max-width: 760px)`, `.player-controls-group` previously forced `display: grid; grid-template-columns: repeat(5, minmax(0, 1fr))`. At `320px`, each track shrank to `44.8px`, squeezing icon+label buttons (`Play`, `Replay`, `Loop`), crushing SVG icons down to specks, and leaving two empty columns in the 3-button Habi toolbar.

Replaced the fixed 5-column mobile grid with a wrapping flex row (`display: flex; flex-wrap: wrap; width: 100%; gap: 4px;`), gave `.player-controls-group .player-btn` `flex: 1 0 auto; padding: 0 8px;`, and added `flex-shrink: 0` on `.player-controls-group .player-btn svg`. Preserved the approved OKLCH palette, compact barangay explorer, Habi framing, review notices, and desktop inline layout.

## What worked

Verified in headless Chrome against `http://localhost:3001/?fixture=1&entry=hello` at `320×800` and `1440×900`:
- At `320×800`: zero horizontal page overflow (`scrollWidth: 320`), zero toolbar overlaps or overflows, all buttons `>= 44×44px`, and all SVG icons rendered at full `16px` width. Habi's 3 controls (`Play`, `Replay`, `Loop`) fill one row cleanly (`71.1px`, `84.9px`, `76px`); Demonstrations' 5 controls wrap cleanly across two rows (`Play`, `Replay`, `Step back`, `Step forward` on row 1; `Loop` on row 2).
- At `1440×900`: both toolbars remain on a single inline row with zero regressions.
- Keyboard focus and review/private-pilot notices (`Private Pilot Preview · Pending Deaf FSL & Fidelity Review`, `Expert Validated` simulated status) remain intact.

## What failed

No failures observed.

## Verification and next step

- `npm.cmd run check` (`tsc --noEmit`) in `apps/web`: passed.
- `npm.cmd test` in `apps/web`: 45/45 passed (1 PostgreSQL test skipped locally).
- `npm.cmd run build`: skipped to avoid disturbing the running preview server on `localhost:3001` (per [DESIGN.md](../../DESIGN.md)).
- Headless Chrome verification at `320×800` and `1440×900`: passed.

## Follow-ups
