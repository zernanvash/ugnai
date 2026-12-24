# Shared MediaPipe motion core and zero-Blender reconstruction lab

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-12-private-local-browser-playback-viewer](2026-12-18-12-private-local-browser-playback-viewer.md) · [2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack](2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack.md)

## Goal and changes

Build a reusable, offline-first browser MediaPipe extraction and normalization layer shared between **video-upload avatar reconstruction** and the **future learning/practice module**, plus a pure-TypeScript Three.js retargeter for `UGNAI-Schoolboy.glb` (zero Blender required at runtime) and an isolated private test harness at `/lab/motion-capture`.

Affected files:

- `apps/web/public/mediapipe/wasm/*` & `apps/web/public/mediapipe/models/{hand_landmarker,pose_landmarker_lite,face_landmarker}.task` — Local offline MediaPipe WASM and official `.task` model binaries (zero external CDN or upload calls).
- [apps/web/lib/motion/types.ts](../../apps/web/lib/motion/types.ts) — Canonical `MotionClip` (`ugnai-motion-v1`) schema retaining per-frame confidence and explicit `null` missing-frame gaps.
- [apps/web/lib/motion/normalize.ts](../../apps/web/lib/motion/normalize.ts) — Shoulder-relative signing-space normalization (parity with `research/scripts/prepare_hands.py`), 7-point Savitzky-Golay smoothing over contiguous non-null runs, and ARKit-to-Schoolboy 11-shape-key facial blendshape mapping.
- [apps/web/lib/motion/mediapipe.ts](../../apps/web/lib/motion/mediapipe.ts) — `SharedMotionExtractor` wrapping `@mediapipe/tasks-vision` (`HandLandmarker`, `PoseLandmarker`, toggleable `FaceLandmarker`) for both `extractFromVideo()` (video upload) and `detectFrame()` (live webcam / future learning).
- [apps/web/lib/motion/retargetThree.ts](../../apps/web/lib/motion/retargetThree.ts) — Pure-TS Three.js 2-bone analytical IK, palm basis, per-finger quaternion solver, and 11-morph-target driver for `UGNAI-Schoolboy.glb` (zero Blender).
- [apps/web/app/lab/motion-capture/MotionCaptureLab.tsx](../../apps/web/app/lab/motion-capture/MotionCaptureLab.tsx) & [page.tsx](../../apps/web/app/lab/motion-capture/page.tsx) — Isolated private test harness supporting both simple video upload and live webcam capture with explicit camera stop, mirror toggle, live Schoolboy reconstruction, and `ugnai-motion-v1` JSON export.
- [apps/web/tests/motion.test.mjs](../../apps/web/tests/motion.test.mjs) — Automated unit tests for 11-shape-key blendshape mapping, null-preserving Savitzky-Golay smoothing, and `normalizeClip` output.

## What worked

- Local MediaPipe WASM + all 3 `.task` models (`hand_landmarker.task` 7.8 MB, `pose_landmarker_lite.task` 5.8 MB, `face_landmarker.task` 3.8 MB) installed locally under `apps/web/public/mediapipe/`.
- `npm.cmd run check` (`tsc --noEmit`), `npm.cmd test` (**10 passed, 1 skipped** `postgres.test.mjs`, **0 failed**), and `npm.cmd run build` (`next build --webpack`) all exited `0`.

## What failed

No failures observed. Note: live webcam and real uploaded video testing requires interactive browser camera/file permissions on the user's machine; AI tracking remains unverified and separate from linguistic validation.

## Verification and next step

- Verified TypeScript, 10/10 local unit tests, and production build including `/lab/motion-capture`.
- Next: Test `/lab/motion-capture` with a simple phone/webcam signing video and `UGNAI-Schoolboy.glb`, tune real-world depth/elbow heuristics if needed, then wire the `MotionClip` JSON into the local contribution & learning flows.

## Follow-ups
- [2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl · Fix live and upload motion sync bugs and add live skeleton overlay](2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl.md)
