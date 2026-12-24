# Fix camera lifecycle race and Hello coach false-positive matches

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-05-hello-coach-and-camera-lifecycle-review](2026-12-20-05-hello-coach-and-camera-lifecycle-review.md)

## Goal and changes

Resolved both reliability gaps flagged in [Log 05](2026-12-20-05-hello-coach-and-camera-lifecycle-review.md) while keeping **Hello / Kumusta** as the sole experimental camera practice sign and preserving the neighborhood explorer and Habi design:

1. **Token-guarded camera & extractor lifecycle ([cameraLifecycle.ts](../../apps/web/lib/motion/cameraLifecycle.ts), [PracticeStudio.tsx](../../apps/web/app/components/PracticeStudio.tsx)):**
   - Added `CameraSessionController` with monotonic session tokens and explicit `stop()` / `dispose()` invalidation.
   - If `getUserMedia()` resolves after cancel, exit, unmount, or retry, all tracks on the late stream are immediately stopped via `stopStreamTracks()`.
   - If `extractor.init()` resolves after cancel/exit/retry, both the stale extractor (`.close()`) and stream tracks are immediately torn down.
   - Guarded `requestAnimationFrame` video attachment and live tracking callbacks with `controller.isCurrent(token)`.
   - Instantiated a fresh `CameraSessionController` per `useEffect` mount so React 19 Strict Mode double-mount cleanup cannot leave a reused controller permanently disposed.

2. **Temporal movement evaluation, confidence gating, and spike rejection ([practiceCoach.ts](../../apps/web/lib/motion/practiceCoach.ts)):**
   - Added minimum tracking confidence gating (`>= 0.45`) for both pose and active hand in `assessLiveFraming` and `evaluatePracticeAttempt`.
   - Applied a 3-point temporal median filter (`temporalMedianFilter`) to normalized `xNorm`, `yAboveShoulder`, and `ext` before computing motion statistics, eliminating isolated single-frame tracking spikes (and abstaining as `unclear` when `spikeFrames / validFrames > 0.35`).
   - Replaced single-frame max height with 75th-percentile sustained height (`percentile(cleanY, 0.75)`).
   - Added bidirectional horizontal travel (`bidirectionalTravel = min(posTravel, negTravel) >= 0.16`) and sustained direction-reversal counting (`waveReversals >= 1` with `>= 0.08` shoulder-width segments) so monotonic one-way linear drift returns `one_cue` instead of `close_match`.

3. **Regression tests ([practice-coach.test.mjs](../../apps/web/tests/practice-coach.test.mjs)):**
   - Reproduced both Log 05 false positives before fixing, then verified:
     - One-way linear drift (`+0.18 * i / 23`) returns `one_cue` (not `close_match`).
     - Still sequence with isolated `+0.18` spike at frame 11 abstains as `unclear` (`checkedFeatures: []`).
     - Low hand confidence (`0.2`) and erratic alternating frame spikes abstain as `unclear`.
     - Valid slow, fast, left-hand, and right-hand waves still return `close_match`.
     - `CameraSessionController` unit tests with fake tracks and deferred promises verify delayed `getUserMedia` after exit, delayed `extractor.init()` after exit, and retry superseding an earlier pending start.

## What worked

- `npm.cmd run check` (`tsc --noEmit`): passed (`0` errors).
- `npm.cmd test`: **40 pass, 0 fail, 1 skipped** (Postgres test without `TEST_DATABASE_URL`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).
- Automated Chromium CDP QA against `http://127.0.0.1:3001` (`dev:sqlite`) passed all checks, including a live in-browser delayed-`getUserMedia` cancellation test confirming the late fake track's `.stop()` is called immediately when the user cancels during permission pending.

## What failed

- First Chromium CDP run caught a React 19 Strict Mode lifecycle bug: `PracticeStudio` initially created `CameraSessionController` outside `useEffect`, so Strict Mode's initial cleanup set `disposed = true` on the reused ref, silently cancelling subsequent camera starts. Fixed by creating a fresh controller inside `useEffect` and disposing that exact instance on cleanup; re-verified in Chromium CDP QA (`0` errors).

## Verification and next step

- Local demo URL: `http://127.0.0.1:3001`
- Pilot scope remains strictly private and limited to **Hello / Kumusta**.
- Next steps remain human/community review: archive redistribution rights confirmation, Deaf FSL expert linguistic & Habi fidelity review, and held-out human-signer evaluation of `hello-wave-v1` before expanding coverage or enabling public assessment.

## Follow-ups
- [2026-12-20-07-hello-two-frame-jump-review · Hello two frame jump review](2026-12-20-07-hello-two-frame-jump-review.md)
