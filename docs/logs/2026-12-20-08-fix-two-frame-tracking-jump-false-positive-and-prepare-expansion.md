# Fix two-frame tracking jump false positive and prepare expansion inventory

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-07-hello-two-frame-jump-review](2026-12-20-07-hello-two-frame-jump-review.md)

## Goal and changes

Resolved the two-frame tracking jump false positive reproduced in [Log 07](2026-12-20-07-hello-two-frame-jump-review.md) while preserving natural fast waves, variable frame intervals, and both-hand symmetry, and prepared the future sign expansion shortlist without enabling any unvalidated practice signs:

1. **Time-aware jump rejection & continuous multi-step wave verification ([practiceCoach.ts](../../apps/web/lib/motion/practiceCoach.ts)):**
   - Recorded per-sample timestamps (`t`) and computed clamped frame intervals (`dt ∈ [0.016, 0.25]s`).
   - Excluded discontinuous tracking jumps (`stepDist > 0.50` shoulder-widths OR `stepSpeed > 9.5` shoulder-widths/sec) from continuous path, lateral span, bidirectional travel, and wave reversal counts, resetting pending wave segments on any jump and tracking `jumpSteps`.
   - Required continuous multi-step travel (`MIN_SEGMENT_STEPS = 2` consecutive non-jump steps AND `>= 0.08` shoulder-widths per half-wave) before confirming a wave direction or reversal, so 2-frame and 3-frame boxcar glitches can never establish a wave.
   - Updated `temporalMedianFilter` endpoints to clamp only sharp endpoint jumps (`> 0.28` sw) while preserving smooth natural endpoints so standalone short fast waves retain their first/last continuous step.
   - Abstains as `unclear` with `checkedFeatures: []` when `totalPath < 0.12` (including stationary clips with 1-, 2-, or 3-frame jumps) or `jumpSteps / validFrames > 0.25`.

2. **Regression tests ([practice-coach.test.mjs](../../apps/web/tests/practice-coach.test.mjs)):**
   - Reproduced Log 07 failures before fixing, then verified:
     - 2-frame `+0.18` jump across **all 23 offsets (`0..22`)** on **both right and left hands** (46 cases) → `unclear` (`checkedFeatures: []`).
     - 3-frame `+0.18` boxcar jump and smaller 2-frame `+0.09` jump on both hands → never `close_match`.
     - Valid 12-frame fast waves embedded at offsets `0`, `6`, `12` in 24-frame clips (both hands) and standalone 12-frame fast waves → `close_match`.
     - Variable frame intervals (`30–85 ms`) for valid waves → `close_match`, and for 2-frame jumps → `unclear`.

3. **Future sign expansion inventory ([dictionary-inventory.md](../dictionary-inventory.md)):**
   - Added a strictly disabled shortlist of the next 5 candidate signs (`thanks`, `one`, `two`, `three`, `morning`) plus missing-concept dataset candidates (`YES`, `NO`, `BREAD`, `EGG`, `RICE`), explicit non-candidate exclusions (`FISH`/`CHICKEN`/`SHRIMP`/`CRAB` food labels and `LIGHT` color label), proposed observable features for educator review, and the expansion gate checklist.
   - Kept **Hello / Kumusta** (`hello`) as the sole private experimental practice sign.

## What worked

- `npm.cmd run check` (`tsc --noEmit`): passed (`0` errors).
- `npm.cmd test`: **42 pass, 0 fail, 1 skipped** (Postgres test without `TEST_DATABASE_URL`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).

## What failed

- During the first test run after adding `MIN_SEGMENT_STEPS = 2`, the standalone 12-frame fast wave briefly returned `one_cue` because unconditional endpoint median clamping flattened its first/last step; switching endpoint clamping to trigger only on sharp jumps (`> 0.28` sw) preserved the standalone fast wave while keeping all 46 two-frame jump offsets at `unclear`.
- Synthetic tests do not substitute for live human-signer validation or Deaf FSL educator review.

## Verification and next step

- Automated checks verified (`check`, 42/42 `test`, `build`).
- Remaining human/community gates before expanding beyond `hello` or enabling public playback/assessment: confirm archive redistribution rights, complete Deaf FSL expert linguistic & Habi fidelity reviews, and run held-out human-signer evaluation on `hello-wave-v1`.

## Follow-ups
- [2026-12-20-09-hello-reversal-across-tracking-discontinuity · Hello reversal across tracking discontinuity](2026-12-20-09-hello-reversal-across-tracking-discontinuity.md)
