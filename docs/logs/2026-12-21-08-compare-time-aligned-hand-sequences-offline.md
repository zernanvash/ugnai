# Compare time aligned hand sequences offline

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-07-benchmark-five-sign-reference-matching-offline](2026-12-21-07-benchmark-five-sign-reference-matching-offline.md)

## Goal and changes

Compare five signs using the same private [archive conversions](../../research/ATTRIBUTION.md) as Log 07. In apps/web run node scripts/benchmark-sign-matching.mjs with and without --sequence. Both report confusion pairs. scripts/sign-sequence.mjs compares mirrored wrist paths, palm axes, bends and fingertip offsets with bounded dynamic time warping. lib/motion/measureHand.ts shares the continuous track selection. No training or learner integration.

## What worked

Of 34 target examples, correct / wrong / abstained changed from 20 / 7 / 7 to 21 / 5 / 8. False accepts across 422 unrelated clips fell from 121 to 26. FSL-105 improved from 113 to 16.

## What failed

Without fingertip offsets there were 85 false accepts. Adding offsets increased feature distance under a fixed threshold, so gains cannot be attributed to alignment alone. Transactional FSL regressed from 8 to 10 false accepts, including six Hello predictions. All four Two samples matched Three. A TypeScript narrowing failure was fixed with a local arrow function.

## Verification and next step

tests/measure-hand.test.mjs covers order, repeated frames, reflection, scale, dropout and invalid tips. 74 tests passed, Postgres skipped. Type check and isolated production build passed. Both modes evaluated 456 development clips with possible signer overlap.

## Follow-ups

Review Two and Three references, alternate variants and selected hands. Compare at matched recall with independent signers before considering any learner use. These exploratory results cannot validate FSL.
- [2026-12-22-01-hand-off-offline-recognition-v2-to-neon · Hand off offline recognition V2 to Neon](2026-12-22-01-hand-off-offline-recognition-v2-to-neon.md)
