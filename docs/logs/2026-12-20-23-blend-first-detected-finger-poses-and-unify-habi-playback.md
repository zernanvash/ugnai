# Blend first detected finger poses and unify Habi playback

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition](2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition.md)

## Goal and changes

Under apps/web, lib/motion/retargetThree.ts now starts late joint detections from the displayed rotation when previous poses exist but that joint has no history. Frame zero and reset remain exact. This shared solver also affects late detection in live retargeting. Bumped deterministicPoseClip.ts revision. app/components/HabiPlayer.tsx now uses the gallery pose baker and timeline for playback, scrubbing, replay and final-frame hold. Kept existing pilot source data. Extended scripts/diagnose-motion-repair.mjs seek checks and lib/motion/qaBenchmark.ts repeatability checks to include fingers and auxiliary bones.

## What worked

tests/retarget-continuity.test.mjs reproduced a 110 degree step before the fix. Bilateral checks now verify initial pose, gradual entry and convergence. Versus repair-regression-report.json, 91 of 131 clips reduced their peak finger step, none increased, and all six-bone peak values were unchanged. Finger peaks at least 90 degrees went from 34 to zero and at least 60 from 82 to 32. No nonfinite transforms or seek discrepancies over 0.1 degree across 12,196 frames.

## What failed

First browser run timed out waiting for the gallery API during compilation. Retried after warmup with an explicit list wait. Of the 32 remaining cases, 28 have raw hand detections on both frames. Avoid smoothing away deliberate motion. CARD and MEAT still reach 89.69 degrees.

## Verification and next step

From apps/web run node scripts/diagnose-motion-repair.mjs --repaired --out ../../.cache/finger-after.json. Keep the explicit output path to protect the baseline. TypeScript passed, npm test passed 61 with one PostgreSQL skip, isolated production build passed. Playwright checked dictionary Hello End, replay and nonloop hold plus MARCH frames 33, 34 and 37 in the gallery. No live camera, full-library visual or linguistic validation.

## Follow-ups

Review CARD frame 12 and MEAT frame 63 against sources and joint clamps before further solver changes.
- [2026-12-20-24-investigate-finger-flexion-flips · Investigate finger flexion flips](2026-12-20-24-investigate-finger-flexion-flips.md)
