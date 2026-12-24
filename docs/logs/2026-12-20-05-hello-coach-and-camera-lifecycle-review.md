# Hello coach and camera lifecycle review

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided](2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided.md)

## Goal and changes

Review the Neon handoff. Added the findings to the [workboard](../../WORKBOARD.md). No runtime edits.

## What worked

Local home returned HTTP 200. An in-memory Node probe reused makeWaveSequence from apps/web/tests/practice-coach.test.mjs. The default 24-frame synthetic wave returned close_match.

## What failed

With amplitudeX zero, add 0.18 times frame index divided by 23 to every right hand point's x coordinate. Repeat on a fresh still sequence adding 0.18 only at index 11. Both returned close_match. The extrema and path checks in apps/web/lib/motion/practiceCoach.ts cannot distinguish these from sustained side-to-side movement. This tests the implementation's claimed feature only.

Code inspection of apps/web/app/components/PracticeStudio.tsx also found that getUserMedia and extractor initialization may resolve after cleanup. A late stream could stay live. This race has not been reproduced in a browser.

## Verification and next step

Neon should test delayed permission and initialization across exit and retry with fake tracks. Stop late tracks, dispose stale extractors and prevent stale callbacks from affecting a new attempt. Add regression cases for the two false matches alongside valid slow and fast controls. Abstain on unreliable input and keep feedback experimental pending reviewer evidence.

## Follow-ups

[Practice plan](../dictionary-practice.md)
- [2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches · Fix camera lifecycle race and Hello coach false-positive matches](2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches.md)
