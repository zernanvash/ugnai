# Inspect Habi playback discontinuities

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery](2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery.md)

## Goal and changes

Investigate playback glitches in the local sign library. Read-only application diagnosis. Temporary Playwright and Three.js probes ran under ignored .cache/browser. No rig, source clip, gallery or production changes.

## What worked

Chromium replay of HOW_MANY showed Habi's left arm hanging down then snapping outward at frame 26. In the selected Transactional clip leftHand is absent on frames 22-25 while pose wrist height rises. In apps/web/lib/motion/retargetThree.ts a wrist below -220 clears history on the first missed frame. Returning tracking bypasses the normal reacquisition blend.

Sequential SchoolboyRetargeter playback across 131 selected clips measured adjacent local quaternion angles on upper arms, forearms and hands. Fourteen clips reached 60 degrees in one step (rounded), eight labeled ready for visual review. These are screening flags, not judgments of language accuracy. HOW_MANY left forearm peaked at 108 degrees. MAN right hand reached 77 degrees at frame 37. COIN left forearm reached 71 at frame 46.

## What failed

Isolated four-frame grace period before low-wrist reset reduced HOW_MANY frame 26 maximum to 41.5 degrees and clip peak to 61, but 22 clips had larger rounded peaks and 21 improved. Do not deploy this blanket change. Browser frame stepping used the gallery clock after the initial callback name selector failed.

## Verification and next step

Playwright on /lab/sign-library and Node 24 with the Habi GLB skeleton. Sampled direct seek at midpoint and highest-jump frame versus sequential playback. Eleven clips had a rounded discrepancy over 45 degrees. SignLibraryGallery.tsx resets history on seek, skips intermediate frames under load and wraps at (N-1)/fps, excluding the last loop frame.

## Follow-ups

Cache sequentially solved bone poses per selected clip, use the same poses for scrub and playback, and hold the last sample for its interval. For short missing-hand runs use wrist direction, visibility and bracketing detections to distinguish rising wrists from intentional lowering. Preserve missing data flags. Test intentional lowering, fast signs, held poses, repeated seeks and slow rendering before rollout. No human linguistic assessment performed.
- [2026-12-20-20-hydrogen-habi-motion-repair-handoff · Hydrogen Habi motion repair handoff](2026-12-20-20-hydrogen-habi-motion-repair-handoff.md)
