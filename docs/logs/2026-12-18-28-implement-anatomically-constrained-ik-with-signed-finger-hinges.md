# Implement anatomically constrained IK with signed finger hinges, decomposed wrist, and review flagging

- **ID**: `2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges`
- **From**: [2026-12-18-27-anatomical-ik-constraint-audit](2026-12-18-27-anatomical-ik-constraint-audit.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Extend Habi's analytical IK solver (`apps/web/lib/motion/retargetThree.ts`) with bind-pose-derived joint axes, signed 1-DOF finger hinges, independent knuckle spread, separate thumb opposition, swing-twist forearm/wrist decomposition, shoulder/torso feasibility projection, pre-cache input validation, and explicit review-interval flagging whenever tracking is unreliable or heavily clamped—while preserving all Log 24 & Log 26 controls and Habi's lightweight architecture.

## Before vs. After Benchmark (`node apps/web/scripts/benchmark-anatomical-ik.mjs`)

| Test Case (Both Left & Right Hands) | Before | After |
| --- | --- | --- |
| **90° Sideways Index PIP** (Log 27 repro) | `lateral = 90.0°`, `signedFlex = -149.1°` | **`lateral = 0.0°`, `signedFlex = 0.0°`** (flagged for review) |
| **-46.6° Reverse PIP Hyperextension** | `signedFlex = -46.6°` | **`signedFlex = -5.0°`, `lateral = 0.0°`** (flagged for review) |
| **80° Impossible Wrist Lateral Dislocation** | `wristLat = 84.1°` | **`wristLat = 21.5°`** (flagged for review) |
| **Deliberate Index Curl Control (+46.6°)** | `signedFlex = 46.6°`, `lateral = 0.0°` | **`signedFlex = 46.5°`, `lateral = 0.0°`** (preserved) |
| **Open / Upright Pointing Control (0°)** | `signedFlex = 0.0°`, `lateral = 0.0°` | **`signedFlex = 0.0°`, `lateral = 0.0°`** (preserved) |
| **Retargeter p95 Latency** | `0.618 ms` | **`0.637 ms`** (+0.019 ms) |
| **Log 26 Dropouts (1–3 frames L/R)** | `0.00 cm` / `0.0°` | **`0.00 cm` / `0.0°`** (preserved) |
| **Log 24 Forward Reach & Curl Controls** | `99.6%` / `10.3°`, DIP `46.6°` | **`99.6%` / `10.3°`, DIP `46.6°`** (preserved) |

## Changes

- `apps/web/lib/motion/retargetThree.ts`:
  - **Bind-pose anatomical axes**: Computed `palmFwd`, inward `palmIn`, and right-hand-rule `flexAxis = cross(palmFwd, palmIn)` automatically from the rest skeleton for both Left and Right hands (`+θ` always curls inward toward the palm).
  - **Signed finger constraints**:
    - 4 fingers: `MCP` 2-DOF universal joint (`[-15°, +95°]` flexion + `[±24°]` independent knuckle spread); `PIP` (`[-5°, +110°]`) & `DIP` (`[-5°, +90°]`) strict 1-DOF signed hinges with `0.0°` sideways bend.
    - Thumb: separate 3-joint opposition model (`CMC` saddle cone `<= 1.25 rad`, signed `MCP`/`IP` hinges).
  - **Decomposed wrist & forearm twist**: Extracted signed forearm pronation/supination twist (`±90°`) around `foreDir` distributed `65%` onto `ForeArmRoll` (`40%` fallback on single-forearm rigs), then decomposed residual wrist bend independently into flexion/extension (`[-75°, +78°]`) and radial/ulnar lateral deviation (`[-26°, +33°]`).
  - **Shoulder/torso feasibility & input validation**: Rejected `NaN`/degenerate palms (`< 15 mm`) and single-frame teleport spikes (`> 480 mm`) before caching `lastHand`; projected wrist targets into feasible torso-relative signing space while preserving overhead, cross-body, and chin/cheek contact.
  - **Review flagging**: Added `ConstraintReport` (`uncertain`, `reasons`, `clampedJoints`, `maxClampDeg`) exposed via `getLastConstraintReport()` so estimated or heavily constrained intervals are explicitly flagged for human FSL review rather than silently accepted.
- `apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`:
  - Surfaced `⚠ Review (...)` in the live telemetry status whenever `retargeter.getLastConstraintReport().uncertain` is true.
- `apps/web/scripts/benchmark-anatomical-ik.mjs` & `apps/web/tests/motion.test.mjs`:
  - Added signed-flexion/lateral-error adversarial benchmark and permanent unit tests verifying sideways/reverse PIP rejection, NaN spike rejection, review flagging, and curl preservation on both Left and Right hands.

## Verification

- `node apps/web/scripts/benchmark-anatomical-ik.mjs`: verified all impossible rejections, controls, and `0.637 ms` p95 latency.
- `node apps/web/scripts/benchmark-dropouts.mjs` & `diagnose-forward-point.mjs`: verified all Log 24 & Log 26 controls preserved.
- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **17/17 passed**, 0 failed (1 skipped: `postgres.test.mjs`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).

## Remaining work

- Live webcam & uploaded-video review by the owner at `http://127.0.0.1:3001/lab/motion-capture` (testing fast fingerspelling, facial contact, cross-body signs, and verifying the `⚠ Review` flag during occlusion/clamping).
- Keep sign recognition paused until live tracking verification is complete.
- [2026-12-18-29-duplicate-hand-and-contact-review · Duplicate hand and contact review](2026-12-18-29-duplicate-hand-and-contact-review.md)
