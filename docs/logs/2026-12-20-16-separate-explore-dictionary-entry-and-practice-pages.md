# Separate explore dictionary entry and practice pages

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors](2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors.md)

## Goal and changes

The owner requested shorter, focused pages and predictable navigation. Under apps/web/app, page.tsx and NeighborhoodExplorer now lead to dictionary/page.tsx. The dictionary.tsx filters expand inline. dictionary/[id]/page.tsx and EntryDetail separate the sign from practice/[id]/page.tsx and PracticeStudio. SiteHeader, navigation.ts, LearnClient and styles.css share routes, layout and return links. Updated DESIGN.md, WORKBOARD.md, docs/README.md and docs/handoff.md.

## What worked

lib/dictionary.mjs counts matching entries and limits browser pages to 12 while preserving the default search API. tests/dictionary.test.mjs checks all 53 entries, filtered counts and plain demonstration records. Old entry links preserve lesson context. Camera practice stays private and opt-in.

## What failed

SQLite clip rows initially failed server serialization. Copying each record to a plain object fixed Hello. Early taps during hydration were ignored. Filter and camera controls now wait for initialization. The first browser check for pagination matched Hello on page two before navigation completed. Waiting for the new URL and checking the row count resolved the test ambiguity.

## Verification and next step

npm test passed 46 checks with the PostgreSQL integration skipped. npm run check and isolated npm run build passed. Chromium checked Explore, results and Hello widths at 320, 390, 768 and 1366 pixels. At 320 pixels, Kumusta search opened Hello, simulated camera denial returned to the sign and then the same results. Applying the pilot filter from page two returned one entry on page one. Verified legacy lesson redirect and browse-only practice redirect. Real camera and hosted data were not exercised.

## Follow-ups

Observe first-time learners using the map, filters and return actions on physical phones.
- [2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon · Assign interactive encyclopedia sprint to Neon](2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon.md)
