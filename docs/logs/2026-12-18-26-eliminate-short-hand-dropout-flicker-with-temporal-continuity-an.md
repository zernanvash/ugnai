# Eliminate short hand dropout flicker with temporal continuity and graceful expiry

- **ID**: `2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an`
- **From**: [2026-12-18-25-single-frame-dropout-diagnosis](2026-12-18-25-single-frame-dropout-diagnosis.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Reproduce Codex's Log 25 single-frame dropout wrist jump (`24.2 cm` along Z / `25.88 cm` 3D Euclidean, `63.1°` elbow flexion jump), eliminate residual tracking flicker across 1–3 consecutive missing frames on both hands without adding continuous latency or extra smoothing, handle smooth reacquisition, graceful prolonged-loss expiration, intentional hand lowering, missing pose, and stream/mirror/seek resets, and preserve all Log 24 improvements.

## Root Cause Reproduced

In `apps/web/lib/motion/retargetThree.ts`, the previous held-hand branch computed `dy = poseWrist[1] - held[0][1]`, which replaced cached fused optical+pose wrist depth (`-673.6` = `0.495 m` at full forward reach) with raw absolute `poseWrist[1]` (`0.253 m`) on any single dropped frame, snapping the wrist backward `25.88 cm` and snapping it forward again on recovery. Prolonged dropouts also remained frozen indefinitely above shoulder height (`1.622 m`).

## Before vs. After Benchmark (`node apps/web/scripts/benchmark-dropouts.mjs`)

| Scenario | Before (`maxDispCm` / `maxFlexJump`) | After (`maxDispCm` / `maxFlexJump`) | Final Settled Pose |
| --- | --- | --- | --- |
| 1. Left 1-frame dropout at full reach (Log 25 repro) | `25.88 cm` / `63.1°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |
| 2. Left 3-frame dropout at full reach | `25.88 cm` / `63.1°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |
| 3. Right 1-frame dropout at full reach | `25.88 cm` / `63.1°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |
| 4. Right 3-frame dropout at full reach | `25.88 cm` / `63.1°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |
| 5. Moving Left + 2-frame dropout & reacquisition | `25.38 cm` / `41.4°` | **`1.95 cm` / `0.0°`** | `z=0.414m`, `10.3°` |
| 6. No-Pose 2-frame dropout | `0.00 cm` / `0.0°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |
| 7. Intentional hand lowering (frame 15+) | Relaxes to `y=0.93m` | **Relaxes to `y=0.93m`** | `z=0.040m`, `60.2°` |
| 8. Prolonged tracking loss (30 missing frames) | Frozen at `y=1.622m` (`25.88 cm`) | **Expires smoothly to `y=0.93m` (`5.63 cm/f`)** | `z=0.040m`, `60.2°` |
| 9. Deliberate curl + 1-frame dropout | `25.88 cm` / `63.1°` | **`0.00 cm` / `0.0°`** | `z=0.495m`, `10.3°` |

All 6 Log 24 forward-reach, tilt, curl (`DIP 0.0°` error), and retraction controls remain unchanged (`node apps/web/scripts/diagnose-forward-point.mjs`).

## Changes

- `apps/web/lib/motion/retargetThree.ts`:
  - Cached `lastPoseWrist[side]` alongside `lastHand[side]` and gated pose wrist updates on `wristVis >= 0.45`.
  - Bridged brief dropouts (`1..8` frames) using **relative** pose displacement `(poseWrist - lastPoseWrist)` for X/Z and preserving cached fused optical+pose depth Y (plus damped relative delta `0.25 * dPoseY`, clamped `±40`).
  - Added graceful prolonged-loss expiration (`frames 9..24` smoothly lerp target toward relaxed rest; `> 24` frames release cleanly so arms never freeze in mid-air).
  - Preserved immediate release on intentional hand lowering (`poseWrist[2] < -220`).
  - Added 2-frame post-dropout reacquisition blend (`alpha = 0.42` only on the 2 recovery frames, zero added latency during normal continuous tracking).
- `apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`:
  - Reset retargeter and live filter history across mirror toggles, video loads, and clip playback loop wraps/seeks.
- `apps/web/scripts/benchmark-dropouts.mjs` & `apps/web/tests/motion.test.mjs`:
  - Added reproducible 9-case dropout benchmark and permanent Left/Right 3-frame dropout + prolonged-loss expiration unit test.

## Verification

- `node apps/web/scripts/benchmark-dropouts.mjs`: verified all 9 cases above.
- `node apps/web/scripts/diagnose-forward-point.mjs`: verified all 6 Log 24 controls preserved.
- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **16/16 passed**, 0 failed (1 skipped: `postgres.test.mjs`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).

## Remaining work

- Live webcam verification by the owner at `http://127.0.0.1:3001/lab/motion-capture` to confirm intermittent flicker is resolved on real camera motion.
- Keep sign recognition paused until live verification is confirmed.
- [2026-12-18-27-anatomical-ik-constraint-audit · Anatomical IK constraint audit](2026-12-18-27-anatomical-ik-constraint-audit.md)
