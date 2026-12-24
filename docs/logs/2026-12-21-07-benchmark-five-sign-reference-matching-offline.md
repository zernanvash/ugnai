# Benchmark five sign reference matching offline

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-04-private-sign-dictionary-and-assessment-pilot](2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md)

## Goal and changes

Added apps/web/scripts/benchmark-sign-matching.mjs for private development comparisons using existing conversions. See [archive attribution](../../research/ATTRIBUTION.md). Compared wrist spans, height and finger bends against separate Hello, Thanks, One, Two and Three templates per dataset. No training, exports or live integration.

## What worked

Ran node scripts/benchmark-sign-matching.mjs from apps/web on 456 alternatives. Of 34 target examples, 20 matched, 7 were wrong and 7 received no prediction.

## What failed

False matches on unrelated labels occurred for 8/84 Transactional FSL and 113/338 FSL-105 samples. All four Transactional TWO alternatives were misidentified.

## Verification and next step

The script exited successfully. Development samples may share signers with references. These results cannot establish performance on new learners. Compare motion timing and hand orientation with appropriate permissions before considering a learner trial.

## Follow-ups

Keep recognition separate from execution feedback. Require independent signers and Deaf FSL educator review.
- [2026-12-21-08-compare-time-aligned-hand-sequences-offline · Compare time aligned hand sequences offline](2026-12-21-08-compare-time-aligned-hand-sequences-offline.md)
