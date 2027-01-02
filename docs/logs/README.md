# UGN.AI change history

[Knowledge index](../README.md) · [Decision log](../decisions.md) · [Entry template](template.md)

Use these notes to retrace a change, especially a failed approach. The
decision log records the direction we chose. Each entry here records what
we tried, evidence, and what the next person should check.

## Find prior work

Start with the matching topic in the table. Follow **Prior context** back to
the reason for a change or **Follow-ups** forward to a later fix. Search the
folder by error message, filename, or topic if you only know a symptom.

```powershell
rtk proxy rg -n -i "postgre|AccessTokenRequiredError" docs/logs
```

The first seven entries reconstruct milestones from the project conversation,
workspace files, and available Git history. They summarize related attempts.
Only the initialization entry has matching commit IDs. Dates are project local
time (Asia/Shanghai). Entries marked **In progress** need a completed report.

## Add a change

From the repository root with Node 24, use the earlier filename without
`.md`. Pass several IDs after `--from` if the work spans topics.

```powershell
node docs/logs/new.mjs "Refresh sign-in sessions" --from 2026-12-16-05-auth
```

For an unrelated topic run `node docs/logs/new.mjs "Short title"`. The helper
creates a dated file, updates this table, and adds links in both directions.
It does not watch saves or commit files. Finish the generated Markdown and
replace the table's **In progress** with a short result. Review all linked
files in the diff. Keep existing IDs stable when merging parallel work.

Write one entry per distinct outcome, even if no code survived. Include
related retries, checks and log edits together. For a later correction add a
new entry that explains what changed, preserving the old evidence. Use relative
links to files and decisions. Omit credentials, environment values, personal
details and contributor media.

## Entries

| Change | Outcome |
| --- | --- |
| [2027-01-02-14-deliver-verified-android-updates-through-github-releases · Deliver verified Android updates through GitHub Releases](2027-01-02-14-deliver-verified-android-updates-through-github-releases.md) | Public preview 501 installed over 500 through the Android updater. |
| [2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging · Verify Habi rig and animation framing before packaging](2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging.md) | 600 synthetic views passed. No sign released. |
| [2027-01-02-12-streamline-bilingual-dictionary-browsing · Streamline bilingual dictionary browsing](2027-01-02-12-streamline-bilingual-dictionary-browsing.md) | Exact matches first. Both Light senses verified on Android 14. |
| [2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator · Profile repeat camera sessions on the synthetic emulator](2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator.md) | 10/10 camera releases. Residual RSS needs longer testing. |
| [2027-01-02-10-clarify-accessible-framing-and-retry-guidance · Clarify accessible framing and retry guidance](2027-01-02-10-clarify-accessible-framing-and-retry-guidance.md) | Mirrored cues tested and camera release verified |
| [2027-01-02-09-automate-emulator-guest-and-habi-regression-checks · Automate emulator guest and Habi regression checks](2027-01-02-09-automate-emulator-guest-and-habi-regression-checks.md) | Android 14 smoke test passed twice |
| [2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback · Inspect Habi hands and guard per-word playback](2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md) | Hand views tested, no approved demonstrations bundled |
| [2027-01-02-07-guide-a-private-camera-framing-check · Guide a private camera framing check](2027-01-02-07-guide-a-private-camera-framing-check.md) | Opt-in framing and automatic release tested with simulations |
| [2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android · Improve dictionary navigation and large text on Android](2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md) | Clean install, upgrade and 200% layouts checked |
| [2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator · Test versioned offline dictionary on Android emulator](2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator.md) | 53 sample entries, emulator upgrade and return flow verified |
| [2027-01-02-04-run-remote-android-checks-on-isolated-emulator · Run remote Android checks on isolated emulator](2027-01-02-04-run-remote-android-checks-on-isolated-emulator.md) | CPU emulator checks passed, GPU emulator exited |
| [2027-01-02-03-measure-two-hand-coverage-and-tracking-latency · Measure two hand coverage and tracking latency](2027-01-02-03-measure-two-hand-coverage-and-tracking-latency.md) | Separate hand counts and session means tested |
| [2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui · Reduce tracking lag and clarify Android performance UI](2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui.md) | Infinix one-hand GPU test averaged 17.5 FPS |
| [2027-01-02-01-test-android-probe-on-infinix-x6731 · Test Android probe on Infinix X6731](2027-01-02-01-test-android-probe-on-infinix-x6731.md) | Infinix hand detection confirmed, comparison pending |
| [2027-01-01-08-measure-offline-hand-tracking-on-android · Measure offline hand tracking on Android](2027-01-01-08-measure-offline-hand-tracking-on-android.md) | Offline inference ran on AVD, phone required |
| [2027-01-01-07-gate-front-camera-in-android-practice · Gate front camera in Android practice](2027-01-01-07-gate-front-camera-in-android-practice.md) | Camera opened and released on AVD |
| [2027-01-01-06-reproduce-android-probe-and-audit-local-inventory · Reproduce Android probe and audit local inventory](2027-01-01-06-reproduce-android-probe-and-audit-local-inventory.md) | Baseline installed, launch timed out |
| [2027-01-01-05-animate-habi-in-android-probe · Animate Habi in Android probe](2027-01-01-05-animate-habi-in-android-probe.md) | Synthetic Habi playback tested, hardware pending |
| [2027-01-01-04-build-isolated-android-device-probe · Build isolated Android device probe](2027-01-01-04-build-isolated-android-device-probe.md) | Android 14 emulator install passed, phone pending |
| [2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance · Assess Android pilot feasibility and Hello clearance](2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance.md) | Device trial blocked, Hello clearance pending |
| [2027-01-01-02-prioritize-core-phone-release-and-consolidate-delivery-tracking · Prioritize core phone release and consolidate delivery tracking](2027-01-01-02-prioritize-core-phone-release-and-consolidate-delivery-tracking.md) | Android scope and weekly plan recorded |
| [2026-12-24-08-make-git-sync-automatic-at-task-completion · Make Git sync automatic at task completion](2026-12-24-08-make-git-sync-automatic-at-task-completion.md) | Agent workflow documented |
| [2026-12-24-07-build-smart-habi-inspection-and-section-replay · Build Smart Habi inspection and section replay](2026-12-24-07-build-smart-habi-inspection-and-section-replay.md) | Inspection and section playback verified |
| [2026-12-24-06-set-up-repeatable-git-checkpoints-and-remote-verification · Set up repeatable Git checkpoints and remote verification](2026-12-24-06-set-up-repeatable-git-checkpoints-and-remote-verification.md) | Workflow tested locally, GitHub sync pending |
| [2026-12-24-05-improve-habi-player-and-focused-replay · Improve Habi player and focused replay](2026-12-24-05-improve-habi-player-and-focused-replay.md) | Study replay verified |
| [2026-12-24-04-avoid-redundant-paused-habi-renders-during-animation-rounds · Avoid redundant paused Habi renders during animation rounds](2026-12-24-04-avoid-redundant-paused-habi-renders-during-animation-rounds.md) | Playback and retry verified |
| [2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities · Integrate private Habi encyclopedia and review activities](2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md) | Private demo verified |
| [2026-12-24-02-build-encyclopedia-discovery-and-review-loop · Build encyclopedia discovery and review loop](2026-12-24-02-build-encyclopedia-discovery-and-review-loop.md) | Camera-free Explore -> Discover -> Watch -> Save -> Play -> Review loop built & verified (99/100 tests, 9/9 Chrome CDP QA at 1280/768/320px, 7 screenshots, 0 camera/private calls, build & V3 freeze pass). |
| [2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon · Assign interactive encyclopedia sprint to Neon](2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon.md) | Encyclopedia handout ready |
| [2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition · Prepare independent evaluation and simulated live recognition](2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition.md) | Eval packet + 10 refusal guards verified; simulated stream (manual + causal auto-segment, 15/15 scenarios, 0 false starts/misses) & Studio CDP QA (13/13, prod 404, 95/96 tests) passed; webcam stays disabled. |
| [2026-12-23-01-hand-off-live-recognition-preparation-to-neon · Hand off live recognition preparation to Neon](2026-12-23-01-hand-off-live-recognition-preparation-to-neon.md) | Neon handout ready |
| [2026-12-22-07-build-synthetic-recognition-studio · Build synthetic recognition studio](2026-12-22-07-build-synthetic-recognition-studio.md) | Synthetic lab verified |
| [2026-12-22-06-freeze-v3-recognition-baseline · Freeze V3 recognition baseline](2026-12-22-06-freeze-v3-recognition-baseline.md) | V3 frozen (0/456 replay diff), independent eval CLI + dry-run/refusals verified, Chrome Web Worker 14/14 parity (p95 4.5ms RTT, 0 camera/network). |
| [2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon · Hand off V3 freeze and browser readiness to Neon](2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon.md) | Readiness handout prepared |
| [2026-12-22-04-evaluate-offline-recognition-v3 · Evaluate offline recognition V3](2026-12-22-04-evaluate-offline-recognition-v3.md) | V3 (bodyNorm + thumbOpposition) reached 29/34 (85.3%), 0 wrong, 4/422 FA (0.95%), p95 7.59ms offline (86/87 tests, check & build pass). |
| [2026-12-22-03-assign-offline-recognition-v3-to-neon · Assign offline recognition V3 to Neon](2026-12-22-03-assign-offline-recognition-v3-to-neon.md) | V3 handout ready |
| [2026-12-22-02-evaluate-multi-reference-recognition · Evaluate multi-reference recognition](2026-12-22-02-evaluate-multi-reference-recognition.md) | Pure --multi regressed (19/34, 31 FA); V2 + thumb/two-hand/active-hand reached 23/34, 0 wrong, 7/422 FA offline (82/83 tests, check & build pass). |
| [2026-12-22-01-hand-off-offline-recognition-v2-to-neon · Hand off offline recognition V2 to Neon](2026-12-22-01-hand-off-offline-recognition-v2-to-neon.md) | Handout ready for Neon |
| [2026-12-21-08-compare-time-aligned-hand-sequences-offline · Compare time aligned hand sequences offline](2026-12-21-08-compare-time-aligned-hand-sequences-offline.md) | Offline comparison, 26 false accepts |
| [2026-12-21-07-benchmark-five-sign-reference-matching-offline · Benchmark five sign reference matching offline](2026-12-21-07-benchmark-five-sign-reference-matching-offline.md) | Offline only, high false acceptance |
| [2026-12-21-06-simplify-bilingual-practice-feedback · Simplify bilingual practice feedback](2026-12-21-06-simplify-bilingual-practice-feedback.md) | Verified in synthetic browser test |
| [2026-12-21-05-fix-camera-preview-startup-in-practice · Fix camera preview startup in practice](2026-12-21-05-fix-camera-preview-startup-in-practice.md) | Camera startup race reproduced and fixed with simulated webcam verification. |
| [2026-12-21-04-private-sign-dictionary-and-assessment-pilot · Private sign dictionary and assessment pilot](2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md) | Local dictionary, five reference profiles and Hello movement comparison verified with synthetic and browser checks. |
| [2026-12-21-03-refine-habi-framing-contact-handshape-rest-and-review-workflow · Refine Habi framing contact handshape rest and review workflow](2026-12-21-03-refine-habi-framing-contact-handshape-rest-and-review-workflow.md) | 0/131 cropped (desktop & 320px), 0 clear torso hits, YES PIP fixed, 587 candidates ranked, A/B compare & relaxed rest verified (69/70 tests, build, 12/12 WebGL QA). |
| [2026-12-21-02-assign-neon-private-habi-animation-refinement · Assign Neon private Habi animation refinement](2026-12-21-02-assign-neon-private-habi-animation-refinement.md) | Neon handoff ready for private refinement. |
| [2026-12-21-01-ease-habi-playback-through-neutral-rest · Ease Habi playback through neutral rest](2026-12-21-01-ease-habi-playback-through-neutral-rest.md) | Gallery and dictionary ease through a shared neutral pose. |
| [2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs · Isolate Habi rest pose between gallery signs](2026-12-20-27-isolate-habi-rest-pose-between-gallery-signs.md) | Fixed inherited poses. Frame 50 matches across sign orders. |
| [2026-12-20-26-correct-habi-finger-skinning · Correct Habi fingertip overcurl](2026-12-20-26-correct-habi-finger-skinning.md) | Corrected compensatory fingertip overcurl in both rigs. |
| [2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig · Prototype Habi elbow volume and forearm twist rig](2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig.md) | Opt-in v2 arm rig checked in Blender and against 131 clips. |
| [2026-12-20-24-investigate-finger-flexion-flips · Investigate finger flexion flips](2026-12-20-24-investigate-finger-flexion-flips.md) | Prevented folded PIP angle flips. 19 fewer large hinge steps. |
| [2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback · Blend first detected finger poses and unify Habi playback](2026-12-20-23-blend-first-detected-finger-poses-and-unify-habi-playback.md) | Late finger entry and shared playback verified. 32 clips remain flagged. |
| [2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition · Trace peak finger jumps to hand reacquisition](2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition.md) | All 34 large finger peaks coincided with raw hand reacquisition. |
| [2026-12-20-21-repair-habi-playback-determinism-arm-twist-continuity-and-tracki · Repair Habi playback determinism, arm-twist continuity, and tracking gaps](2026-12-20-21-repair-habi-playback-determinism-arm-twist-continuity-and-tracki.md) | 0/131 core6 >= 60° (down from 14), 0.000° seek discrepancy, 60/61 tests + build + Chrome visual QA passed |
| [2026-12-20-20-hydrogen-habi-motion-repair-handoff · Hydrogen Habi motion repair handoff](2026-12-20-20-hydrogen-habi-motion-repair-handoff.md) | Hydrogen repair plan and regression criteria documented. |
| [2026-12-20-19-inspect-habi-playback-discontinuities · Inspect Habi playback discontinuities](2026-12-20-19-inspect-habi-playback-discontinuities.md) | Reproduced HOW_MANY snap and seek divergence. Broad grace period regressed other clips. |
| [2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery · Complete Habi FSL reference library pipeline and review gallery](2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery.md) | 131/131 converted (88 Ready, 43 Needs adjustment, 0 Blocked), QA benchmark & /lab/sign-library verified |
| [2026-12-20-17-queue-private-habi-dataset-conversions-for-neon · Queue private Habi dataset conversions for Neon](2026-12-20-17-queue-private-habi-dataset-conversions-for-neon.md) | 23 private tracks checked, 105 video labels queued. Neon launch blocked. |
| [2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages · Separate explore dictionary entry and practice pages](2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md) | Separate discovery, results, sign and practice pages. Mobile return paths checked. |
| [2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors · Prevent stale dictionary and Habi request errors](2026-12-20-15-prevent-stale-dictionary-and-habi-request-errors.md) | Four observed cancellation errors fixed, extension warning isolated |
| [2026-12-20-14-show-empty-demonstration-notice-in-entrydetail · Show empty demonstration notice in EntryDetail](2026-12-20-14-show-empty-demonstration-notice-in-entrydetail.md) | Unwrapped `.demos-section` so zero-clip entries show empty notice without `0 clips` badge; verified at 1440px and 320px, check and 45/45 tests passed |
| [2026-12-20-13-fix-320px-playback-toolbar-wrapping · Fix 320px playback toolbar wrapping](2026-12-20-13-fix-320px-playback-toolbar-wrapping.md) | Mobile toolbar switched to wrapping flex; verified at 320px and 1440px, check and 45/45 tests passed |
| [2026-12-20-12-approved-dictionary-ui-baseline · Approved dictionary UI baseline](2026-12-20-12-approved-dictionary-ui-baseline.md) | Visual baseline approved, CLI sign-in pending |
| [2026-12-20-11-neon-local-ui-review-loop · Neon local UI review loop](2026-12-20-11-neon-local-ui-review-loop.md) | Local runner tested with simulated agents, sign-in pending |
| [2026-12-20-10-minimal-oklch-dictionary-design · Minimal OKLCH dictionary design](2026-12-20-10-minimal-oklch-dictionary-design.md) | Minimal dictionary verified at four widths |
| [2026-12-20-09-hello-reversal-across-tracking-discontinuity · Hello reversal across tracking discontinuity](2026-12-20-09-hello-reversal-across-tracking-discontinuity.md) | Cross-jump false match reproduced on both hands |
| [2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion · Fix two-frame tracking jump false positive and prepare expansion inventory](2026-12-20-08-fix-two-frame-tracking-jump-false-positive-and-prepare-expansion.md) | Time-aware jump rejection (46/46 two-frame offsets unclear), fast/variable controls & expansion shortlist verified (42/42 tests + build) |
| [2026-12-20-07-hello-two-frame-jump-review · Hello two frame jump review](2026-12-20-07-hello-two-frame-jump-review.md) | Two-frame jump reproduced at 19 of 23 offsets |
| [2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches · Fix camera lifecycle race and Hello coach false-positive matches](2026-12-20-06-fix-camera-lifecycle-race-and-hello-coach-false-positive-matches.md) | Token-guarded camera cleanup, spike/drift/confidence rejection & 40/40 tests + live browser race QA passed |
| [2026-12-20-05-hello-coach-and-camera-lifecycle-review · Hello coach and camera lifecycle review](2026-12-20-05-hello-coach-and-camera-lifecycle-review.md) | Two false matches reproduced, late-start cleanup risk flagged |
| [2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided · Build neighborhood FSL encyclopedia, Habi watch player, and guided webcam practice](2026-12-20-04-build-neighborhood-fsl-encyclopedia-habi-watch-player-and-guided.md) | Neighborhood map/list/search, Habi 3D pilot player & pre-IK webcam coach verified (36/36 tests, build & CDP QA passed) |
| [2026-12-20-03-neon-dictionary-practice-implementation-handoff · Neon dictionary practice implementation handoff](2026-12-20-03-neon-dictionary-practice-implementation-handoff.md) | Ready for Neon in shared checkout |
| [2026-12-20-02-dictionary-first-camera-practice-plan · Dictionary first camera practice plan](2026-12-20-02-dictionary-first-camera-practice-plan.md) | Owner priorities and proposed camera pilot documented |
| [2026-12-20-01-authenticated-local-lesson-review · Authenticated local lesson review](2026-12-20-01-authenticated-local-lesson-review.md) | Local role, revocation and browser checks passed |
| [2026-12-19-07-course-dashboard-and-daily-practice · Course dashboard and daily practice](2026-12-19-07-course-dashboard-and-daily-practice.md) | Personal milestones and next-day review verified |
| [2026-12-19-06-account-progress-session-protection · Account progress session protection](2026-12-19-06-account-progress-session-protection.md) | Two mock accounts and concurrent saves verified |
| [2026-12-19-05-local-lesson-authoring-and-review · Local lesson authoring and review](2026-12-19-05-local-lesson-authoring-and-review.md) | Simulated revisions and production guards verified |
| [2026-12-19-04-dictionary-lesson-links-beyond-page-one · Dictionary lesson links beyond page one](2026-12-19-04-dictionary-lesson-links-beyond-page-one.md) | Off-page selection and return verified |
| [2026-12-19-03-curriculum-and-exercise-engine · Curriculum and exercise engine](2026-12-19-03-curriculum-and-exercise-engine.md) | Eight preview units and translation retries verified |
| [2026-12-19-02-prepare-private-learner-progress-migration · Prepare private learner progress migration](2026-12-19-02-prepare-private-learner-progress-migration.md) | Prepared locally, PostgreSQL execution pending |
| [2026-12-19-01-beginner-learning-path-and-content-inventory · Beginner learning path and content inventory](2026-12-19-01-beginner-learning-path-and-content-inventory.md) | Three lessons verified in Chromium at 320 px |
| [2026-12-18-36-fixture-dictionary-round-trip · Fixture dictionary round trip](2026-12-18-36-fixture-dictionary-round-trip.md) | Correct preview entry and saved lesson step verified |
| [2026-12-18-35-learning-dashboard-and-scheduled-review · Learning dashboard and scheduled review](2026-12-18-35-learning-dashboard-and-scheduled-review.md) | Daily goals, streaks and scheduled reviews verified locally |
| [2026-12-18-34-isolate-lesson-progress · Isolate lesson progress](2026-12-18-34-isolate-lesson-progress.md) | No request DDL. Browser storage isolation verified |
| [2026-12-18-33-learning-progress-isolation-review · Learning progress isolation review](2026-12-18-33-learning-progress-isolation-review.md) | Three tests passed. Progress storage issues queued |
| [2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui · Build camera-free UGN.AI Learn platform with beginner lesson, quiz, progress, and review](2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui.md) | Built /learn, /api/learn, /api/learn/progress, Dictionary deep-link return, DESIGN.md UI & 21/21 tests + build passed |
| [2026-12-18-31-prioritize-camera-free-learning · Prioritize camera-free learning](2026-12-18-31-prioritize-camera-free-learning.md) | Learning prioritized. First lesson queued for Neon |
| [2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac · Suppress phantom duplicate hands and refine face-relative contact accuracy](2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac.md) | Codex duplicate probe [1,2,1] -> [1,1,1] (both mirrors), two-hand contact preserved, mouth/ear/brow errors cut 40-46%; 18/18 tests & build passed |
| [2026-12-18-29-duplicate-hand-and-contact-review · Duplicate hand and contact review](2026-12-18-29-duplicate-hand-and-contact-review.md) | Reproduced false second hand on synthetic duplicate detections |
| [2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges · Implement anatomically constrained IK with signed finger hinges, decomposed wrist, and review flagging](2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges.md) | 90° sideways PIP -> 0°, -46.6° reverse -> -5°, 84° wrist dev -> 21.5°, NaN/teleport rejected + review flags, 0.637ms p95; 17/17 tests & build passed |
| [2026-12-18-27-anatomical-ik-constraint-audit · Anatomical IK constraint audit](2026-12-18-27-anatomical-ik-constraint-audit.md) | Reproduced 90 degree sideways finger bend. Constrained IK queued |
| [2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an · Eliminate short hand dropout flicker with temporal continuity and graceful expiry](2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an.md) | 25.88 cm -> 0.00 cm (1-3 frame dropouts L/R), 1.95 cm moving reacquisition, graceful prolonged-loss expiry; 16/16 tests & build passed |
| [2026-12-18-25-single-frame-dropout-diagnosis · Single frame dropout diagnosis](2026-12-18-25-single-frame-dropout-diagnosis.md) | One dropped detection caused 24.2 cm wrist jump in Habi simulation |
| [2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl · Fix forward-reaching, pitch depth, elbow occlusion, and finger curl accuracy](2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl.md) | 99.6% forward reach (10.3° flex), visibility-gated axial-safe elbow pole, 3D-unprojected pitch depth & 0° DIP curl error; 15/15 tests & build passed |
| [2026-12-18-23-forward-reach-and-pointing-diagnosis · Forward reach and pointing diagnosis](2026-12-18-23-forward-reach-and-pointing-diagnosis.md) | Forward reach mismatch observed. Stage isolation pending |
| [2026-12-18-22-tracking-benchmark-cross-check · Tracking benchmark cross-check](2026-12-18-22-tracking-benchmark-cross-check.md) | Eight tests passed. Projected palm shortening still changes depth |
| [2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades · Tracking accuracy and lightweight performance upgrades](2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades.md) | 0.00 aspect/rotation depth drift, One Euro (-22.6% jitter, 2.7x faster), 0/40 crossing swaps, rVFC unique frames, 15/15 tests & build passed |
| [2026-12-18-20-lightweight-tracking-diagnosis · Lightweight tracking diagnosis](2026-12-18-20-lightweight-tracking-diagnosis.md) | Reproduced depth error. Lightweight fixes queued for Neon |
| [2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d · Build fluid from-scratch Habi avatar and upgrade Perspective Z-depth retargeting](2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d.md) | Built Habi 61-bone fluid rig (clavicles, ForeArmRoll, 16 morphs, 440 KB GLB), Perspective 3D + Z-depth fusion; 11/11 tests passed |
| [2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl · Fix live and upload motion sync bugs and add live skeleton overlay](2026-12-18-18-fix-live-and-upload-motion-sync-bugs-and-add-live-skeleton-overl.md) | Fixed palm 180° flip, cross-body arm swap, 15s clip cap, elbow pinch & added live skeleton; 11/11 tests passed |
| [2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab · Shared MediaPipe motion core and zero-Blender reconstruction lab](2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab.md) | Offline MediaPipe core, pure-TS Three.js retargeter, /lab/motion-capture & 10/10 tests passed |
| [2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack · Schoolboy 7-sign FSL retargeting pack](2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack.md) | 7 FSL signs (525 frames, 0 BVH hits) exported to 1.07 MB multi-action GLB |
| [2026-12-18-15-local-contribution-workflow-and-dual-review-governance · Local contribution workflow and dual-review governance](2026-12-18-15-local-contribution-workflow-and-dual-review-governance.md) | Local contribution schema, dual-review/withdrawal logic, 7/7 local tests & build passed |
| [2026-12-18-14-phase-1-dictionary-audit-session-persistence-and-auth-tests · Phase 1 dictionary audit, session persistence, and auth tests](2026-12-18-14-phase-1-dictionary-audit-session-persistence-and-auth-tests.md) | HttpOnly session cookie, zero-warning account UI, 24/24 browser QA & unit tests passed |
| [2026-12-18-13-schoolboy-motion-quality-audit-and-refinements · Schoolboy motion quality audit and refinements](2026-12-18-13-schoolboy-motion-quality-audit-and-refinements.md) | Jitter -17–22%, thumb spike -25%, 0 BVH hits & 0 gaze overlaps verified |
| [2026-12-18-12-private-local-browser-playback-viewer · Private local browser playback viewer](2026-12-18-12-private-local-browser-playback-viewer.md) | Local-only GLB+MP4 viewer, Hair mirror GLB fix & 11/11 browser QA passed |
| [2026-12-18-11-neon-development-workboard · Neon development workboard](2026-12-18-11-neon-development-workboard.md) | Neon assigned local development. Private viewer ready to start |
| [2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews · Schoolboy facial rig, GLB export, and video previews](2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews.md) | 11 facial shape keys, 595 KB GLB round-trip & 24 fps MP4 previews verified |
| [2026-12-18-09-schoolboy-finger-rig · Schoolboy finger rig](2026-12-18-09-schoolboy-finger-rig.md) | 65-bone 5-finger schoolboy rig, 16 pose checks, 150-frame trials (0 BVH hits) & 3-way comparison verified |
| [2026-12-18-08-schoolboy-model-neon-handoff · Schoolboy model Neon handoff](2026-12-18-08-schoolboy-model-neon-handoff.md) | Schoolboy inspected and Neon brief ready |
| [2026-12-18-07-low-poly-boy-comparison · Low poly boy comparison](2026-12-18-07-low-poly-boy-comparison.md) | Two boy rigs compared. FBX reach needs work |
| [2026-12-18-06-boy-model-signing-rig · Boy model signing rig](2026-12-18-06-boy-model-signing-rig.md) | Boy rig and two private motion tests verified in Blender |
| [2026-12-18-05-cartoon-presenter-blockout · Cartoon presenter blockout](2026-12-18-05-cartoon-presenter-blockout.md) | Two private animated studies with fixed expressions |
| [2026-12-18-04-blender-presenter-reference-scene · Blender presenter reference scene](2026-12-18-04-blender-presenter-reference-scene.md) | Local Blender file reopened with both sheets packed |
| [2026-12-18-03-presenter-player-concept-mockups-for-habi-and-aya · Presenter player concept mockups for Habi and Aya](2026-12-18-03-presenter-player-concept-mockups-for-habi-and-aya.md) | Desktop/320px concept mockups, backdrop study & review doc ready; live app unchanged |
| [2026-12-18-02-cartoon-presenter-direction · Cartoon presenter direction](2026-12-18-02-cartoon-presenter-direction.md) | Cartoon references ready for review |
| [2026-12-18-01-presenter-concepts-and-neon-handoff · Presenter concepts and Neon handoff](2026-12-18-01-presenter-concepts-and-neon-handoff.md) | Two concept sheets ready for design review |
| [2026-12-17-08-reduce-hand-replay-jitter · Reduce hand replay jitter](2026-12-17-08-reduce-hand-replay-jitter.md) | Raw and smoothed playback verified. Mesh acceleration RMS down 58–59% |
| [2026-12-17-07-upper-body-reconstruction · Upper body reconstruction](2026-12-17-07-upper-body-reconstruction.md) | Both upper-body replays tested offline. Depth and timing remain estimates |
| [2026-12-17-06-hello-and-thank-you-motion-transfer · Hello and Thank You motion transfer](2026-12-17-06-hello-and-thank-you-motion-transfer.md) | Two private Blender replays and comparison viewer. Fingertip offsets remain |
| [2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui · Frontend design system and avatar-ready dictionary UI](2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui.md) | Design system, avatar-ready player, 24/24 browser QA, check/test/build passed |
| [2026-12-17-04-inspect-downloaded-fsl-datasets · Inspect downloaded FSL datasets](2026-12-17-04-inspect-downloaded-fsl-datasets.md) | 1,107 arrays and 2,130 video headers and first frames checked |
| [2026-12-17-03-fsl-dataset-intake · FSL dataset intake](2026-12-17-03-fsl-dataset-intake.md) | Local folders and NumPy inspector ready. Downloads blocked |
| [2026-12-17-02-fsl-dataset-research · FSL dataset research](2026-12-17-02-fsl-dataset-research.md) | Two CC BY 4.0 records verified, sample inspection pending |
| [2026-12-17-01-blender-bridge-and-neutral-rig-test · Blender bridge and neutral rig test](2026-12-17-01-blender-bridge-and-neutral-rig-test.md) | Shared animation verified on two 32-bone hand rigs over 144 frames |
| [2026-12-16-10-wsl-transfer · WSL transfer](2026-12-16-10-wsl-transfer.md) | Copy helper tested with a fixture. WSL run pending |
| [2026-12-16-09-repair-npm-optional-dependencies · Repair npm optional dependencies](2026-12-16-09-repair-npm-optional-dependencies.md) | Invalid Version reproduced and repaired. Online installation pending |
| [2026-12-16-08-logs · Linked change history](2026-12-16-08-logs.md) | Added entry generator and reconstructed seven milestones |
| [2026-12-16-07-avatars · Avatar direction](2026-12-16-07-avatars.md) | Documented two presenters and a private pilot. No assets built |
| [2026-12-16-06-frontend · Neon handoff](2026-12-16-06-frontend.md) | Design brief ready. Parallel checkout deferred |
| [2026-12-16-05-auth · Live account and profile](2026-12-16-05-auth.md) | Confirmed sign-in and saved profile. Session persistence pending |
| [2026-12-16-04-schema · Hosted dictionary](2026-12-16-04-schema.md) | Replaced test table with ten RLS-enabled tables |
| [2026-12-16-03-supabase · Project connection](2026-12-16-03-supabase.md) | CLI login isolated. Owner ran deployment and public read passed |
| [2026-12-16-02-prototype · Dictionary prototype](2026-12-16-02-prototype.md) | Offline build and browser tests passed. CI unverified |
| [2026-12-16-01-foundation · Repository and knowledge base](2026-12-16-01-foundation.md) | Merged independent histories and synced main |
