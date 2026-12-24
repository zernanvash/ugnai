# Fix live and upload motion sync bugs and add live skeleton overlay

- **ID**: `2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl`
- **From**: [2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab](2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Diagnose every non-syncing movement and error observed in the user's private `/lab/motion-capture` screen recording and exported `ugnai-motion-v1` JSON, fix the underlying MediaPipe/normalization/retargeting bugs, and add a lightweight real-time body & hand skeleton overlay.

## Findings from screen recording & JSON audit

1. **Inverted palm orientation in mirrored live webcam mode**: Reflecting `X` (`xSign = -1`) and swapping Left↔Right already preserves hand chirality. Flipping `acrossVec` (`pts3[5] - pts3[17]`) in `retargetThree.ts` double-flipped the palm 180°, showing the back of the hand and twisting the wrist.
2. **Cross-body arm swap**: MediaPipe HandLandmarker's standalone handedness label flipped when a hand crossed the forehead/face, causing the avatar to drop one arm and raise the opposite arm.
3. **Mirrored wrist depth mismatch**: In `normalize.ts`, `mirrored = true` still anchored `leftHand` to `pose[15]` instead of `pose[16]` (and `rightHand` to `pose[16]` instead of `pose[15]`).
4. **Upload clip truncation at 15 seconds**: `extractFromVideo` hard-capped clips at `360` frames (`15s` at 24 fps), cutting off the second half of a 33-second test video (including the smile/gasp and salute).
5. **Monotonic timestamp risk across mode switches**: `lastTsMs` was local to `extractFromVideo`, risking MediaPipe `VIDEO` mode timestamp collisions when switching between webcam and upload.
6. **Compressed horizontal arm reach & elbow mesh twist**: `X`/`Z` scaling pulled open hands too close to the head, and applying 100% of palm roll to `ForeArm` pinched the elbow mesh.
7. **UI lag & Replay lock**: `setLiveStats` ran at 60 Hz inside `requestAnimationFrame`, and clicking `Play Clip` / `Replay` while webcam was active did not stop the webcam first.

## Changes

- `apps/web/lib/motion/mediapipe.ts`:
  - Anchored hand Left/Right assignment to Pose wrists (`pose[15]` / `pose[16]`) using 2D optimal pairing so cross-body gestures never swap arms.
  - Made `lastTimestampMs` an instance field for guaranteed monotonic MediaPipe timestamps.
  - Raised `extractFromVideo` cap from `360` to `1440` frames (60s at 24 fps) while preserving exact video-relative `t`.
- `apps/web/lib/motion/normalize.ts`:
  - Fixed mirrored wrist depth anchoring (`leftWristIdx = mirrored ? 16 : 15`, `rightWristIdx = mirrored ? 15 : 16`).
  - Boosted Schoolboy facial blendshape gains (`mouth_smile`, `mouth_open`, `brow_raise_L/R`) for clearer low-poly legibility.
- `apps/web/lib/motion/retargetThree.ts`:
  - Removed the double-flipped `mirrored` `acrossVec` branch so palm normal matches for both normal and mirrored modes.
  - Widened `X`/`Z` arm reach calibration (`0.00108` / `0.00094`) and blended `ForeArm` twist at `0.4` to eliminate elbow pinching.
  - Added **spatial hold + pose-wrist continuity**: when a hand momentarily drops out due to fast motion blur or edge-of-frame occlusion, the avatar sticks to the last recognized spatial hand pose (and smoothly follows the live Pose wrist if tracked) instead of flickering back to rest. Saved `ugnai-motion-v1` JSON remains honest with `null` gaps preserved.
  - Added per-bone quaternion exponential smoothing (damped `slerp`, `0.45` arms/head/spine, `0.55` fingers) to eliminate micro-jitter and make tracking transitions smooth.
- `apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`:
  - Added a real-time `<canvas>` **Body & hand skeleton** overlay on the webcam preview (toggleable).
  - Throttled `setLiveStats` to 4 Hz (250 ms) to stop 60 Hz React re-renders.
  - Auto-stopped webcam when `Play Clip` or `Replay` is clicked, and showed `Live tracking` in the preview header when active.
- `apps/web/tests/motion.test.mjs`:
  - Added unit test verifying mirrored wrist depth anchoring.

## Verification

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: 11 passed, 0 failed, 1 skipped (`postgres.test.mjs`, no local Postgres URL).

## Remaining work

- Have the user verify the updated live webcam + video upload reconstruction at `http://127.0.0.1:3001/lab/motion-capture` (Fast Refresh already active).
- Next step: add Stage A real-time sliding-window FSL sign recognition (comparing live `MotionFrame` windows against reference `ugnai-motion-v1` templates with non-authoritative confidence suggestions).
- [2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d · Build fluid from-scratch Habi avatar and upgrade Perspective Z-depth retargeting](2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d.md)
