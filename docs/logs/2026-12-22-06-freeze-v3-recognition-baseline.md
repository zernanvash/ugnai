# Freeze V3 recognition baseline

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon](2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon.md)

## Goal and changes

Completed all three workstreams in [the V3 readiness handout](../neon-v3-readiness.md): (1) froze Recognition V3 (`ugnai-recognition-v3.0.0`) with a shared versioned config and 456-query replay verification, (2) built the offline independent evaluation CLI with consent, cohort-separation, path-safety, duplicate, and repeat-scoring guards, and (3) extracted pure browser-safe V3 logic into a Module Web Worker and verified Node-vs-Chrome parity and latency without adding any public/learner route. Preserved Habi, existing UI, Hello camera practice, original datasets, and all historical benchmark commands.

### Affected files
- [apps/web/lib/motion/recognitionV3.mjs](../../apps/web/lib/motion/recognitionV3.mjs) — Extracted pure, zero-Node-import V3 core (`RECOGNITION_V3_CONFIG`, `canonicalizeConfig`, `handTrack`, `selectHandTrack`, `trimLeadingTrailingRest`, `computeThumbOpposition`, `sequence`, `extractV3Sequence`, `distance`, `rankConcepts`, `predictFromRanked`, `matchMultiReference`, `buildConfusionMatrix`, `summarizeRecords`, `sweepThresholds`, `percentile`) shared directly by Node and browser Module Web Workers.
- [apps/web/lib/motion/recognitionWorker.mjs](../../apps/web/lib/motion/recognitionWorker.mjs) — Pure Module Web Worker importing `./recognitionV3.mjs` with `init`, `score`, `ping`, bounded pending queue (`maxPending = 1`), stale-epoch dropping, and clean termination.
- [apps/web/scripts/sign-sequence.mjs](../../apps/web/scripts/sign-sequence.mjs) & [apps/web/scripts/sign-matcher.mjs](../../apps/web/scripts/sign-matcher.mjs) — Refactored to re-export from `../lib/motion/recognitionV3.mjs`, isolating Node-only `clipContentHash` and `sha256Hex` (`node:crypto`) in `sign-sequence.mjs`.
- [apps/web/scripts/benchmark-sign-matching.mjs](../../apps/web/scripts/benchmark-sign-matching.mjs) — Wired `--v3` to `RECOGNITION_V3_CONFIG` and logged `configSha256`; preserved summary, `--sequence`, and `--multi`.
- [apps/web/scripts/v3-freeze-expectations.json](../../apps/web/scripts/v3-freeze-expectations.json) & [apps/web/scripts/verify-v3-freeze.mjs](../../apps/web/scripts/verify-v3-freeze.mjs) — Checked-in aggregate expectations only (zero private paths/data) plus freeze verifier checking `configSha256`, per-dataset aggregates, local reference inventory digest, and optional pre-refactor 456-query diff; fails loudly without silent refresh.
- [apps/web/scripts/evaluate-independent.mjs](../../apps/web/scripts/evaluate-independent.mjs) & [docs/v3-independent-evaluation.md](../v3-independent-evaluation.md) — Independent evaluation CLI (`--validate`, `--dry-run`, `--evaluate --confirm-independent-holdout`), private manifest schema, refusal/blocker guards, repeat-scoring ledger guard, and owner pre-evaluation checklist.
- [apps/web/scripts/test-browser-worker.mjs](../../apps/web/scripts/test-browser-worker.mjs) — Local Chrome CDP harness (ephemeral `127.0.0.1` server, zero public routes, zero private references, zero webcam) verifying 14 synthetic parity cases, worker lifecycle, and warm latency.
- [apps/web/tests/v3-freeze.test.mjs](../../apps/web/tests/v3-freeze.test.mjs) & [apps/web/tests/independent-eval.test.mjs](../../apps/web/tests/independent-eval.test.mjs) — Regression tests for config/weight/threshold/inventory drift detection and all evaluation refusal cases.

## What worked

### 1. Workstream 1 — V3 Freeze (READY)
- **Frozen config**: `ugnai-recognition-v3.0.0` | `configSha256 = 2a5081ea3785de50190114a8ebe030fdc3a4cc04dab40d30b3bb9a424597149f`.
- **456-query pre- vs post-refactor replay (`verify-v3-freeze.mjs --compare-snapshot`)**: **`0 / 456` discrepancies** across predictions, outcomes, rejection reasons, and distances (`<= 1e-8`).
  - `transactional-fsl`: `15/20` correct (`0` wrong, `5` abstained), `3/84` FA, `p50 = 6.69 ms`, `p95 = 7.82 ms`, local `inventorySha256 = aed9cfbabcbc069d...`.
  - `fsl-105`: `14/14` correct (`0` wrong, `0` abstained), `1/338` FA, `p50 = 1.13 ms`, `p95 = 1.55 ms`, local `inventorySha256 = 7b90c89ec59545e9...`.
  - Cached extraction: `466` clips in `229.51 ms`.
- Mutating a weight, threshold, feature flag, aggregate count, or reference inventory digest triggers a visible failure (`tests/v3-freeze.test.mjs`).

### 2. Workstream 2 — Independent Evaluation Infrastructure (TOOLING READY / REAL HOLDOUT PENDING)
- `node scripts/evaluate-independent.mjs --dry-run`: `5/5` synthetic targets correct, `0` wrong, `0/3` false accepts, `2` distinct eval signer groups, bound to `configSha256` and `inputDigest`.
- All 7 refusal checks rejected/blocked cleanly: `missing_consent`, `withdrawn_permission`, `path_escape`, `unproven_cohort_separation` (`BLOCKED`), `signer_split_overlap`, `duplicate_content_across_split`, and `repeat_scoring_guard`.

### 3. Workstream 3 — Browser Recognition Readiness (READY FOR OFFLINE/SYNTHETIC BROWSER EXECUTION)
- `node scripts/test-browser-worker.mjs` in actual local **`Chrome/159.0.8154.112`** (`win32 x64 | 4 logical CPUs | Node v24.13.0`):
  - **14/14 parity cases passed** (5 targets, mirrored left-hand `two`, 1.8x slow / 0.6x fast tempo, missing hand, `NaN` frame, unrelated motion, exact tie, `0.349` / `0.351` threshold boundaries): `maxObservedVectorDiff = 2.78e-17`, `maxObservedScoreDiff = 1.11e-16` (`<= 1e-12` tolerance), exact match on candidate order, labels, outcomes, and rejection reasons.
  - **Lifecycle**: cold startup `52.3 ms` (`workerInitMs = 16.9 ms`); burst of 8 epochs dropped `5` stale/superseded jobs and completed epoch 8 cleanly; `worker.terminate()` verified.
  - **Warm latency (`N = 60`)**: worker `p50 = 1.0 ms`, `p95 = 2.1 ms`; main-thread round-trip `p50 = 2.4 ms`, `p95 = 4.5 ms`.
  - **Isolation**: `0` camera requests, `0` external network requests.

## What failed / Remaining blockers

- **Real holdout evaluation remains BLOCKED / PENDING**: Existing local archives (`transactional-fsl` v2 `99be19d3...`, `fsl-105` v2 `85c32f3e...`) lack reliable signer IDs, and no separately consented, signer-disjoint evaluation cohort exists yet.
- No code failures occurred during freeze, dry-run, or Chrome worker parity verification.

## Verification and next step

Commands run from `apps/web`:
- `node scripts/benchmark-sign-matching.mjs`, `--sequence`, `--v3`, and `node scripts/verify-v3-freeze.mjs` — all `exit 0` (`0` mismatches).
- `node scripts/evaluate-independent.mjs --dry-run` — `exit 0`.
- `node scripts/test-browser-worker.mjs` — `exit 0` (`14/14` parity, `0` mismatches).
- `npm.cmd test`, `npm.cmd run check`, `npm.cmd run build` — verified cleanly (PostgreSQL test skipped without `TEST_DATABASE_URL`).

## Follow-ups

- Complete the [owner pre-evaluation checklist](../v3-independent-evaluation.md) (consent scope, retention/withdrawal, documented cohort separation, Deaf FSL educator review of `One`/`Two`/`Three`/`Thanks`) before running `--evaluate --confirm-independent-holdout`.
- Keep `/lab/recognition` and live learner cues deferred until independent signer-disjoint evidence and Deaf FSL review are complete.
- [2026-12-22-07-build-synthetic-recognition-studio · Build synthetic recognition studio](2026-12-22-07-build-synthetic-recognition-studio.md)
