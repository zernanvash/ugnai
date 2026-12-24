# Prepare independent evaluation and simulated live recognition

2026-12-23 · [All changes](README.md)

**Prior context** — [2026-12-23-01-hand-off-live-recognition-preparation-to-neon](2026-12-23-01-hand-off-live-recognition-preparation-to-neon.md)

## Goal and changes

Completed both workstreams of the [Neon live recognition preparation handout](../neon-live-recognition.md) while preserving frozen V3 (`apps/web/lib/motion/recognitionV3.mjs`, `ugnai-recognition-v3.0.0`), Habi, existing Hello practice (`PracticeStudio.tsx`), and original datasets. Real webcam recognition remains disabled pending independent validation.

### Workstream A — Independent evaluation packet & runner guards
- Extended [v3-independent-evaluation.md](../v3-independent-evaluation.md) with predeclared eligible reference bank rules, separation evidence requirements, sampling plan, per-sign/per-signer measures, unusable-attempt handling, proposed go/hold criteria for owner & Deaf FSL educator review, and exact validation refusal messages.
- Created reviewable draft packet under `docs/evaluation/`:
  - [participant-instructions.md](../evaluation/participant-instructions.md) — plain English and Filipino (Tagalog) instructions covering voluntary participation, stopping, RAM vs. proposed retention, four separate consent choices, withdrawal/deletion, and visibly marked `[PENDING OWNER DECISION]` fields.
  - [facilitator-checklist.md](../evaluation/facilitator-checklist.md) — pre-session consent, framing, trial pacing, withdrawal, and zero-PII manifest hygiene.
  - [trial-sheet.md](../evaluation/trial-sheet.md) — targets (`Hello`, `Thanks`, `One`, `Two`, `Three`), unrelated controls (`static_palm`, `similar_number`, `two_handed`), idle periods, incomplete tracking, and separate Deaf FSL educator variant review prompts (height, thumb position, handedness, regional differences).
  - [example-fictional-manifest.json](../evaluation/example-fictional-manifest.json) — clearly fictional `ugnai-eval-manifest-v1` schema example.
- Extended `apps/web/scripts/evaluate-independent.mjs` (same `ugnai-eval-manifest-v1` schema) with:
  - `synthetic_as_holdout` blocker refusing synthetic/fictional manifests by default (`--validate` and `--evaluate`), while `--dry-run` exercises internal `allowSynthetic: true` plus all 10 refusal guards (`synthetic_as_holdout`, `missing_consent`, `withdrawn_permission`, `path_escape`, `forbidden_pii`, `missing_control_category`, `unproven_cohort_separation`, `signer_split_overlap`, `duplicate_content_across_split`, `repeat_scoring_guard`).
  - Aggregate `perSignerSummary` (keyed by opaque `signerGroupId`) and `variantReviewBreakdown` / `uncertaintyFlaggedCount` kept strictly separate from matcher inputs.
- Expanded `apps/web/tests/independent-eval.test.mjs` to verify all 10 refusal guards, per-signer summaries, and deterministic refusal of `docs/evaluation/example-fictional-manifest.json`.

### Workstream B — Simulated timed recognition pipeline & Studio integration
- Added `apps/web/lib/motion/liveStreamAdapter.ts`: controllable virtual clock (`ControllableClock`), `FakeMediaTrack` / `FakeMediaStream` / `FakeStreamExtractor` compatible with `CameraSessionController`, strictly causal `SimulatedFrameStreamer`, and 15 synthetic timed scenarios (`hello`, `thanks`, `one`, `two`, `three`, `ctrl_static_palm`, `missing`, `idle_only`, `held_handshape`, `leading_trailing_rest`, `mirrored`, `variable_fps`, `duplicate_timestamps`, `prolonged_gaps`, `two_adjacent_attempts`).
- Added `apps/web/lib/motion/liveRecognitionPipeline.ts`: `FrameIngestionAdapter` (passes pre-IK normalized fixtures through untouched; normalizes raw MediaPipe frames once via `LiveNormalizer`; deduplicates non-increasing timestamps), `assessTrackingQuality` (separate from predicted labels), `BoundedFrameBuffer` (180-frame cap), and strictly causal `CausalAttemptSegmenter` (zero future-frame access, finite 3.5 s timeout, static hold preservation, prolonged-gap splitting, manual fallback).
- Added `apps/web/lib/motion/recognitionWorkerClient.ts`: epoch-guarded wrapper around `recognitionWorker.mjs` measuring worker compute and round-trip latency, discarding stale replies, and terminating cleanly on unmount.
- Updated `apps/web/app/lab/recognition/Studio.tsx` and `studio.module.css` to retain Full-clip mode (including Habi comparison and ranking) while adding a clearly labeled **Simulated stream** mode (`Manual window` default + opt-in `Auto-segment attempts (experimental)`), observable states (`Waiting`, `Capturing`, `Analyzing`, `Result`, `Insufficient tracking`), separate tracking quality panel, collapsed `<details>` diagnostics, and safe cleanup on cancel/retry/mode switch/`visibilitychange`/`pagehide`/unmount.
- Added `apps/web/scripts/benchmark-live-segmentation.mjs`, `apps/web/tests/live-recognition.test.mjs`, and `apps/web/scripts/qa-recognition-studio.mjs`.

## What worked

- **Manual vs. Automatic segmentation experiment (`benchmark-live-segmentation.mjs`):** Across all 15 scripted synthetic scenarios on frozen V3, both manual and causal automatic modes achieved `0` false starts, `0` missed windows, `0` duplicate decisions, and `0.0 ms` max start/end timing error against scripted boundaries. All 5 targets matched, `held_handshape` matched `two`, `leading_trailing_rest` / `mirrored` / `variable_fps` / `duplicate_timestamps` matched `hello`, `two_adjacent_attempts` produced `hello, one`, `ctrl_static_palm` abstained (`max_distance`), `idle_only` produced `(none)`, and `missing` / `prolonged_gaps` reported `insufficient`.
- **Evaluation runner & refusal checks:** `--dry-run` passed all 10 refusal guards; `--validate ../../docs/evaluation/example-fictional-manifest.json` exited `1` with `BLOCKED: synthetic_as_holdout`.
- **V3 freeze & worker parity:** `verify-v3-freeze.mjs` passed with `0/456` replay discrepancies (`15/20, 3/84 FA` Transactional; `14/14, 1/338 FA` FSL-105); `test-browser-worker.mjs` passed `14/14` Chrome parity (`Chrome/159.0.8154.113`, `maxDiff=2.78e-17`, warm worker `p95=1.5 ms`, RTT `p95=3.0 ms`, `0` camera/external requests).
- **Browser QA (`qa-recognition-studio.mjs`):** Passed `13/13` Chrome CDP checks at `1280×800` and `320×700` with `prefers-reduced-motion: reduce`, keyboard-only tab activation, Habi toggle, collapsed diagnostics, manual capture + mid-capture cancel, auto-segment (`two_adjacent_attempts`, `idle_only`, `prolonged_gaps`), `0` overflow, `0` camera calls, `0` external requests, `0` console/page errors, and production HTTP `404` on `/lab/recognition`.

## What failed

1. **Node 24 native TS sibling imports:** Extensionless `./normalize` value import in `liveRecognitionPipeline.ts` threw `ERR_MODULE_NOT_FOUND` under Node 24 native TS execution. Fixed by injecting `RawNormalizerLike` (`LiveNormalizer`) into `FrameIngestionAdapter` and keeping sibling `.ts` imports type-only.
2. **Async microtask timing in `ControllableClock` lifecycle test:** `controller.start()` awaited `async requestStream()` before calling `extractor.init()`, so synchronous `clock.advanceBy(30)` ran before the init timer was scheduled. Fixed by flushing microtasks before advancing the virtual clock.
3. **CDP QA script issues (fixed and re-run):** Initial runs hit a transient Windows `EPERM` removing the headless Chrome temp profile in `finally`, a global `const sel` redeclaration across `Runtime.evaluate` calls, a null `document.body` race during initial navigation, and missing `"char"` event between `rawKeyDown` and `keyUp` for Enter key activation. All four were fixed and the full 13-check suite passed cleanly.

## Verification and next step

From `apps/web`:
- `node scripts/verify-v3-freeze.mjs` — PASS (`0` mismatches across 456 queries)
- `node scripts/evaluate-independent.mjs --dry-run` — PASS (`10/10` refusal guards)
- `node scripts/evaluate-independent.mjs --validate ../../docs/evaluation/example-fictional-manifest.json` — PASS (expected `BLOCKED`, exit `1`)
- `node scripts/test-browser-worker.mjs` — PASS (`14/14` parity, `0` camera/external requests)
- `node scripts/benchmark-live-segmentation.mjs` — PASS (`15/15` scenarios, `0` false starts, `0` missed windows, `0` duplicate decisions)
- `npm.cmd test` — PASS (`95` pass, `0` fail, `1` Postgres skip without `TEST_DATABASE_URL`)
- `npm.cmd run check` — PASS (`tsc --noEmit` exit `0`)
- `npm.cmd run build` — PASS (`next build --webpack` exit `0`)
- `node scripts/qa-recognition-studio.mjs` — PASS (`13/13` Chrome CDP checks + production HTTP `404`)

### Remaining blockers before real webcam recognition
1. Owner decisions on `[PENDING OWNER DECISION]` retention periods, authorized reviewer list, deletion SLA, and privacy contacts in `docs/evaluation/participant-instructions.md`.
2. Consented, independently documented disjoint signer cohorts (existing archives lack reliable signer IDs).
3. Qualified Deaf FSL educator review of `Hello`, `Thanks`, `One`, `Two`, and `Three` variants (height, thumb position, regional differences) before locking holdout labels.
4. Single-shot frozen V3 independent holdout evaluation and owner go/hold sign-off.

## Follow-ups
- Keep real webcam recognition disabled until all four blockers above are resolved.
