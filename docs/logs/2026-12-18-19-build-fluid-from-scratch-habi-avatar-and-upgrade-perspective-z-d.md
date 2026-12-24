# Build fluid from-scratch Habi avatar and upgrade Perspective Z-depth retargeting

- **ID**: `2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d`
- **From**: [2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl](2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Replace the restricted low-poly prototype ceiling with a purpose-built, high-fluidity 3D signing presenter (**Habi**) created from scratch in Blender 5.1, and upgrade `/lab/motion-capture` with true Perspective 3D depth, monocular hand-scale Z-fusion, automatic clavicles, dedicated `ForeArmRoll` twist bones, and head pitch.

## Changes

- `tools/blender/build_habi_avatar.py`:
  - Built **Habi** from scratch (`output/blender/habi/UGNAI-Habi.blend`, `UGNAI-Habi.glb` — 440 KB, also staged at `apps/web/public/lab/UGNAI-Habi.glb` for 1-click local lab loading).
  - Smooth organic stylized anatomy: high-contrast forest-green short-sleeve top vs. warm skin, seamless stitched wrists/arms, distinct lighter palm shading vs. back-of-hand skin, and slender 5-finger hands with thumb opposition.
  - Fluid 61-bone signing rig with **clavicles (`LeftShoulder` / `RightShoulder`)**, **dedicated `ForeArmRoll` twist bones**, 3-segment spine + neck + head, and 20 articulated finger bones per side (`ARMATURE_AUTO`, `0` fallback vertices).
  - 16 smooth facial shape keys (11 base keys + `mouth_pucker`, `cheek_puff`, `eye_wide_L`, `eye_wide_R`, `brow_squeeze`).
  - Visually inspected renders (`output/blender/habi/habi_preview_sheet.png`) across 3 iterations to close shoulder caps, stitch wrist seams, refine neck proportions, and brighten eyes/hair.
- `apps/web/lib/motion/types.ts` & `apps/web/lib/motion/normalize.ts`:
  - Replaced rolling-window `medianHandChain` depth (which adapted away after 0.5s in live webcam mode) with **same-frame optical palm-to-shoulder ratio (`palmSize2D / shWidth2D`)** fused 75/25 with Pose wrist Z — invariant to finger curling and immune to rolling-window drift (`-120` chest/chin → `-520` near webcam).
  - Mapped all 16 ARKit facial blendshapes (`mouth_pucker`, `cheek_puff`, `eye_wide_L/R`, `brow_squeeze`).
- `apps/web/lib/motion/retargetThree.ts`:
  - Added automatic **clavicle lift & protraction** for high, cross-body, and forward reaches.
  - Added dedicated **`ForeArmRoll`** twist distribution (`65%` twist on `ForeArmRoll`, `0%` twist on `ForeArm` -> zero elbow pinching; keeps `40%` fallback for single-forearm rigs like Schoolboy).
  - Added **head pitch (nodding up/down)** + multi-bone `Spine1`/`Spine2`/`Neck` distribution.
  - Mapped optical+pose Z-depth across the actual real-world Y envelope (`-260` cheeks/ears → `0.10m`, `-700` near webcam → `0.48m`, eliminating ceiling saturation at `0.51m`).
  - Added **Pose-driven IK elbow pole vector** (`pose[13]`/`pose[14]`, 72% real elbow + 28% anatomical bias) so pulling elbows together in front of the chest (`00:10`) or flaring them wide tracks accurately.
  - Made spatial hold **signing-zone aware**: holds last pose when hands briefly blur in the signing zone, and smoothly relaxes lowered arms/fingers when `poseWrist[2] < -220` so resting hands don't stay splayed open at the hip.
- `apps/web/app/lab/motion-capture/MotionCaptureLab.tsx`:
  - Switched the Three.js stage from `OrthographicCamera` to **`PerspectiveCamera` (`fov = 34°`)** for true 3D foreshortening on Z-axis movements.
  - Added a 1-click **Load Habi (Fluid Rig)** button alongside the local `.glb` file picker.
- `apps/web/tests/motion.test.mjs`:
  - Updated facial blendshape mapping test to verify all 16 avatar facial keys.

## Verification

- Blender 5.1 build, pose render visual audit (`habi_preview_sheet.png`), and GLB export (`440 KB`): passed.
- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: 11 passed, 0 failed, 1 skipped (`postgres.test.mjs`).

## Remaining work

- User live webcam test of **Habi** + Perspective Z-depth at `http://127.0.0.1:3001/lab/motion-capture`.
- Next step: plug in **real-time FSL sign recognition** (sliding-window template matcher over live `MotionFrame` stream) and optional **Aya** female presenter sharing this exact fluid rig.
- [2026-12-18-20-lightweight-tracking-diagnosis · Lightweight tracking diagnosis](2026-12-18-20-lightweight-tracking-diagnosis.md)
- [2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig · Prototype Habi elbow volume and forearm twist rig](2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig.md)
