# Complete Habi FSL reference library pipeline and review gallery

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-17-queue-private-habi-dataset-conversions-for-neon](2026-12-20-17-queue-private-habi-dataset-conversions-for-neon.md)

## Goal and changes

Converted all 131 downloaded FSL reference labels (105 FSL-105 train-split labels across 1,704 train videos with all 426 held-out test clips excluded, plus 26 Transactional FSL NumPy labels across 1,107 arrays) into reusable `ugnai-motion-v1` animations for the existing Habi character without Blender or model edits.

- **Phase 1 dataset audit:** Added [audit_habi_library.py](../../research/scripts/audit_habi_library.py) producing `source-inventory.json` and `manifest.json` under ignored `research/experiments/habi-library/`. Kept FSL-105 and Transactional FSL distinct across all 14 overlapping normalized labels (`117` distinct normalized labels total) and recorded 15 exact `demo.sql` concept matches plus explicit semantic exclusions.
- **Phase 2 extraction & Transactional recovery:** Added [convert_transactional_motion.py](../../research/scripts/convert_transactional_motion.py) and [extract-fsl105.mjs](../../apps/web/scripts/extract-fsl105.mjs). Investigated the 3 previously blocked Transactional signs (`AGAIN`, `CARD`, `HOW_MANY`): they failed `prepare_hands.py` solely due to 1–7 missing hand frames (`0,0,0`) out of 75. Preserved missing frames as explicit `null` without fabricating joints or dropping active hands, smoothing only contiguous non-null runs. For FSL-105, built a resumable offline OpenCV + local Chrome MediaPipe pipeline (`hand_landmarker.task`, `pose_landmarker_lite.task`, `face_landmarker.task` via local WASM) preserving original timestamps and `640x360` aspect ratio and evaluating up to 6 train candidates per label.
- **Phase 3 retargeting fixes:** Fixed two root-cause bugs uncovered during batch diagnostics:
  1. [handTracker.ts](../../apps/web/lib/motion/handTracker.ts) — prevented low-visibility entering Right hands in 360p video from snapping to `leftHand` and widened near-duplicate suppression when the opposite arm lacks pose/track support.
  2. [retargetThree.ts](../../apps/web/lib/motion/retargetThree.ts) — unwrapped `+180°/-180°` flexion wraparound on tightly curled fingers so `DIP` joints stay curled instead of snapping to `-5°`, and raised the `finger_clamped` review-flag threshold from `18°/20°` to `35°` while keeping strict `0°` lateral hinge constraints.
- **Phase 4 automated QA benchmark:** Added [habiSkeleton.ts](../../apps/web/lib/motion/habiSkeleton.ts), [qaBenchmark.ts](../../apps/web/lib/motion/qaBenchmark.ts), and [qa-habi-library.mjs](../../apps/web/scripts/qa-habi-library.mjs) checking finite landmarks/matrices, timing, tracking gaps, swaps, wrist jumps, jitter, extension, and anatomical clamping across every frame on Habi's actual skeleton.
- **Phase 5 private review gallery & Phase 6 mapping architecture:** Added [signLibrary.ts](../../apps/web/lib/signLibrary.ts), `/api/lab/sign-library`, `/api/lab/sign-library/clip`, and `/lab/sign-library` ([SignLibraryGallery.tsx](../../apps/web/app/lab/sign-library/SignLibraryGallery.tsx), [sign-library.css](../../apps/web/app/lab/sign-library/sign-library.css)) gated to non-production dev mode (`403` in production). Added [habiMappings.ts](../../apps/web/lib/habiMappings.ts) and updated [dictionary-inventory.md](../dictionary-inventory.md) and [WORKBOARD.md](../../WORKBOARD.md).

## What worked

- Verified all 23 Codex tracks (`allFinite = true`: 11 Ready, 11 Needs adjustment, 1 Insufficient movement) and converted all 26 Transactional FSL labels (19 Ready for visual review, 7 Needs adjustment, 0 Blocked).
- Extracted and retargeted all 105 FSL-105 labels (69 Ready for visual review, 36 Needs adjustment, 0 Blocked, 0 leaked `test.csv` clips).
- Library totals: **131/131** source labels extracted and retargeted (**88** Ready for visual review, **43** Needs adjustment, **0** Blocked), average file size **155,391 bytes (~151.7 KB)**, single shared `UGNAI-Habi.glb` loaded once across sign switches (`2.5 ms/frame` render in headless Chrome software WebGL, `0.615 ms` p95 Node retargeter latency).
- Browser QA verified `/lab/sign-library` at `1440×900` and `375×812` with zero horizontal overflow, working playback/speed/camera/skeleton-overlay/next-sign controls, zero MediaPipe requests on `/`, and clean Explore/Dictionary/Practice routes.

## What failed

- Native `<video>` seeking on `.MOV` in headless Chrome stalled `HandLandmarker` (`handHits = 0`); resolved by decoding `.MOV` frames deterministically via OpenCV (`cv2.VideoCapture`) at exact timestamps and feeding `ImageBitmap` frames to Chrome's local MediaPipe WebGL/WASM worker pool.
- 43 entries (`36` FSL-105, `7` Transactional FSL) remain classified `Needs adjustment` due to source tracking noise (e.g., 360p motion blur, hand-occlusion clamping, or sustained wrist flexion > 75° in `AGAIN`).

## Verification and next step

- `npm.cmd run check`, `npm.cmd test`, `npm.cmd run build`, `node scripts/qa-habi-library.mjs`, `node scripts/benchmark-anatomical-ik.mjs`, `node scripts/benchmark-duplicates-and-contact.mjs`, and headless Chrome browser QA on `/lab/sign-library`, `/`, `/dictionary`, and `/practice/hello`.
- Next: review converted signs privately in `/lab/sign-library`, confirm archive redistribution rights, and conduct Deaf FSL educator & animation fidelity reviews before enabling any public playback.

## Follow-ups
- [2026-12-20-19-inspect-habi-playback-discontinuities · Inspect Habi playback discontinuities](2026-12-20-19-inspect-habi-playback-discontinuities.md)
