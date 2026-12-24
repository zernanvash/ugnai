# Hello two frame jump review

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches](2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches.md)

## Goal and changes

Checked the prior fixes with synthetic controls using the existing helpers in apps/web/tests/practice-coach.test.mjs against apps/web/lib/motion/practiceCoach.ts. Updated the workboard and log index only.

## What worked

All nine focused tests passed with node --test tests/practice-coach.test.mjs from apps/web. A single jump produced unclear at all 24 positions. In separate 24-frame stationary sequences, replacing 12 frames with makeWaveSequence({ frameCount: 12 }) at offsets 0, 6 and 12 and resetting timestamps to i / 20 produced close_match at all three positions.

## What failed

For each start index 0 through 22, create a fresh makeWaveSequence({ amplitudeX: 0 }). Add 0.18 to x for all 21 right-hand points at start and start + 1. Run evaluatePracticeAttempt("hello", frames). Starts 2 through 20 produced close_match (19/23). The other four produced one_cue. A three-sample median can preserve two consecutive shifted observations.

## Verification and next step

Require evidence of continuous travel before reporting a match. Abstain on unsupported jumps. Test all offsets, both hands, variable frame intervals and the valid fast controls. These synthetic cases do not estimate real-world error rates. No browser or live signer validation in this review.

## Follow-ups

[Practice criteria](../dictionary-practice.md)
- [2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion · Fix two-frame tracking jump false positive and prepare expansion inventory](2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion.md)
