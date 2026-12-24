# Suppress phantom duplicate hands and refine face-relative contact accuracy

- **ID**: `2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac`
- **From**: [2026-12-18-29-duplicate-hand-and-contact-review](2026-12-18-29-duplicate-hand-and-contact-review.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Fix the phantom duplicate second-hand bug reproduced in Log 29 across both mirror modes while preserving legitimate two-handed signs (including touching/overlapping hands and fast second-hand entry), refine face-relative mouth/ear/brow contact accuracy on Habi, and preserve all prior anatomical IK, forward-pointing, and dropout continuity improvements.

## Before vs. After Benchmark (`node apps/web/scripts/benchmark-duplicates-and-contact.mjs`)

| Metric | Before | After |
| --- | --- | --- |
| **Codex Duplicate Probe** (`mirror=false` / `mirror=true`) | `[1, 2, 1]` / `[1, 2, 1]` | **`[1, 1, 1]` / `[1, 1, 1]`** |
| **Genuine Two-Hand Prayer/Clasp Contact** (`mirror=false` / `true`) | `2` / `2` | **`2` / `2`** (preserved) |
| **Fast Second-Hand Entry** (`mirror=false` / `true`) | `1 → 2` | **`1 → 2`** (preserved) |
| **Mouth Contact Fingertip Error** | `13.7 cm` | **`8.2 cm`** (**-40.1%**) |
| **Left Ear Contact Fingertip Error** | `17.0 cm` | **`9.1 cm`** (**-46.5%**) |
| **Left Brow Contact Fingertip Error** | `12.5 cm` | **`6.9 cm`** (**-44.8%**) |
| **Log 28 Anatomical IK Controls** (sideways/reverse/curl/wrist) | `0°` / `-5°` / `+46.5°` / `21.5°` | **`0°` / `-5°` / `+46.5°` / `22.1°`** (preserved) |
| **Log 26 Dropout Continuity (1–3 frames L/R)** | `0.00 cm` / `0.0°` | **`0.00 cm` / `0.0°`** (preserved) |

## Changes

- `apps/web/lib/motion/handTracker.ts`:
  - Allowed unmatched candidates instead of always forcing 2 detections into both arm slots.
  - Added 21-landmark similarity comparison (`meanLandmarkDistIso / palmLenIso < 0.42` + `wristGap / palmLenIso < 0.45`) combined with Pose wrist support (`otherPoseNearby`) and track continuity (`otherPrev`) so duplicate detections on one raised fist are suppressed (`duplicateSuppressed: true`) while genuine touching/overlapping two-hand signs (where both Pose wrists are nearby) remain 100% intact.
  - Added `isPlausibleAssignment()` plausibility gate preventing an unsupported second candidate from teleporting a resting arm whose visible Pose wrist is far away (`> 0.42` isotropic width units).
- `apps/web/lib/motion/retargetThree.ts`:
  - Removed the `+8.5 cm` systematic upward offset (`(z - 60) * 0.00092` aligning directly with `normalize.ts` shoulder `z = +60`).
  - Added smooth **face-relative contact refinement** (`faceProx01`) aligning hands near the face relative to the user's actual `pose[0]` (nose) mapped into Habi's rotated `Head` frame (supporting head turns).
  - Relaxed lateral ear/temple depth floor from `0.09 m` → `0.015 m` so ear touches cup Habi's actual ears instead of floating `9 cm` in front of the cheeks.
- `apps/web/scripts/benchmark-duplicates-and-contact.mjs` & `apps/web/tests/motion.test.mjs`:
  - Added reproducible duplicate-hand + face-contact benchmark and permanent automated regression tests covering Codex's duplicate probe, genuine two-hand prayer contact, and fast second-hand entry across both mirror modes.

## Verification

- `node apps/web/scripts/benchmark-duplicates-and-contact.mjs`: verified all before/after metrics above.
- `node apps/web/scripts/benchmark-anatomical-ik.mjs` & `benchmark-dropouts.mjs`: verified all Log 24, 26, and 28 controls preserved.
- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **18/18 passed**, 0 failed (1 skipped: `postgres.test.mjs`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).

## Remaining work

- Live webcam & uploaded-video verification by the owner at `http://127.0.0.1:3001/lab/motion-capture` (testing single raised fist, two-hand touching/clasp signs, and mouth/ear/brow touches during head turns).
- Keep sign recognition paused until live tracking verification is complete.
