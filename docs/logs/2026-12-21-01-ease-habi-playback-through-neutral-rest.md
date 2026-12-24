# Ease Habi playback through neutral rest

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs](2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs.md)

## Goal and changes

The owner requested a seamless rest-to-sign-to-rest loop. In apps/web/lib/motion/deterministicPoseClip.ts solve a neutral hands-down pose with no landmarks, reset before baking the actual clip, then interpolate local rotations with a smoothstep weight. Ease facial expressions toward zero. Gallery SignLibraryGallery.tsx and dictionary HabiPlayer.tsx use the same presentation clock. Keep original frame times, diagnostics and source data separate.

## What worked

At 1x each transition lasts 0.45 seconds. The first and last source frames retain their full intervals. Looping meets at neutral with zero easing slope. Non-loop playback finishes at rest. Manual scrubbing adds the lead-in offset to show exact source frames. Replay starts at rest.

## What failed

First browser run timed out waiting for the gallery list during startup. Retried with explicit readiness waits. This does not address tracking errors inside signs. Review overlays and frame numbers still refer to source frames during easing.

## Verification and next step

Added tests/deterministic-playback.test.mjs coverage for the boundary, non-loop finish and unchanged source samples. npm test passed 64 with PostgreSQL skipped. TypeScript passed. Rechecked 131 v2 clips with diagnose-motion-repair.mjs. No nonfinite results or seek differences over 0.1 degrees. Playwright checked HOW_MANY in the v2 gallery around the wrap from 75 to 1.

## Follow-ups

Assess pacing with learners before adjusting the duration.
- [2026-12-21-02-assign-neon-private-habi-animation-refinement · Assign Neon private Habi animation refinement](2026-12-21-02-assign-neon-private-habi-animation-refinement.md)
