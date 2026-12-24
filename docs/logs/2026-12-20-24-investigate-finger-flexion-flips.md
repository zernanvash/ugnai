# Investigate finger flexion flips

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback](2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback.md)

## Goal and changes

In apps/web/lib/motion/retargetThree.ts continue established PIP flexion across the negative atan2 boundary even with a straight knuckle. Preserve the prior parent-flexion rule. Bumped deterministicPoseClip.ts revision. Added bilateral fold, clamp flag and release checks in apps/web/tests/motion.test.mjs. Shared solver affects live retargeting too.

## What worked

CARD frame 12 right pinky PIP raw angle moved from +175 to -176 degrees. The solved step fell from 89.69 degrees to zero at the flexion limit. Across the 131 repaired clips, adjacent non-thumb PIP and DIP steps at least 60 degrees dropped from 95 to 76 with no new threshold crossings. Six clip peaks improved and none increased. 31 clips still have a finger peak at least 60 degrees.

## What failed

An unsigned segment-angle fallback raised SIX from 29.88 to 59.82 degrees. Extending prior bend to fingertips introduced a new CARD frame 38 jump. Both variants discarded. CARD still peaks at left index frame 31. MEAT frame 63 has an observed adjacent segment angle change from 48 to 123 degrees. Avoid guessing the intended handshape.

## Verification and next step

The original synthetic folded PIP test failed. npm test passed 61 with PostgreSQL skipped. From apps/web ran node scripts/diagnose-motion-repair.mjs --repaired --out ../../.cache/fold.json and compared to Log 23. No nonfinite transforms or seek errors above 0.1 degrees. Temporary local paired probe compared previous and current solver per joint and source frame. No visual or live camera validation in this pass.

## Follow-ups

Review alternate samples for MEAT and CARD with a qualified signer.
