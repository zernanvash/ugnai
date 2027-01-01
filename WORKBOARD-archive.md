> Historical snapshot through 2026-12-31. Earlier assignments and priorities are inactive. See [current queue](WORKBOARD.md#queue).

# UGN.AI development workboard

[Private encyclopedia demo](docs/logs/2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md) - /lab/dictionary groups 131 animations into 117 concepts. Review and play are development only.

**Done locally (Neon) — Interactive FSL Encyclopedia discovery & review loop** ([handout](docs/neon-interactive-encyclopedia.md) · [log](docs/logs/2026-12-24-02-build-encyclopedia-discovery-and-review-loop.md)) — Completed the camera-free `Explore -> Discover -> Watch -> Save -> Play -> Review` experience while preserving Habi, frozen V3 (`0/456` replay diff), Hello camera practice, and private lab restrictions. Added device-local, account-isolated `My words` (`/my-words` with Saved, Recent, Review tabs, unsave, clear history, blocked-storage fallback), bilingual matching + short recall / strict Expert-Validated Identify-the-sign (`/play` with `Light`/`Light` disambiguation, small-pool honesty, missed-word retry, and idempotent completions), inline place category pills and `Play` CTAs on `/dictionary`, and keyboard-accessible Save + contextual `Previous/Next` stepper on `/dictionary/[id]`. Verified `npm.cmd run check`, `npm.cmd test` (`99` pass, `1` Postgres skip), `npm.cmd run build`, `verify-v3-freeze.mjs`, and `qa-encyclopedia.mjs` (`9/9` Chrome CDP checks at `1280px`/`768px`/`320px`, `0` overflow, `0` camera/external/private-lab requests, 7 local screenshots). Real Deaf-community-validated FSL clips (52/53 concepts browse-only) and Bakuran animal signs remain open content gaps.

**Done locally (Neon) — Live recognition preparation & independent evaluation packet** ([handout](docs/neon-live-recognition.md) · [log](docs/logs/2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition.md) · [eval protocol](docs/v3-independent-evaluation.md)) — Completed reviewable evaluation packet ([English/Filipino participant instructions](docs/evaluation/participant-instructions.md), [facilitator checklist](docs/evaluation/facilitator-checklist.md), [trial sheet](docs/evaluation/trial-sheet.md), [fictional example manifest](docs/evaluation/example-fictional-manifest.json)) and extended `evaluate-independent.mjs` with `synthetic_as_holdout` refusal (`10/10` refusal guards) and aggregate per-signer/variant summaries. Built simulated timed recognition pipeline (`liveStreamAdapter.ts`, `liveRecognitionPipeline.ts`, `recognitionWorkerClient.ts`) with `CameraSessionController` lifecycle cleanup, bounded 180-frame buffer, separate tracking diagnostics, manual capture, and opt-in causal auto-segmentation (`15/15` synthetic scenarios, `0` false starts, `0` missed windows, `0` duplicate decisions, `0.0 ms` boundary error). Integrated Simulated stream mode into `/lab/recognition` while preserving Full-clip mode, frozen V3 (`0/456` replay diff), Habi, and Hello practice. Verified `npm.cmd test` (`95` pass, `1` Postgres skip), `npm.cmd run check`, `npm.cmd run build`, `test-browser-worker.mjs` (`14/14` parity), and `qa-recognition-studio.mjs` (`13/13` Chrome CDP checks at 1280px/320px, `0` camera/external calls, prod HTTP `404`). Keep real webcam recognition disabled pending owner retention/contact decisions, documented disjoint cohorts, Deaf FSL educator variant review, and real independent holdout evaluation.

[Recognition Studio](docs/logs/2026-12-22-07-build-synthetic-recognition-studio.md) - Open /lab/recognition in development for Full-clip and Simulated stream V3 scoring. No camera. Independent evaluation remains pending.

**Done locally (Neon) — Recognition V3 freeze, independent eval runner & browser worker readiness** ([handout](docs/neon-v3-readiness.md) · [log](docs/logs/2026-12-22-06-freeze-v3-recognition-baseline.md) · [eval protocol](docs/v3-independent-evaluation.md)) — Extracted pure browser/Node V3 core (`apps/web/lib/motion/recognitionV3.mjs`, `ugnai-recognition-v3.0.0`, `sha256=2a5081ea...`) with **0/456 replay discrepancies** (`15/20, 3/84 FA` Transactional; `14/14, 1/338 FA` FSL-105) and drift-detection tests (`verify-v3-freeze.mjs`, `tests/v3-freeze.test.mjs`). Built local independent evaluation CLI (`evaluate-independent.mjs`, `tests/independent-eval.test.mjs`) passing synthetic dry-run and all 7 refusal/blocker guards (real holdout remains **PENDING** consented signer-disjoint data). Built pure Module Web Worker (`recognitionWorker.mjs`) and verified **14/14 Node-vs-Chrome parity** (`Chrome/159.0.8154.112`, `maxDiff=2.78e-17`, cold `52.3 ms`, warm worker `p95=2.1 ms`, RTT `p95=4.5 ms`, `0` camera/external network calls). Keep Habi, Hello practice, and UI unchanged; defer live recognition pending independent signer-disjoint validation and Deaf FSL review.

**Done locally (Neon) — Recognition Engine V3 offline evaluation** ([handout](docs/neon-recognition-v3.md) · [log](docs/logs/2026-12-22-04-evaluate-offline-recognition-v3.md)) — Accounted for all 11 V2-5C abstentions (`4` Transactional `ONE` height spread, `7` `TWO`/`THREE` ratio ambiguity) and `7` FAs, ran isolated ablations for body-relative normalization, palm-frame thumb opposition, temporal trimming (discarded: `+1` FA, `0` gain), and consistent-peer filtering (discarded: identical to `k=2`), and added `--v3` paired benchmarking (`apps/web/scripts/sign-sequence.mjs`, `sign-matcher.mjs`, `benchmark-sign-matching.mjs`, `tests/sign-matcher.test.mjs`). `V3 multi` met all 4 stretch criteria offline: **`29/34` (`85.3%`)** target recall (`15/20` Transactional with `4/4` `TWO`, `14/14` FSL-105), **`0` wrong**, **`4/422` (`0.95%`)** FA (`3/84` Transactional, `1/338` FSL-105; `2/84` at `15/20` and `0/338` at `14/14` in matched-recall sweeps), and **`p95 <= 7.59 ms`**. Verified `npm.cmd test` (`86` pass, `1` Postgres skip), `npm.cmd run check`, and `npm.cmd run build`. Keep recognition offline and Hello practice unchanged pending consented signer-disjoint evaluation and Deaf FSL educator review.

**Done locally (Neon) — Recognition Engine V2 offline evaluation** ([handout](docs/neon-recognition-v2.md) · [log](docs/logs/2026-12-22-02-evaluate-multi-reference-recognition.md)) — Reproduced summary (`20/7/7`, `121/422` FA) and sequence (`21/5/8`, `26/422` FA) baselines, diagnosed Transactional `TWO`/`THREE`/`ONE` height & missing-thumb causes plus FSL-105 two-handed Month false accepts, and implemented `--multi` paired evaluation with duplicate/content-hash/signer exclusion, feature caching, confusion matrices, and threshold sweeps (`apps/web/scripts/sign-matcher.mjs`, `sign-sequence.mjs`, `benchmark-sign-matching.mjs`, `tests/sign-matcher.test.mjs`). Pure `--multi` alone regressed (`19/34`, `31/422` FA — reproducible negative result); adding justified `--thumb` + `--two-hand` (+ `--active-hand`) reached `23/34` targets, `0` wrong (`5 -> 0`), and `7/422` FA (`3/84` Transactional, `4/338` FSL-105; `1/84` and `0/338` at matched recall `12/20` and `11/14`). Verified `npm.cmd test` (`82` pass, `1` Postgres skip), `npm.cmd run check`, and `npm.cmd run build`. Keep recognition offline and Hello practice unchanged pending signer-independent testing and Deaf FSL review.

[Hello feedback](docs/logs/2026-12-21-06-simplify-bilingual-practice-feedback.md) keeps measurements optional. [Offline matching](docs/logs/2026-12-21-07-benchmark-five-sign-reference-matching-offline.md) produced 121 false matches on 422 unrelated examples. [Sequence matching](docs/logs/2026-12-21-08-compare-time-aligned-hand-sequences-offline.md) reduced this to 26 overall but regressed on Transactional FSL. Keep offline.

[Private dictionary and camera pilot](docs/logs/2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md) - Open http://127.0.0.1:3001/lab/dictionary in local development. Search Kumusta, compare source variants and use the separate Hello pilot for camera practice.

**Done locally (Neon) — Private Habi animation refinement** ([handout](docs/neon-habi-refinement.md) · [log](docs/logs/2026-12-21-03-refine-habi-framing-contact-handshape-rest-and-review-workflow.md)) — Completed across all 131 converted clips (`105` FSL-105 + `26` Transactional FSL, `131/131` source SHA-256 hashes unchanged) on both original (`/lab/sign-library`) and V2 (`/lab/sign-library?rig=v2`) rigs: automatic stable framing (`93 -> 0` cropped desktop, `108 -> 0` cropped 320px), calibrated torso clearance (`PLEASE` f73-75 `73mm -> 0`), clamped-MCP PIP guard (`YES` f24-25 fixed, `YES` finger peak `-8.00°`, `0` regressions across 131 clips), read-only 587-candidate ranking (`26`-sign human-review shortlist, `0` test-split footage), single-viewer matched-progress A/B comparison with independent per-candidate notes/flags & reversible proposed preference, relaxed rest fingers + deterministic rest-only exit blink, and unresolved/flagged review queue. Verified `npm.cmd run check`, `npm.cmd test` (`69` pass, `1` Postgres skip), `npm.cmd run build`, and `12/12` Chrome WebGL visual QA checks. Deaf FSL educator validation, human fidelity review, and redistribution rights remain required before any public release.

[Habi v2 armature prototype](docs/logs/2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig.md) - Compare `/lab/sign-library?rig=v2` with the original gallery. The original remains the default.

[Habi finger and player update](docs/logs/2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback.md) - [Finger angle follow-up](docs/logs/2026-12-20-24-investigate-finger-flexion-flips.md) - Review CARD frame 31 and MEAT frame 63.

[Hydrogen assignment - Habi motion repair](docs/hydrogen-habi-motion-repair.md) completed locally ([log 21](docs/logs/2026-12-20-21-repair-habi-playback-determinism-arm-twist-continuity-and-tracki.md) · [handoff](docs/logs/2026-12-20-20-hydrogen-habi-motion-repair-handoff.md) · [baseline inspection](docs/logs/2026-12-20-19-inspect-habi-playback-discontinuities.md)): deterministic precomputed playback (`0.000°` seek/scrub mismatch across all 131 clips, exact `N/fps` loop duration), forward-pole shoulder/forearm solver + `2π` twist continuity, and non-destructive derived clip repair (`repairMotionClip.ts`) reduced `core6 >= 60°` clips from `14` (`8` Ready) to **`0`**, `core6 >= 45°` from `63` (`37` Ready) to **`27` (`13` Ready)**, with `131/131` original file SHA-256 hashes unchanged and private Chrome before/after verification completed.

**Current Neon priority** - [Private Habi conversion for all reference labels](docs/neon-habi-library.md) completed locally ([log 18](docs/logs/2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery.md) · [prior queue](docs/logs/2026-12-20-17-queue-private-habi-dataset-conversions-for-neon.md)). Open `http://127.0.0.1:3001/lab/sign-library` in local dev mode to inspect all 131 converted Habi signs (88 Ready for visual review, 43 Needs adjustment, 0 Blocked). Deaf FSL educator validation, animation fidelity checks, and archive redistribution rights remain required before any public dictionary playback.

[Page navigation and checks](docs/logs/2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md) - Start at `/`, search Kumusta, open Hello from `/dictionary`, then try `/practice/hello` in local SQLite mode. Return to the sign and check that Back to results restores the search. Learn stays separate.

**Antigravity Neon leads local implementation.** Start with the [dictionary background](docs/neon-dictionary-handoff.md) and [prototype plan](docs/dictionary-practice.md). The owner selected dictionary discovery and guided camera practice on 2026-12-20. Leave Blender and course expansion paused.

## Start here

Read [AGENTS.md](AGENTS.md), the [knowledge index](docs/README.md), [setup](docs/handoff.md) and [latest changes](docs/logs/README.md). Start with the first ready task. Mark it active when you begin. After each task, link its log and checks here, then continue to the next ready item. If blocked, record the exact dependency and keep working on independent items. No routine handoff between tasks.

**Already completed locally** ? [Schoolboy rig and trials](docs/logs/2026-12-18-09-schoolboy-finger-rig.md) and [facial controls, GLB and previews](docs/logs/2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews.md). Use the existing 65-bone schoolboy with 11 expression controls. Keep Aya and personalization paused. The controls alone do not establish facial grammar.

## Queue

### [Owner approved](docs/logs/2026-12-20-12-approved-dictionary-ui-baseline.md) | [Minimal dictionary](docs/logs/2026-12-20-10-minimal-oklch-dictionary-design.md)

Owner requested a simpler professional look with playful OKLCH accents and a repeating Antigravity review. See the [local loop](docs/handoff.md#local-ui-review-loop) and [verification notes](docs/logs/2026-12-20-11-neon-local-ui-review-loop.md). Live Antigravity sign-in is pending. Keep this separate from the movement task.

### Next for Neon | [Keep wave evidence within one continuous segment](docs/logs/2026-12-20-09-hello-reversal-across-tracking-discontinuity.md)

Add the split-motion regression on both hands. A detected jump must not connect unrelated half-waves. Verify a full clean wave can still match after reacquisition.

### Done locally (Neon) | [Two-frame jump regression & expansion inventory](docs/logs/2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion.md)

- Fixed the Log 07 two-frame tracking jump false positive in `apps/web/lib/motion/practiceCoach.ts` via time-aware jump exclusion (`stepDist > 0.50` sw or `stepSpeed > 9.5` sw/s), continuous multi-step wave segment requirements (`>= 2` consecutive non-jump steps per half-wave), and jump-only endpoint clamping in `temporalMedianFilter`.
- Verified all 46 two-frame jump cases (offsets `0..22` on both hands), 3-frame boxcar jumps, and variable-interval jumps abstain as `unclear`, while standalone/embedded 12-frame fast waves and variable-interval waves remain `close_match`.
- Prepared the strictly disabled future sign expansion shortlist (`thanks`, `one`, `two`, `three`, `morning` + missing-concept candidates and expansion gate checklist) in [dictionary-inventory.md](docs/dictionary-inventory.md) without enabling any unvalidated practice signs. Verified `npm.cmd run check`, `npm.cmd test` (42 pass, 1 Postgres skip), and `npm.cmd run build` (`exit 0`). Pilot remains private and limited to **Hello / Kumusta**.

### Done locally (Neon) | [Hello pilot reliability](docs/logs/2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches.md)

- Fixed delayed camera startup and extractor teardown races via token-guarded `CameraSessionController` (`apps/web/lib/motion/cameraLifecycle.ts`, Strict Mode-safe mount lifecycle in `PracticeStudio.tsx`). Late-resolving `getUserMedia` tracks and `extractor.init()` instances are stopped/closed immediately on exit or retry.
- Upgraded `apps/web/lib/motion/practiceCoach.ts` with tracking-confidence gating (`>= 0.45`), 3-point temporal median spike rejection, 75th-percentile sustained height, and bidirectional wave reversal checks — rejecting both Log 05 false positives (one-way linear drift → `one_cue`, isolated frame-11 spike → `unclear`) while preserving valid slow/fast/left/right wave matches.
- Verified `npm.cmd run check`, `npm.cmd test` (40 pass, 1 Postgres skip), `npm.cmd run build` (`exit 0`), and Chromium CDP QA including a live in-browser delayed-`getUserMedia` cancel check. Pilot remains private and limited to **Hello / Kumusta** pending rights, Deaf FSL expert, and held-out signer reviews.

### Done locally (Neon) | [Dictionary and camera practice](docs/neon-dictionary-handoff.md) ([log](docs/logs/2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided.md))

- Completed the local reference inventory ([dictionary-inventory.md](docs/dictionary-inventory.md), `apps/web/scripts/dictionary-inventory.mjs`), original illustrated Filipino neighborhood explorer (`NeighborhoodExplorer.tsx` with 6 labeled places, equivalent List view, bilingual search, and Camera pilot filter while keeping `/learn` intact as **Under development**), reusable Habi 3D Watch Player (`HabiPlayer.tsx` + non-production local `/api/pilot/preview/[conceptId]`), and guided webcam Practice Studio (`PracticeStudio.tsx` + pre-IK `practiceCoach.ts` for **Hello / Kumusta** with framing cues, visual countdown, video-only local processing, track shutdown, and side-by-side self-practice toggle).
- Verified `npm.cmd run check`, `npm.cmd test` (36 pass, 1 Postgres skip), `npm.cmd run build` (`exit 0`), and automated Chromium CDP QA at 1440px and 320px (`prefers-reduced-motion`, zero MediaPipe requests while browsing, Map/List/Search opening the same `hello` entry, denied-camera fallback, 0 unhandled JS errors).
- **Remaining before public playback or expanding beyond `hello`:** confirm archive redistribution rights, complete Deaf FSL expert linguistic & Habi fidelity reviews, and validate `hello-wave-v1` cues on held-out human signers.

### Earlier learning work

### Done locally | Authenticated lesson review

[Account mode](docs/logs/2026-12-20-01-authenticated-local-lesson-review.md) passed isolated SQLite and browser checks. [Run the local studio](docs/handoff.md#account-studio). Hosted rollout, expert onboarding and community review remain open.

### Done locally | Lesson studio, account progress and practice

[Studio simulation](docs/logs/2026-12-19-05-local-lesson-authoring-and-review.md), [conditional saves](docs/logs/2026-12-19-06-account-progress-session-protection.md) and [course dashboard](docs/logs/2026-12-19-07-course-dashboard-and-daily-practice.md) passed local checks. See the [implementation handout](docs/learning-implementation.md). The studio uses sample roles only.

### Done locally | [Curriculum and exercise engine](docs/learning-implementation.md)

[Eight-unit preview](docs/logs/2026-12-19-03-curriculum-and-exercise-engine.md) and [off-page Dictionary links](docs/logs/2026-12-19-04-dictionary-lesson-links-beyond-page-one.md) passed local checks. Neon can use the implementation handout for styling.

### Done locally | Lesson 1 dashboard and progress isolation

[Account and guest isolation](docs/logs/2026-12-18-34-isolate-lesson-progress.md), [daily goal and review schedule](docs/logs/2026-12-18-35-learning-dashboard-and-scheduled-review.md) and [preview navigation](docs/logs/2026-12-18-36-fixture-dictionary-round-trip.md) passed local checks. Preview at /learn?fixture=1. Tracking stays paused.

### Done locally | Beginner unit and sample inventory

[Three-lesson walkthrough](docs/logs/2026-12-19-01-beginner-learning-path-and-content-inventory.md) passed mobile and keyboard checks. [Private progress SQL](docs/logs/2026-12-19-02-prepare-private-learner-progress-migration.md) is prepared locally.

### Deferred | Course content and PostgreSQL verification

Review the 51 proposed concepts in batches with Deaf FSL educators. Check rights, expert validation and presenter fidelity before enabling real animation playback. Run the migration and its access checks on local Supabase. Owner approval is required before hosted changes.

### Done — First complete learning experience ([log](docs/logs/2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui.md))

- Built the camera-free UGN.AI Learn experience (`/learn`) alongside Dictionary (`/`) with zero camera permissions or tracking downloads, leaving all `/lab/*` routes and avatar/motion code intact. Added `apps/web/db/003_learning.sql`, `apps/web/lib/learning.mjs`, `/api/learn`, `/api/learn/progress`, `apps/web/app/learn/{page.tsx,LearnClient.tsx}`, `?entry=<id>&from=learn` Dictionary deep-link with **Back to Lesson** return, `DESIGN.md`-compliant styling (`styles.css`), and `apps/web/tests/learning.test.mjs`. Enforces strict `Expert Validated` + active-permission clip eligibility (falling back cleanly to text-only vocabulary recall and honest unavailable states on empty DBs, plus dev-only `?fixture=1` preview), idempotent completion (retries never double-count), and per-learner account isolation. Verified `npm run check`, `npm test` (21 pass, 1 Postgres skip), `npm run build` (`exit 0`), and live HTTP checks on `/learn`, `/learn?fixture=1`, `/api/learn/progress`, and `/`. Content gaps documented in log 32.

## Completed work

### Done — False second hand and facial contact ([log](docs/logs/2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac.md))

- Fixed the phantom duplicate second-hand bug in `apps/web/lib/motion/handTracker.ts` by permitting unmatched candidates and suppressing near-identical 21-landmark duplicates when the opposite arm lacks Pose wrist or track support (Codex probe `[1,2,1]` → `[1,1,1]` in both `mirror=false` and `mirror=true`, while preserving genuine two-hand prayer/clasp contact and fast second-hand entry). Refined face-relative contact in `apps/web/lib/motion/retargetThree.ts` by fixing the `+60` shoulder Z offset, adding nose-to-head-frame contact alignment (supporting head turns), and relaxing lateral ear-zone depth (`0.09 m` → `0.015 m`), cutting mouth/ear/brow contact errors by `40–46%` (`13.7 → 8.2 cm`, `17.0 → 9.1 cm`, `12.5 → 6.9 cm`) while preserving all Log 24, 26, and 28 controls. Verified `benchmark-duplicates-and-contact.mjs`, `benchmark-anatomical-ik.mjs`, `benchmark-dropouts.mjs`, `npm run check`, `npm test` (18 pass, 1 Postgres skip), and `npm run build` (`exit 0`). Sign recognition remains paused pending owner live check.


### Done — Anatomically constrained IK for Habi ([log](docs/logs/2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges.md))

- Extended `apps/web/lib/motion/retargetThree.ts` with bind-pose anatomical hand axes (both Left & Right), signed 1-DOF PIP/DIP hinges (`90°` sideways → `0.0°`, `-46.6°` reverse → `-5.0°`, deliberate `+46.6°` curl preserved at `+46.5°`), independent MCP spread, separate thumb opposition, swing-twist forearm/wrist decomposition (`84.1°` lateral wrist dislocation → `21.5°`), torso-space feasibility bounds, pre-cache NaN/degenerate/teleport rejection, and `ConstraintReport` review-interval flagging surfaced in `MotionCaptureLab.tsx`. Retargeter p95 latency stayed lightweight at `0.637 ms`, and all Log 24 & Log 26 controls remained preserved. Verified `benchmark-anatomical-ik.mjs`, `benchmark-dropouts.mjs`, `diagnose-forward-point.mjs`, `npm run check`, `npm test` (17 pass, 1 Postgres skip), and `npm run build` (`exit 0`). Sign recognition remains paused pending owner live check.


### Done — Short hand dropouts ([log](docs/logs/2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an.md))

- Reproduced Codex's Log 25 single-frame dropout wrist jump (`25.88 cm` 3D / `24.2 cm` Z, `63.1°` flexion jump) and fixed it in `apps/web/lib/motion/retargetThree.ts` by caching `lastPoseWrist`, preserving fused optical+pose depth Y with visibility-gated relative pose displacement during brief gaps (`1–8` frames), adding 2-frame smooth reacquisition (`alpha = 0.42`, zero added continuous latency), graceful prolonged-loss expiration (`9–24` frames down to rest), and stream/mirror/seek reset guards in `MotionCaptureLab.tsx`. Reduced 1–3 frame dropout displacement from `25.88 cm` → `0.00 cm` (stationary L/R) and `1.95 cm` (moving reacquisition) while preserving all Log 24 controls. Verified `benchmark-dropouts.mjs`, `diagnose-forward-point.mjs`, `npm run check`, `npm test` (16 pass, 1 Postgres skip), and `npm run build` (`exit 0`). Live check pending; sign recognition remains paused.


### Done — Forward pointing & tilt-invariant wrist depth ([log](docs/logs/2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl.md))

- Audited `00:19–00:32` of the owner's latest capture and built a stage-by-stage Habi rig diagnostic (`apps/web/scripts/diagnose-forward-point.mjs`). Fixed 3D-unprojected focal-scale optical depth (`sum(d_img)/sum(d_world_xy)` across 4 palm chords, resolving Log 22 pitch foreshortening), passed `poseVisibility` to gate occluded elbows (`vis >= 0.55`) with an axial-pole guard + `lastReliablePole`, raised IK reach from `96%` → `99.6%` (`89.8% / 52.4°` → `99.6% / 10.3°` flexion on full forward point), and switched finger clamping to per-joint relative bend in the unclamped palm frame (`DIP` curl error `-24.9°` → `0.0°`). Verified `diagnose-forward-point.mjs`, `benchmark-motion.mjs`, `npm run check`, `npm test` (15 pass, 1 Postgres skip), and `npm run build` (`exit 0`). Sign recognition remains paused pending owner live check.


### Done — Tracking stability before recognition ([log](docs/logs/2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades.md))

- Implemented all 7 prioritized tracking accuracy & lightweight performance upgrades in order while preserving Habi's design: isotropic video aspect-ratio coordinates (`0.00` error across `1280×720` vs `1280×1280`), rotation-invariant palm-length depth (`0.00` drift on `75px` vs `15px` edge-on palm), `requestVideoFrameCallback` unique-frame scheduling with elapsed-time recording/playback and adaptive Face cadence, O(1) `LiveNormalizer` + timestamp-aware `OneEuroMotionFilter` (`-22.6%` hold jitter, `2.7×` faster p95, `69.9%` fast-pulse retention, `0` frames timing error), `HandIdentityTracker` (`0/40` crossing swaps vs `14/40` naive), `worldLandmarks` perspective-free fingers, and anatomical wrist/finger/head-contact constraints. Verified with `node apps/web/scripts/benchmark-motion.mjs`, `npm run check`, `npm test` (15 pass, 1 Postgres skip), and `npm run build` (`exit 0`). Sign recognition remains paused until owner live-checks tracking feel.


### 1. Done — Private browser playback ([log](docs/logs/2026-12-18-12-private-local-browser-playback-viewer.md))

- Built `/lab/private-playback` (`apps/web/app/lab/private-playback/`), 100% local device file loading, zero network uploads, explicit action selection, 24 fps GLB-to-MP4 sync without crossing the 75/76 cut, keyboard controls, and 320px/1440px responsive layout. Caught and fixed unapplied `Hair` Mirror modifier in `UGNAI-Schoolboy.glb`. Verified 11/11 CDP browser checks + `tsc --noEmit`.

### 2. Done — Motion quality ([log](docs/logs/2026-12-18-13-schoolboy-motion-quality-audit-and-refinements.md))

- Audited all 150 frames (`schoolboy_motion_audit.py`). Fixed `gaze_left`/`gaze_right` cheek-bevel overlap (2 -> 0), added intra-clip quaternion smoothing (wrist/tip RMS accel down 16–22%, `LeftHandThumb3` f138 spike `24.84° -> 18.53°/f`), and refined chin/temple reach (`0` BVH intersections across head/face/hair/torso/L-R hands). Saved Checkpoint `05_motion_refined.blend`, updated `UGNAI-Schoolboy.blend` and `UGNAI-Schoolboy.glb`.

### 3. Done — Finish the Phase 1 dictionary ([log](docs/logs/2026-12-18-14-phase-1-dictionary-audit-session-persistence-and-auth-tests.md))

- Audited all Phase 1 checks. Added `HttpOnly; SameSite=Lax` session cookie persistence across `/api/account`, `/api/me`, and `account.tsx`, fixed React controlled/uncontrolled input warning, and expanded `tests/profile.test.mjs` for anonymous denial, cross-user isolation, and cookie lifecycle. Verified `tsc --noEmit`, `npm test` (4 pass, 1 Postgres skip without `TEST_DATABASE_URL`), and 24/24 browser QA with 0 console errors.

### 4. Done — Local contribution workflow ([log](docs/logs/2026-12-18-15-local-contribution-workflow-and-dual-review-governance.md))

- Added local schema extension (`apps/web/db/002_contributions.sql`), governance domain module (`apps/web/lib/contributions.mjs`), and isolated SQLite tests (`apps/web/tests/contributions.test.mjs`) verifying direct entry creation, multiple regional demonstrations, separate consent purposes, private preview authorization, fidelity vs. expert-only linguistic review separation, zero raw source fallback, revision preservation during edits, and withdrawal cascade. Verified `npm run check`, `npm test` (7 pass, 1 Postgres skip), and `npm run build` (`exit 0`).

## Owner and community decisions

Keep development local. Never read secret environment files, upload recordings, publish assets, deploy, change hosted Supabase or push remote changes without the applicable owner approval. Document proposed hosted changes and wait for explicit approval. Asset rights, participant consent and Deaf FSL review remain open. Prepare review materials privately. Do not claim validation or contact anyone on the owner's behalf.

[Assignment log](docs/logs/2026-12-18-11-neon-development-workboard.md)
