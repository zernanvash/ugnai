# Show empty demonstration notice in EntryDetail

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-12-approved-dictionary-ui-baseline](2026-12-20-12-approved-dictionary-ui-baseline.md)

## Goal and changes

Removed the outer `clips.length > 0 &&` conditional around `<div className="demos-section">` in [EntryDetail.tsx](../../apps/web/app/components/EntryDetail.tsx). Previously, wrapping `.demos-section` in `clips.length > 0 &&` hid the `Demonstrations` heading and made [SignPlayer.tsx](../../apps/web/app/components/SignPlayer.tsx)'s `"No demonstration available yet."` empty state unreachable for entries with zero clips (23 of 24 fixture entries), violating the [DESIGN.md](../../DESIGN.md) empty-state rule and leaving the inner `clips.length > 0` guard on `.demos-count` redundant.

Keeping `.demos-section` rendered unconditionally preserves the `Demonstrations` heading and empty-state notice when `clips.length === 0` without showing a `0 clips` badge, while leaving entries with clips, Habi framing, review notices, and camera behavior unchanged.

## What worked

Verified in headless Chrome against `http://localhost:3001/?fixture=1` at both `1440×900` and `320×800`:
- `Afternoon` / `Hapon` (`0` clips): renders category pill (`Parts of the Day`), place pill (`Tindahan · Inumin at Araw-araw`), bilingual heading, definition, browse-only notice, `Demonstrations` heading, and `"No demonstration available yet."` notice with no `.demos-count` badge and zero horizontal overflow (`scrollWidth: 1425` at `1440px`, `320` at `320px`). At `320×800`, opening the entry focuses `#detail-heading` and clicking `All results` restores focus to the `Afternoon` row.
- `Hello` / `Kumusta` (`2` clips): renders `Watch Habi (Private Pilot)` preview/notice, `Demonstrations` heading with `2 clips` count, 2-clip demonstration switcher, 9-button playback toolbar, and simulated `Expert Validated` review badge with zero horizontal overflow at both widths.

## What failed

No failures observed.

## Verification and next step

- `npm.cmd run check` (`tsc --noEmit`) in `apps/web`: passed.
- `npm.cmd test` in `apps/web`: 45/45 passed (1 PostgreSQL test skipped locally).
- `npm.cmd run build`: skipped to avoid disturbing the running preview server on `localhost:3001` (per [DESIGN.md](../../DESIGN.md)).
- Headless Chrome verification at `1440×900` and `320×800`: passed.

## Follow-ups
- [2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors · Prevent stale dictionary and Habi request errors](2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors.md)
