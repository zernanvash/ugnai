# Correct Habi fingertip overcurl

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig](2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig.md)

## Goal and changes

Owner observed crooked fingers. Inspected original Blender finger islands. No adjacent digit weights were found. The same hand weights are preserved in v2. In apps/web/lib/motion/retargetThree.ts bound non-thumb DIP flexion by the observed angle between the last two segments so constrained middle joints cannot transfer excess bend to the fingertips. Updated deterministicPoseClip.ts revision and tests/motion.test.mjs. Both rigs use the shared solver.

## What worked

The bilateral straight-tip test reproduced 50 degrees of false flexion before correction. Across 131 derived clips, non-thumb finger hinge observations with input below 20 degrees and output above 60 fell from 27 to 4, all remaining cases at middle joints in YES and TEA. Hinge steps of at least 60 degrees fell from 76 to 64. No new threshold crossings. This is a geometric screen, not linguistic validation.

## What failed

Including middle joints introduced a new large jump in CORRECT. Restricted the fix to fingertips. Peak steps rose slightly for SIX (+0.42 degrees), YES (+0.25), NO SUGAR (+0.02). 31 clips still exceed the finger motion screen. Playwright close-ups of CARD frames 17 and 19 showed subtle changes. The overall handshape still needs review.

## Verification and next step

Ran private Blender weight inspection, paired Node probes and scripts/diagnose-motion-repair.mjs --repaired --rig-v2 --out ../../.cache/straight-tip.json from apps/web. No nonfinite results or seek mismatches above 0.1 degrees. npm test passed 62 with PostgreSQL skipped. TypeScript passed. No live webcam test.

## Follow-ups

Ask for the exact sign, dataset and frame. Check suspected splay and crossings against source data before further constraints.
- [2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs · Isolate Habi rest pose between gallery signs](2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs.md)
