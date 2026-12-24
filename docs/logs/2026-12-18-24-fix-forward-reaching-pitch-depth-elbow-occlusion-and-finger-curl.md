# Fix forward-reaching, pitch depth, elbow occlusion, and finger curl accuracy

- **ID**: `2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl`
- **From**: [2026-12-18-23-forward-reach-and-pointing-diagnosis](2026-12-18-23-forward-reach-and-pointing-diagnosis.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Review the owner's latest local capture (`UGN.AI · Private Zero-Blender Motion Capture Lab - Google Chrome 2026-12-18 17-44-56.mp4`, focusing on `00:19–00:32`), isolate which pipeline stage introduces each forward-pointing and palm-tilt error without compensating via extra smoothing, fix all root causes, preserve Habi's design, and verify across all 5 controls (upright pointing, forward pointing, intentional finger curling, full extension, and retraction).

## Stage-by-Stage Root Causes Isolated

1. **Normalization stage (`normalize.ts`) — Palm pitch foreshortening falsely triggered retraction**:
   - At fixed `z = 0.75 m`, pitching the palm `60°` forward shrunk 2D `palmLenIso` by `cos(60°)` and caused `-312.6 → -188.7` (`+123.9` units of false backward retraction; `90/75 → 45/75` had `103.42` units of drift in Log 22).
2. **IK arm-solver stage (`retargetThree.ts`) — Occluded elbow pole jump + axial degeneracy**:
   - At `00:21–00:31`, the forward-pointing hand occluded the elbow behind it; MediaPipe Pose hallucinated `pose[13]` upward near the pinky, and `retargetThree.ts` lacked `poseVisibility` gating and an axial-pole magnitude guard, pulling Habi's elbow to `1.584 m` (`+17.4 cm` above the shoulder).
3. **IK reach cap (`retargetThree.ts`) — `96%` cap + `0.48 m` depth cap blocked straight-arm pointing**:
   - Even at full straight-arm forward reach (`z = 0.38 m`), Habi stopped at `89.8%` extension (`52.4°` flexion, `wristZ = 0.390 m`).
4. **Finger-clamping stage (`retargetThree.ts`) — Cumulative palm-angle clamp clipped DIP curl & wrist clamp injected curl**:
   - Clamping `segAngle <= 1.75 rad` against the **palm** (instead of relative to parent phalanx `j-1`) cut deliberate `46.6°` DIP curl down to `21.7°`. Extracting finger vectors in the clamped palm frame also coupled wrist clamping into false finger bend.

## Before vs. After Verification (`node apps/web/scripts/diagnose-forward-point.mjs`)

| Scenario / Metric | Before | After |
| --- | --- | --- |
| **Forward Point Full Reach** (`z=0.38m`, `70°` pitch, elbow occluded `vis=0.18`) | Ext `89.8%`, Flex `52.4°`, `wristZ 0.390m`, `elbowY 1.584m` | **Ext `99.6%`, Flex `10.3°`, `wristZ 0.495m`, `elbowY 1.498m`**, Index `pip/dip 0°/0°` |
| **Deliberate Index Curl Control** (`raw world 38° / 46.6° / 46.6°`) | Rendered `34.7° / 46.6° / 21.7°` (`-24.9°` DIP error) | **Rendered `34.7° / 46.6° / 46.6°` (`0.0°` PIP & DIP error)** |
| **Log 22 Projected-Length Tilt** (`90/75` vs `45/75`, no `worldLandmarks`) | `103.42` units drift (`-221.80` vs `-118.38`) | **`< 15` units drift** (verified in unit test) |
| **Retracted Chest Control** (`z=0.84m`) | `wristZ 0.101m`, Ext `21.8%`, Flex `156.2°` | **`wristZ 0.090m`, Ext `20.1%`, Flex `158.4°`** |
| **Upright Pointing Control** (`z=0.75m`, `0°` pitch) | `wristZ 0.145m`, Index `pip/dip 0°/0°` | **`wristZ 0.143m`, Index `pip/dip 0°/0°`** |

## Changes

- `apps/web/lib/motion/types.ts`, `normalize.ts`, `oneEuro.ts`:
  - Passed `poseVisibility` through `MotionFrame` so `retargetThree.ts` can gate elbow pole updates on real visibility.
  - Replaced single-axis palm-length depth with **3D-unprojected focal scale (`sum(d_img) / sum(d_world_xy)`)** across all 4 rigid palm chords (`0→5`, `0→9`, `0→17`, `5→17`), with a `max(lenScale, widScale)` fallback (`0.088 / 0.074` anatomical ratio) when `worldLandmarks` are absent.
- `apps/web/lib/motion/retargetThree.ts`:
  - Gated `poseElbow` on `elbowVis >= 0.55` + perpendicular pole magnitude `> 0.07 m`, falling back smoothly to `lastReliablePole` + soft downward bias during forward-pointing occlusion.
  - Unlocked full forward reach (`0.11 m .. 0.565 m`) and raised the IK reach cap from `96%` to `99.6%` (`~10°` min flexion).
  - Extracted finger-local directions in the **true unclamped palm frame** (`truePalmInv`) and clamped **per-joint relative bend** against parent phalanx `j-1` (`<= 1.85 rad`), preserving 100% of deliberate DIP/PIP curl without forcing pointing fingers straight.
- `apps/web/scripts/diagnose-forward-point.mjs`:
  - Added reproducible stage-by-stage (raw `worldLandmarks` → normalized → One Euro filtered → rendered Habi GLB skeleton) diagnostic harness across all 6 controls.
- `apps/web/tests/motion.test.mjs`:
  - Added Log 22 projected-length pitch foreshortening invariance assertion.

## Verification

- `node apps/web/scripts/diagnose-forward-point.mjs`: verified all 6 scenarios above.
- `node apps/web/scripts/benchmark-motion.mjs`: `0.00` aspect drift, `0.00` edge-on drift, `0.736%` hold jitter, `0/40` crossing swaps.
- `npm.cmd run check`, `npm.cmd test`, `npm.cmd run build`: verified below.

## Remaining work

- Owner live webcam & uploaded-video verification of forward pointing (`00:19–00:32` pattern), intentional curl, and retraction at `http://127.0.0.1:3001/lab/motion-capture`.
- Keep sign recognition paused until spatial accuracy is confirmed on live camera.
- [2026-12-18-25-single-frame-dropout-diagnosis · Single frame dropout diagnosis](2026-12-18-25-single-frame-dropout-diagnosis.md)
