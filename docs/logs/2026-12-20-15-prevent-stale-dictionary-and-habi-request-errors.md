# Prevent stale dictionary and Habi request errors

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-14-show-empty-demonstration-notice-in-entrydetail](2026-12-20-14-show-empty-demonstration-notice-in-entrydetail.md)

## Goal and changes

Investigated four reported errors. In apps/web/app/dictionary.tsx, components/EntryDetail.tsx and components/HabiPlayer.tsx ignore stale network results, including stale 404s. Skip requests from discarded Strict Mode mounts. Already-started reads can finish. Camera teardown is unchanged.

## What worked

Chromium reproduced four AbortErrors with a simulated fetch observer during Hello, Practice, Back to entry and Afternoon. The same sequence after the patch produced zero AbortErrors and displayed Afternoon. A clean browser reported no errors.

## What failed

An injected data-kantu attribute on html and cz-shortcut-listen on body reproduced a separate hydration warning. No extension identity was confirmed. Left React diagnostics enabled. Parallel browser probes timed out and passed when run separately.

## Verification and next step

TypeScript and the isolated production build passed. npm test passed 45 with PostgreSQL skipped. Refresh the local page and compare an extension-free session if the hydration warning remains.

## Follow-ups

[Playback toolbar](2026-12-20-13-fix-320px-playback-toolbar-wrapping.md)
- [2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages · Separate explore dictionary entry and practice pages](2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md)
