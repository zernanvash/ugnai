# Hello reversal across tracking discontinuity

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion](2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion.md)

## Goal and changes

Checked Neon log 08 and updated the queue and log index. No runtime changes.

## What worked

From apps/web, node --test tests/practice-coach.test.mjs passed all 11 cases. PracticeStudio passes milliseconds to detectFrame. mediapipe.ts stores seconds for practiceCoach.ts.

## What failed

An in-memory Node probe reused makeWaveSequence({side, amplitudeX:0}) from apps/web/tests/practice-coach.test.mjs. For each of the 24 frames, add the following offset to the x coordinate of every active hand landmark.

```js
(side === "right" ? 1 : -1) * (i < 12 ? i * 0.009 : 0.35 - (i - 12) * 0.009)
```

For both hands the individual 12-frame halves returned one_cue with zero reversals. The entire attempt returned close_match with one detected jump and one reversal. In apps/web/lib/motion/practiceCoach.ts the jump clears pending motion but confirmed direction and accumulated travel survive.

## Verification and next step

Require a complete wave within a single continuous segment. Return unclear if a match requires bridging a detected discontinuity. Preserve clean fast controls and a complete wave after reacquisition. This is a synthetic control, not an estimate of human accuracy.

## Follow-ups

[Practice plan](../dictionary-practice.md)
