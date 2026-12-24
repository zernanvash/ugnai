# Minimal OKLCH dictionary design

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided](2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided.md)

## Goal and changes

Updated DESIGN.md, apps/web/app/styles.css, dictionary.tsx, components/NeighborhoodExplorer.tsx, components/EntryDetail.tsx and lib/neighborhood.mjs following the owner request.

## What worked

Bilingual search precedes six illustrated places. A compact OKLCH palette and shared sans typography carry through the dictionary. Results use dividers. Mobile detail focuses on the selected sign.

## What failed

Original map labels obscured buildings and search was below the fold. First capture caught the loading state. Waited for detail before reviewing.

## Verification and next step

Checked 320, 390, 768 and 1366 px in Chromium with reduced motion. Verified map and list, keyboard, mobile return, bilingual search, no overflow and no tracker requests during browsing. TypeScript and isolated production build passed. Owner visual review pending.

## Follow-ups

[Related change](2026-12-20-11-neon-local-ui-review-loop.md)
- [2026-12-20-12-approved-dictionary-ui-baseline · Approved dictionary UI baseline](2026-12-20-12-approved-dictionary-ui-baseline.md)
