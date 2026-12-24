# Hydrogen implementation handout | Habi motion repair

**Assignment** Improve prerecorded playback in the private sign library. Start from the existing conversions. Keep the current Habi model, visual design and live camera behavior. This is a proposed implementation and acceptance plan. The owner requested a handoff after reviewing [the playback diagnosis](logs/2026-12-20-19-inspect-habi-playback-discontinuities.md).

## Start here

Read [AGENTS.md](../AGENTS.md), [avatar direction](avatars.md), [conversion results](logs/2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery.md) and the diagnosis above. Check the working tree and preserve concurrent changes. Follow the project log procedure for each distinct experiment. Do not rely on temporary probes under .cache.

Use Windows PowerShell and Node 24 from the repository root. Reuse the existing dev server if running. Otherwise start it from apps/web.

~~~powershell
Set-Location apps/web
npm.cmd run dev:sqlite -- -p 3001
~~~

Open http://127.0.0.1:3001/lab/sign-library on loopback. Use Playwright with Chromium and WebGL. The gallery should need neither camera permission nor sign-in. If the private data is missing, report exactly which files are missing and continue with synthetic tests. Never generate placeholder signs.

## Evidence to reproduce

The previous inventory contained 131 selected clips across 105 FSL-105 and 26 Transactional source labels. The two datasets overlap. Keep their IDs distinct. The existing classifications were 88 ready for visual review and 43 needing adjustment. Neither category establishes FSL accuracy.

| Selected clip | Frame, one-based | Previous observation | Inspect first |
|---|---:|---|---|
| Transactional HOW_MANY, sample HOW_MANY_17 | 22-26 | Left hand absent for four frames, then left forearm turns 108 degrees in one step | Pose wrist rises while hand history is discarded |
| MAN | 37 | Right hand turns 77 degrees | Intermittent tracking and wrist depth |
| COIN | 46 | Left forearm turns 71 degrees | Hand is present. Inspect elbow pole and forearm twist |
| UNCLE | 51 | Right forearm turns 69 degrees | Check pole continuity and wrist orientation |
| WHITE | 38 | Left upper arm turns 69 degrees | Check shoulder target and depth |
| KNOW | 49-50 | Left hand turns 67 degrees. Seek differs by 91 degrees at frame 50 | Compare sequential and direct seek |

The previous scan flagged 14 clips with a rounded peak of at least 60 degrees, including eight ready for review. Eleven clips exceeded 45 degrees of rounded seek disagreement at either the midpoint or peak frame. These are screening results from selected frames. A jump can be intentional. Do not impose a universal angle limit or treat every flag as a diagnosis.

**Rejected experiment** Waiting four frames before clearing low wrists reduced HOW_MANY frame 26 to 41.5 degrees and the clip peak to 61 degrees. It increased the rounded peak in 22 clips and reduced it in 21. Do not ship this blanket delay.

## Code and data map

| Location relative to repository root | Responsibility |
|---|---|
| research/experiments/habi-library/manifest.json | Resolve each entry by source, ID, selectedSample and outputLocation. Preserve manual notes and alternate samples |
| apps/web/app/lab/sign-library/SignLibraryGallery.tsx | Initial load, cached selection, animation tick, scrubTo, handleReplay, overlay and disposal |
| apps/web/lib/motion/habiSkeleton.ts | buildHabiSkeletonFromGlb for offline verification using apps/web/public/lab/UGNAI-Habi.glb |
| apps/web/lib/motion/retargetThree.ts | SchoolboyRetargeter.reset and applyFrame, missedFrames, lastHand, lastPoseWrist, reacquireFrames, elbow pole and local quaternions |
| apps/web/lib/motion/qaBenchmark.ts | evaluateClipAgainstHabi and existing positional checks |
| apps/web/scripts/qa-habi-library.mjs | Candidate ranking and manifest writes. Running it can change which samples are selected |
| apps/web/app/components/HabiPlayer.tsx | Separate Hello preview. Verify it remains functional. Keep the first repair scoped to the gallery |
| apps/web/tests/ | Add focused tests using the existing runner and synthetic inputs |

## 1. Freeze a baseline before changing behavior

1. Save a private snapshot of selected sample IDs, paths, file hashes, frame counts, fps, mirror flags and QA results. Preserve originals. Run comparisons against identical clips. Do not run candidate reselection over the baseline.
2. Add a repeatable read-only diagnostic. Build the actual Habi skeleton, reset once per clip, then apply every source frame in order with its mirror flag. Copy local bone rotations after each step. Fail visibly if expected arm, hand or finger bones are missing.
3. Measure adjacent rotations with normalized quaternion distance, in degrees, using the absolute dot product clamped to [0,1] before twice the arccosine. Treat q and -q as the same rotation. Record bone, source timestamp, frame number and tracking state. Include wrist displacement relative to shoulder width, dropout length, clamp reports and non-finite values. Keep the original six arm/hand bones as a separate baseline group.
4. Compare sequential playback against seek, pause/resume, replay and a simulated slow render loop at identical source times. Reproduce the two original sample points, then extend the comparison to every frame. Keep these two summaries distinct.
5. With Playwright, search HOW_MANY, confirm the selected sample, play at 0.25x and capture frames 21-30 from front and side. Confirm the frame indicator matches the rendered pose. Compare against stepping through those frames and playing at 1x. Capture evidence privately. Record console errors and verify no camera request.

**Checkpoint** Save failing tests for the observed seek mismatch and loop boundary. Record changes in the baseline if the dataset or code differs from Log 19.

## 2. Make prerecorded playback deterministic

Current playback solves only the latest displayed frame when rendering falls behind. Scrubbing resets the solver and applies a single frame. Both paths lose motion history. Fix timing independently of tracking recovery so the results can be attributed correctly.

- Start with an in-memory pose table for the selected clip. Solve all source frames once in chronological order from a clean rest rig. Copy each driven bone's local quaternion into compact numeric storage. Include any other animated transforms if the current rig uses them. Never cache mutable bone references as poses.
- Use one pose sampler for initial display, cached reload, replay, timeline drag, stepping and normal playback. Make exact source samples match the sequential solve. If interpolation is useful between timestamps, use shortest-path quaternion slerp. Keep the overlay, frame indicator and pose on the same timeline.
- For uniform samples at fps, display indices 0 through N-1 over N/fps seconds. A 75-frame clip at 24 fps lasts 3.125 seconds. Frame 75 starts at 74/24 seconds. Hold it for its interval before wrapping. On non-loop completion leave it visible. For irregular samples use valid timestamps and a documented final interval. Test a single frame, a long render stall and a change of speed while paused.
- Keep loops as explicit repetitions. Do not invent an end-to-start transition that changes the sign. Check the boundary separately from within-sign jumps.
- Cancel obsolete loads or solves when switching clips. Key cached poses by dataset, sample, mirror state and relevant solver/rig revision. Reuse the existing viewer. Measure preparation delay and memory before adding workers, stored animation files or additional caches.
- Keep live capture causal. Avoid changing a shared retargeter default to fix offline playback.

**Proposed acceptance** At every sampled source timestamp, seek, replay and simulated 15/30/60 Hz rendering agree with the same sequential reference within 0.1 degree per driven bone. Confirm exact first and last frames, no stale avatar after rapid switching, and no newly non-finite transforms. Verify the numeric tolerance with unrounded data.

## 3. Repair tracking gaps without hiding evidence

Work on a derived playback copy. Keep original nulls, confidence, timestamps and provenance intact. Record which frames used fallback motion. Do not raise the confidence of derived samples.

1. Reproduce the low-wrist branch that clears history below -220. For HOW_MANY, inspect pose wrist positions, visibility and direction before, during and after the gap. Confirm the coordinate convention for each dataset.
2. For a short bounded loss with consistent hand identity and reliable rising wrist motion, test guiding the arm with relative pose displacement anchored to the last reliable wrist. Compare against the returning wrist. Bound the correction using actual elapsed time and body scale. Handle depth separately when pose and hand coordinates differ.
3. Preserve finger articulation only when supported by the surrounding observations. Never infer a new handshape, switch hands or create a contact event to fill a gap. If the evidence is ambiguous, flag the interval and compare an alternate source sample privately.
4. Keep intentional hand lowering, prolonged absence, low wrist visibility and a missing first or last hand as separate cases. Add paired left/right tests, genuine fast movement, two-hand crossing and static holds.
5. For continuous tracks such as COIN, inspect target and elbow-pole direction before changing the solver. Check near-straight arms, twist sign flips and clamp transitions. Apply a targeted correction only after reproducing its cause.

**Checkpoint** Compare both the original offending step and the full clip peak. Confirm the snap was not moved to a neighboring frame. Inspect hands, palm orientation, contacts, movement direction and timing. Report every regression on the fixed sample set. Revert or narrow a change if it harms legitimate signing or leaves an unexplained material regression. Do not optimize only for a lower rotation score.

## 4. Verify and hand back

- Run the full selected library through the actual rig. Report missing assets, examined clips and frames, unchanged clips, improvements, regressions and unresolved intervals. Keep finger metrics separate from arm metrics. Include before/after peak and timestamp for each nominated case. Generate a private machine-readable report without rewriting the selection manifest.
- Repeat the browser checks at 0.25x, 0.5x, 0.75x and 1x. Check replay, loop, pause, seek, close-up, front/side, previous/next, alternate samples, rapid selection and overlay alignment. Inspect the six nominated clips plus clean controls. Check desktop and a narrow phone viewport.
- Verify dictionary search and return links, Hello preview and simulated camera denial. Confirm private gallery routes and motion payloads remain unavailable in production. Keep raw recordings, landmarks, reports and screenshots out of public assets and Git. No uploads, secrets, hosted changes, Blender work, public releases or expanded coaching.
- From apps/web run npm.cmd test, npm.cmd run check and npm.cmd run build. Document skips and failures explicitly. Leave reproducible instructions for new diagnostics. Update WORKBOARD.md and linked logs with measurements and outstanding review needs.

**Final response requested from Hydrogen** Summarize the reproduced causes, specific fixes, before/after table, private review URL, exact clips and frames the owner should inspect, test results and remaining limitations. Distinguish browser observations from rig measurements. Technical QA cannot confer Deaf FSL expert validation or redistribution rights.
