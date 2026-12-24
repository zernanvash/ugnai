# Build synthetic recognition studio

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-22-06-freeze-v3-recognition-baseline](2026-12-22-06-freeze-v3-recognition-baseline.md)

## Goal and changes

Built the approved development-only Recognition Studio at /lab/recognition. Added page.tsx, Studio.tsx and studio.module.css under apps/web/app/lab/recognition. Shared the existing fixture generator through lib/motion/syntheticClips.mjs and preserved the scripts/evaluate-independent.mjs export. Updated WORKBOARD.md and the knowledge and log indexes.

## What worked

Frozen V3 worker scored generated samples only. All five targets matched and both unrelated and missing-hand controls abstained. Replay, pause, ranking and the separate Hello Habi preview worked in local Playwright Chromium. No camera requests or horizontal overflow at 320 and 1280 pixels. Production returned HTTP 404.

## What failed

Playwright CLI was unavailable offline, so used the installed Playwright library. Rounded plot coordinates after hydration drift and corrected a Windows encoding error. Repeated production check with graceful server shutdown after premature process exit caused a Node assertion.

## Verification and next step

89 tests passed, one Postgres skip. TypeScript, isolated production build and V3 replay passed with zero mismatches. Synthetic outcomes provide no accuracy estimate on people.

## Follow-ups

Keep real scoring and camera integration deferred pending independent consented evaluation, signer separation and Deaf FSL review.
- [2026-12-23-01-hand-off-live-recognition-preparation-to-neon · Hand off live recognition preparation to Neon](2026-12-23-01-hand-off-live-recognition-preparation-to-neon.md)
