# Trace peak finger jumps to hand reacquisition

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-21-repair-habi-playback-determinism-arm-twist-continuity-and-tracki](2026-12-20-21-repair-habi-playback-determinism-arm-twist-continuity-and-tracki.md)

## Goal and changes

Reviewed the saved repair reports against the original selected clips and read the gallery and dictionary player paths. Documentation only.

## What worked

All 131 repaired clips have core-six peaks below 60 degrees. The baseline recorded 13 at or above 60 using stored decimals and 14 when rounded to whole degrees. The diagnostic seek loop compares the six arm and hand bones at source timestamps.

## What failed

34 clips still have peak finger steps of at least 90 degrees. For every one the matching raw hand was absent one frame earlier and present on the peak frame. This association does not establish cause. Examples include FSL-105 HOW ARE YOU left index at frame 66, TEN right index at 50 and MARCH left pinky at 34. The dictionary HabiPlayer still applies frames directly.

## Verification and next step

Read baseline-motion-report.json and repair-regression-report.json under ignored research/experiments/habi-library. For each repaired result with fingerPeakDeg >= 90, read outputLocation, choose leftHand or rightHand by fingerPeakBone and compare frames at fingerPeakFrame1 minus two and minus one. All 34 pairs changed from null to present. No new visual test or build.

## Follow-ups

Compare raw, derived and solved finger poses around reacquisition. Verify that missing frames do not silently restore neutral fingers or discard smoothing history. Test fast intentional handshape changes and isolated one-frame detections before changing blending. Include all driven finger bones in seek comparisons.
- [2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback · Blend first detected finger poses and unify Habi playback](2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback.md)
