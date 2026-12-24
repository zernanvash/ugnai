# Tracking accuracy and lightweight performance upgrades

- **ID**: `2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades`
- **From**: [2026-12-18-20-lightweight-tracking-diagnosis](2026-12-18-20-lightweight-tracking-diagnosis.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Implement all 7 prioritized lightweight tracking accuracy and performance improvements identified in [2026-12-18-20-lightweight-tracking-diagnosis](2026-12-18-20-lightweight-tracking-diagnosis.md), keeping everything browser-based and local, preserving Habi's character design, and benchmarking before/after metrics without proceeding to sign recognition prematurely.

## Before vs. After Benchmark (`node apps/web/scripts/benchmark-motion.mjs`)

| Metric | Before | After | Delta |
| --- | ---: | ---: | --- |
| Aspect-ratio depth error (`1280×720` vs `1280×1280`) | `121.53` units (`-211.32` vs `-89.79`) | **`0.00` units** (`-212.97` vs `-212.97`) | **-100%** |
| Edge-on palm rotation depth drift (`75px` vs `15px`) | `104.17` units (`-211.32` vs `-107.15`) | **`0.00` units** (`-212.97` vs `-212.97`) | **-100%** |
| Live static-hold jitter RMS (% of shoulder width) | `0.951%` (12-frame rolling window) | **`0.736%`** (One Euro adaptive) | **-22.6%** |
| Live per-frame normalization + filter p95 latency | `1.086 ms` | **`0.407 ms`** | **2.7× faster** |
| Fast 4-frame finger pulse peak retention | `58.6%` (SG7) | **`69.9%`** (One Euro) | **+11.3 pts** |
| Fast finger pulse peak timing error | `0 frames` | **`0 frames`** | Maintained |
| Cross-body hand swaps (label flip + wrist occlusion) | `14 / 40` (naive label) | **`0 / 40`** (`HandIdentityTracker`) | **-100%** |

## Changes Implemented (in Priority Order)

1. **Aspect-ratio isotropic coordinates** (`apps/web/lib/motion/types.ts`, `apps/web/lib/motion/normalize.ts`):
   - Passed intrinsic `videoWidth`/`videoHeight` through `RawLandmarkFrame`, `MotionClip`, `normalizeClip()`, and `LiveNormalizer`.
   - Scaled normalized Y by `aspect = videoHeight / videoWidth` so `(x, y_depth, z_up)` are isotropic in image-width units across `16:9`, `4:3`, `1:1`, and `9:16`.
   - Preserved raw `[0..1]` overlay coordinates for exact canvas alignment.
2. **Unique video frame processing & decoupled scheduling** (`apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`):
   - Decoupled MediaPipe inference from the 60 fps Three.js render loop using `requestVideoFrameCallback` (with `video.currentTime` fallback guard) so duplicate frames are never re-inferred.
   - Recorded actual elapsed media timestamps (`t = mediaTime - startMediaTime`) and drove clip playback by elapsed time.
   - Added live telemetry HUD (`eff fps`, `p95 ms`, `dup skipped`, `Pose/L/R` confidences).
3. **One Euro adaptive filtering** (`apps/web/lib/motion/oneEuro.ts`, `apps/web/lib/motion/normalize.ts`):
   - Implemented timestamp-aware `OneEuroScalar` and scale-invariant `OneEuroMotionFilter` (velocity normalized by shoulder width `350` units) paired with O(1) `LiveNormalizer`.
   - Automatically resets on `null` dropout gaps so reacquisition snaps cleanly without stale lag.
   - Preserved centered 7-point Savitzky-Golay (`smoothLandmarkTrack`) for offline uploaded video comparison.
4. **Persistent hand identity during crossings** (`apps/web/lib/motion/handTracker.ts`, `apps/web/lib/motion/mediapipe.ts`):
   - Built `HandIdentityTracker` combining visibility-gated Pose wrist proximity (`vis >= 0.45`), velocity-predicted trajectory continuity (`dt <= 0.35s`), and MediaPipe handedness confidence in isotropic space.
5. **Improved palm orientation & depth estimation** (`apps/web/lib/motion/mediapipe.ts`, `apps/web/lib/motion/normalize.ts`):
   - Captured `HandLandmarker` metric 3D `worldLandmarks` for perspective-distortion-free relative finger directions anchored to body-relative wrist placement.
   - Replaced palm-width-dependent depth with rotation-invariant `palmLenIso / shWidthIso` (recalibrated baseline `0.22`), eliminating edge-on palm rotation drift.
6. **Inference scheduling & browser performance** (`apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`, `apps/web/lib/motion/mediapipe.ts`):
   - Added single-frame-in-flight guard and adaptive `FaceLandmarker` cadence (runs every 2nd frame if recent p95 inference latency exceeds `28 ms`, keeping Hands+Pose at full camera FPS).
7. **Anatomical constraints & contact accuracy** (`apps/web/lib/motion/retargetThree.ts`):
   - Added soft head-contact clearance (`0.115 m` radius) preserving chin/cheek/temple touch while preventing skull clipping.
   - Added wrist deviation clamp (`<= 1.35 rad`) and single-phalanx bend clamp (`<= 1.75 rad`) preventing noisy hyperextension flips.
   - Preserved Habi's exact character design untouched.

## Verification

- `node apps/web/scripts/benchmark-motion.mjs`: verified all before/after metrics above.
- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **15/15 passed**, 0 failed (1 skipped: `postgres.test.mjs`).
- `npm.cmd run build` (`next build --webpack`): verified below.

## Remaining work

- Live webcam & uploaded-video visual check by the owner at `http://127.0.0.1:3001/lab/motion-capture` (checking the live HUD `eff fps`, `p95 ms`, `dup`, Face on/off toggle, and Habi tracking).
- Hold off on real-time sign recognition until owner confirms live tracking feel meets expectations.
- [2026-12-18-22-tracking-benchmark-cross-check · Tracking benchmark cross-check](2026-12-18-22-tracking-benchmark-cross-check.md)
