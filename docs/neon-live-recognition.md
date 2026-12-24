# Neon handout | Prepare live recognition

**23 December 2026.** Build and verify the path from a timed stream of frames to one recognition result. Use simulated input throughout this sprint. Prepare independent evaluation materials in parallel. Finish both workstreams even if real recordings are unavailable.

## Starting point

Read [AGENTS.md](../AGENTS.md), [knowledge index](README.md), [avatars](avatars.md), [governance](governance.md), [V3 freeze](logs/2026-12-22-06-freeze-v3-recognition-baseline.md), [Studio](logs/2026-12-22-07-build-synthetic-recognition-studio.md) and [evaluation protocol](v3-independent-evaluation.md). Preserve unrelated work. From the repository root on Windows with Node 24 run

~~~powershell
git status --short
node docs/logs/new.mjs "Prepare independent evaluation and simulated live recognition" --from 2026-12-23-01-hand-off-live-recognition-preparation-to-neon
Set-Location apps/web
node scripts/verify-v3-freeze.mjs
node scripts/evaluate-independent.mjs --dry-run
node scripts/test-browser-worker.mjs
~~~

The [existing studio](../apps/web/app/lab/recognition/Studio.tsx) scores entire generated clips. It builds its templates from the same synthetic generator. Successful matches demonstrate wiring only. The archived development benchmark uses different references. Keep these results separate.

## A. Prepare a reviewable evaluation packet

- Extend the existing protocol and [runner](../apps/web/scripts/evaluate-independent.mjs) where needed. Avoid a second manifest format. Supply a clearly fictional example manifest, exact validation steps and expected refusal messages. Demonstrate that synthetic examples cannot be mistaken for approved holdout data.
- Write a short facilitator checklist and plain English and Filipino participant instructions for review. Explain the task, voluntary participation, stopping, what stays in memory, any proposed retained data, access, withdrawal and deletion. Leave undecided retention periods and contacts visibly pending. Separate recording, storage, publication and training choices. No recruiting, collecting recordings or sending messages in this sprint.
- Prepare a trial sheet for Hello, Thanks, One, Two and Three, unrelated motions, idle periods and incomplete tracking. Include static palms, similar numbers and two-handed controls. Record variant review and uncertainty separately from expected labels. Ask educators to review height, thumb position and regional differences before labels are locked.
- Predeclare the eligible reference bank, separation evidence, sampling plan, per-sign and per-signer measures, handling of unusable attempts and go/hold criteria for owner and Deaf FSL educator review. Account for abstentions. Never infer signer separation from different filenames or newly assigned IDs. Existing archives lack reliable signer IDs.
- Run synthetic dry runs and refusal tests only. Do not execute real holdout scoring. Report unresolved permissions, cohort separation and educator review explicitly.

## B. Implement the timed recognition path

1. **Keep the existing demo working.** Add a clearly labeled simulated stream option in the same development-only Studio. Retain full-clip analysis, ranking, rejection explanations and optional Hello Habi comparison. No new public route or camera permission. Preserve the minimal OKLCH layout and keyboard access.
2. **Separate frame delivery from scoring.** Feed timestamped [synthetic frames](../apps/web/lib/motion/syntheticClips.mjs) incrementally. Use a controllable clock in tests. Keep a bounded in-memory attempt buffer. Never access future frames to determine start or stop. Test a fake stream adapter against [camera lifecycle](../apps/web/lib/motion/cameraLifecycle.ts) independently of the UI. Reuse the [practice pipeline](../apps/web/app/components/PracticeStudio.tsx) as the contract for raw landmarks and normalization. Do not normalize already normalized fixtures twice.
3. **Establish a manual control.** Start, finish, cancel and retry a simulated attempt. Submit the captured window exactly once to the [existing worker](../apps/web/lib/motion/recognitionWorker.mjs). When the window matches a full fixture, require the same ranking, prediction and rejection reason as full-clip analysis. Display tracking quality separately from the predicted label.
4. **Experiment with automatic boundaries.** Compare against manual windows. Detect sustained hand presence and intentional motion, preserve static number holds and short pauses, and avoid treating rest or dropout as a sign. Include a finite timeout and manual fallback. Document timing choices. Keep automatic segmentation opt-in if it misses static signs or over-triggers. Do not change frozen V3 preprocessing, features, templates, thresholds or weights.
5. **Make failures observable.** Show waiting, capturing, analyzing, result and insufficient tracking states. Report observed frames, capture duration, rejection reason and worker round trip. Keep detailed diagnostics collapsed. Never describe distance as confidence or a predicted sign as proof of correct signing.
6. **Cancel safely.** On retry, navigation, hidden tab or unmount, invalidate stale results, release mock tracks and extractor, clear buffers and timers, and terminate unused workers. Test late startup, rapid retries and Strict Mode remounts. No persistence, uploads, analytics payloads or private clips in client bundles.

## Acceptance checks

- Exercise all five generated targets and both existing control samples in manual and automatic modes. Add idle-only, held handshape, leading/trailing rest, mirrored, variable frame rate, duplicate timestamps, prolonged gaps and two adjacent attempts. Report false starts, missed windows, duplicate decisions and start/end timing error against scripted boundaries.
- Require zero stale results, zero score submissions for canceled attempts, bounded buffers and zero hardware camera requests. Verify fake tracks are released. If automatic boundaries fail, retain manual mode and document the failing cases.
- Run browser QA at 320px and desktop widths, including keyboard-only use, reduced motion, Habi comparison, sample changes and cleanup. Verify no external requests, no camera prompts, no overflow, and production HTTP 404 on /lab/recognition. Keep existing Hello practice unchanged.
- Repeat the three starting checks. Expect zero V3 replay discrepancies across 456 queries on the existing inventory. Run npm.cmd test, npm.cmd run check and npm.cmd run build. Preserve running dev servers. Log failed attempts and skipped checks.
- Update the workboard, knowledge index and linked logs. Return changed files, exact reproduction commands, browser evidence, a manual versus automatic comparison, evaluation packet links and remaining owner decisions.

## Later live trial

The owner can review the packet while simulated testing proceeds. Before connecting webcam frames to scoring, resolve consent and retention, confirm independent cohorts and eligible references, complete Deaf FSL educator review and review a frozen independent evaluation. Keep real camera recognition, learner corrections and public release separate decisions. Do not send real camera frames to synthetic templates.
