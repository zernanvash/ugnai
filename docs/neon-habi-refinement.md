# Neon assignment | Habi animation refinement

The owner wants a polished dictionary-first FSL demo. This assignment covers the private animation review phase. Preserve the existing character, shared solver, original default rig and opt-in v2. Dictionary expansion, LMS development, recognition, gamification and deployment remain separate work.

## Start with the current implementation

Read [AGENTS.md](../AGENTS.md), [DESIGN.md](../DESIGN.md), [avatar direction](avatars.md), [motion repair handout](hydrogen-habi-motion-repair.md), [inventory](dictionary-inventory.md) and [change index](logs/README.md). Review Dec 20 logs 23-27 and [the transition work](logs/2026-12-21-01-ease-habi-playback-through-neutral-rest.md). Inspect local changes before editing. Preserve concurrent work.

Use Windows, Node 24 and apps/web. Reuse the local SQLite server or start it with `npm.cmd run dev:sqlite -- -p 3001`. Compare [original](http://127.0.0.1:3001/lab/sign-library) and [v2](http://127.0.0.1:3001/lab/sign-library?rig=v2). No Blender changes needed.

Relevant code lives in app/lab/sign-library/SignLibraryGallery.tsx, app/api/lab/sign-library, app/components/HabiPlayer.tsx and lib/motion/{deterministicPoseClip,retargetThree,repairMotionClip,qaBenchmark}.ts. Reuse the existing gallery, alternate samples, review form, camera presets and pose cache. Keep one viewer.

## Implementation order and checks

1. **Freeze comparisons.** Inventory the currently selected source IDs, sample paths, timestamps, fps, mirror state, review notes and hashes from the private research/experiments/habi-library folder. Last measured coverage was 131 selected clips across two archives. Recount locally. Keep datasets and variants distinct. From apps/web run the following with fresh output names. The diagnostic defaults to a baseline path when --out is omitted. Avoid overwriting earlier reports or running the ranking script against the original manifest.

~~~powershell
node scripts/diagnose-motion-repair.mjs --repaired --out ../../.cache/neon-original-before.json
node scripts/diagnose-motion-repair.mjs --repaired --rig-v2 --out ../../.cache/neon-v2-before.json
~~~

2. **Stable framing.** Measure projected bounds of the head, wrists, fingertips and relevant upper body across each baked clip. Fit the default front view once per sample and viewport with a small margin. Preserve manual orbit and close-up inspection. Refit on resize without camera pumping during playback. Test desktop and 320px phone widths. Report any cropped frame by sample and frame number. Verify the body remains legible on small screens.
3. **Contact and handshape.** First reproduce and log penetrations with joint, depth, duration and uncertainty. Use lightweight body proxies and existing rig measurements. Separate likely mesh penetration from intentional hand-to-face, hand-to-hand and hand-to-body contact. Apply small continuous corrections only to clear defects. Leave uncertain cases unchanged and flag them. Check both hands, thumb opposition, finger crossings, elbow shape and wrist alignment. Avoid global smoothing or rigid minimum separation. Compare before and after from front and side. Preserve intentional fast curls and purposeful contact.
4. **Compare alternative samples.** Verify that the review panel names the actual displayed sample and associates notes with the correct source and candidate. Extend the existing controls to compare A/B at matched playback progress using a single viewer. Keep independent notes, flags and a reversible proposed preference for each candidate. Preserve existing notes and original selections. Rank candidates using tracking gaps, handshape stability, contact, framing and source fidelity. Never silently substitute a signing variant or use test-split footage. Provide a shortlist for human review. Technical status never grants expert validation.
5. **Relaxed rest.** Prototype a subtle, deterministic idle pose at rest only. Evaluate relaxed fingers, slight breathing and blinking independently. Preserve the existing 0.45-second entry and exit at 1x, identical wrap poses, facial expressions and exact source frames. Do not overlay procedural motion on signing, introduce a pause, or animate while paused or scrubbing. Respect reduced motion. Omit any effect that distracts or changes meaning and explain why.
6. **Review workflow.** Keep the gallery compact. Make unresolved cases filterable and provide fast next/previous flagged navigation. Distinguish automated findings, human fidelity review and qualified linguistic review. Test sample switching, unsaved notes, reload, empty states and failure recovery. Do not create a second dashboard.

## Regression cases

| Case | What to verify |
|---|---|
| CARD 17 then SEE YOU TOMORROW 50 | Compare with direct load. No inherited curl in the inactive hand or drift in the signing hand. |
| CARD 12, 17 and 31, MEAT 63 | Check PIP wrap, fingertip overcurl and source ambiguity. Compare candidates before solver changes. |
| YES 24-25 and TEA 72 | Inspect remaining over-bends and missing tracking. Identify the exact dataset. |
| HOW_MANY 22-26, MAN 37, COIN 46 | Preserve wrist recovery and elbow continuity. |
| MARCH 33-37, KNOW 49-50, SEPTEMBER 45 | Check finger entry, seek consistency, twist and abrupt peaks. |
| HELLO in both datasets, dictionary and practice | Preserve private pilot gates, original timing and camera consent. |

Frame numbers are one-based. Use the current selected sample or document any difference. Add failing tests before fixes. Review rendered frames using Playwright on both rigs at 0.25x and 1x. Check pause, replay, manual seek, looping, rate changes, mobile layout, rapid switching, and no camera requests while browsing or watching.

## Completion and limits

Repeat fixed-sample diagnostics with separate after reports. Compare per-joint steps as well as clip peaks. Investigate any new large jump, nonfinite transform, seek error above 0.1 degrees, new cropping, contact loss or distorted handshape. Narrow or revert regressions. Preserve the source motion and hashes. Keep raw footage, derived data, notes, reports and screenshots local and Git-ignored. Do not upload anything, read secrets, modify hosted services, publish signs, expand camera coaching, enable production gallery access or commit unrelated changes.

Run npm.cmd test, npm.cmd run check and npm.cmd run build. Record failures and skipped checks. Verify production restrictions. Use the log procedure in AGENTS.md and update WORKBOARD.md. Continue through independent work if one case is blocked.

Return a concise report with review URLs, source counts, before/after measurements, tested devices and rigs, sample recommendations, changed files, failures, remaining signs and exact frames to inspect. Distinguish automated checks from observed playback. Require Deaf FSL educator review, animation fidelity review and confirmed reuse rights before publication.
