# UGN.AI Recognition V3 — Independent Evaluation Protocol & Owner Checklist

**Status: Real holdout evaluation PENDING.** Existing local archives (`transactional-fsl` v2 and `fsl-105` v2) lack reliable signer IDs, so no independent holdout has been scored yet. Do not relabel development clips as independent.

## Evaluation Packet (Draft for Owner & Deaf FSL Educator Review)

- [Participant instructions (English & Filipino)](evaluation/participant-instructions.md) — voluntary participation, stopping, memory vs. proposed retention, access, withdrawal, and four separate consent choices (`[PENDING OWNER DECISION]` items visibly marked).
- [Facilitator checklist](evaluation/facilitator-checklist.md) — pre-session consent verification, trial administration, stopping/withdrawal, and zero-PII manifest hygiene.
- [Trial sheet](evaluation/trial-sheet.md) — targets (`Hello`, `Thanks`, `One`, `Two`, `Three`), unrelated controls (`static_palm`, `similar_number`, `two_handed`), idle periods, incomplete tracking, and separate Deaf FSL educator variant review.
- [Fictional example manifest (`ugnai-eval-manifest-v1`)](evaluation/example-fictional-manifest.json) — clearly fictional schema example that is deterministically **refused** by `--validate` and `--evaluate` so synthetic examples can never be mistaken for approved holdout data.

## CLI Commands (from `apps/web`)

```powershell
# 1. Synthetic dry run (exercises full pipeline + all 10 refusal checks; zero private data)
node scripts/evaluate-independent.mjs --dry-run

# 2. Verify fictional example manifest is refused (expected: BLOCKED / exit 1)
node scripts/evaluate-independent.mjs --validate ../../docs/evaluation/example-fictional-manifest.json

# 3. Validation-only check on a private ignored manifest (no inference)
node scripts/evaluate-independent.mjs --validate ../../research/experiments/holdout/manifest.json

# 4. Guarded single-shot evaluation (refuses if invalid, blocked, synthetic, or already scored in ledger)
node scripts/evaluate-independent.mjs --evaluate ../../research/experiments/holdout/manifest.json --confirm-independent-holdout --ledger ../../research/experiments/holdout/eval-ledger.json
```

## Predeclared Eligible Reference Bank & Separation Evidence

- **Eligible reference bank:** Must be predeclared in `referenceBank` prior to scoring, using only clips with `evaluationAuthorized: true`, `permissionStatus: "active"`, `landmarkContract: "pre-ik-normalized-v1"`, and Deaf FSL educator variant review (`expert_reviewed` or explicitly documented `variant_flagged_for_review`).
- **Existing archives limitation:** Local `transactional-fsl` v2 and `fsl-105` v2 archives lack verifiable signer IDs and were used during V1–V3 development; they **cannot** serve as independent evaluation cohorts.
- **Separation evidence:** `cohortSeparation.method` must be `"documented_disjoint_cohorts"` or `"verifiable_signer_ids"` backed by an off-repo `evidenceRef`. Never infer signer separation from filenames, folder structure, newly assigned IDs, or face/body biometrics.

## Sampling Plan, Measures & Unusable Attempts

- **Minimum per-session sampling:** At least 2 attempts per target concept (`hello`, `thanks`, `one`, `two`, `three`), plus all 3 required control categories (`static_palm`, `similar_number`, `two_handed`), idle rest periods, and logged incomplete-tracking trials across **at least 2 distinct evaluation signer groups** (recommended target for pilot sign-off: `[PENDING OWNER & EDUCATOR REVIEW: >= 5 disjoint evaluation signers]`).
- **Reported measures (aggregate only, zero PII):**
  - Per-sign target recall, wrong-class rate, abstention rate, and insufficient-tracking rate (`perSignRecall`).
  - Per-signer-group summary (`perSignerSummary`, keyed by opaque `signerGroupId`) to detect signer-dependent collapse.
  - Control false-accept rate broken down by control category (`static_palm`, `similar_number`, `two_handed`).
  - Abstentions by reason (`invalid_query`, `max_distance`, `tie`, `ambiguous_ratio`).
  - Variant review breakdown (`variantReviewBreakdown`, `uncertaintyFlaggedCount`) kept strictly separate from matcher inputs.
- **Unusable attempts:** Log all `incomplete_tracking` and `aborted` attempts on the [Trial sheet](evaluation/trial-sheet.md) and report the unusable-attempt rate alongside accuracy; never silently drop failing captures to inflate recall.

## Proposed Go / Hold Criteria (For Owner & Deaf FSL Educator Review)

> All thresholds below are **proposals for owner and Deaf FSL educator sign-off**, not settled decisions.

- **GO for controlled internal webcam pilot (all required):**
  1. Valid `ugnai-eval-manifest-v1` with zero blockers, verified consent, and documented disjoint cohorts.
  2. Deaf FSL educator review completed for `One`, `Two`, `Three`, `Thanks`, and `Hello` variants before labels are locked.
  3. Zero wrong-class predictions or `< 2%` wrong-class rate on targets, control false-accept rate `<= 2%` across all three control categories, and no target sign collapsing below `[PENDING REVIEW: 70%]` recall across evaluation signer groups.
  4. Abstentions behave honestly (unclear/incomplete tracking abstains rather than guessing).
- **HOLD (keep webcam recognition disabled):** Any unproven cohort separation, unresolved consent/retention terms, unreviewed variant disagreements, control false-accept spikes, or single-signer collapse.

## Private Manifest Schema (`ugnai-eval-manifest-v1`)

Store the manifest and pre-IK landmark JSON clips strictly in ignored private storage (never commit consent records, signer names, emails, raw video, or face data).

- `schemaVersion`: `"ugnai-eval-manifest-v1"`
- `protocol`: `{ frozenConfigVersion: "ugnai-recognition-v3.0.0", referenceBankId, concepts: ["hello","thanks","one","two","three"], requiredControls: ["static_palm","similar_number","two_handed"] }`
- `cohortSeparation`:
  - `method`: `"documented_disjoint_cohorts"` or `"verifiable_signer_ids"` (any other value returns `BLOCKED`)
  - `evidenceRef`: opaque reference to off-repo cohort/consent records
  - `referenceSignerGroups`, `developmentSignerGroups`, `evaluationSignerGroups`: disjoint opaque group IDs
- `referenceBank`: predeclared templates (`sampleId`, `signerGroupId`, `conceptId`, `relPath`, `sourceProvenance`, `evaluationAuthorized: true`, `permissionStatus: "active"`, `variantReviewStatus`, `landmarkContract: "pre-ik-normalized-v1"`).
- `evaluationSamples`: holdout queries (`sampleId`, `signerGroupId`, `expectedConcept` or `null`, `controlCategory` when control, `relPath`, `sourceProvenance`, `evaluationAuthorized`, `permissionStatus`, `variantReviewStatus`, optional `uncertaintyFlag`, `landmarkContract`).

## Validation Refusal & Expected Messages

| Check | Trigger | Expected Result |
| --- | --- | --- |
| `synthetic_as_holdout` | `syntheticExample: true` or `synthetic`/`fictional`/`example` provenance or ref | `BLOCKED: synthetic_as_holdout ... cannot be used as approved holdout data` |
| `missing_consent` | `evaluationAuthorized !== true` | `INVALID: ... missing evaluationAuthorized=true` |
| `withdrawn_permission` | `permissionStatus !== "active"` | `INVALID: ... permissionStatus="withdrawn" (withdrawn/revoked/inactive samples are forbidden)` |
| `path_escape` | `..`, absolute path, or non-`.json` in `relPath` | `INVALID: ... path_escape or invalid relPath` |
| `forbidden_pii` | `name`, `email`, `phone`, `signerName`, `faceEmbedding`, etc. | `INVALID: ... forbidden identifying field` |
| `missing_control_category` | Any of `static_palm`, `similar_number`, `two_handed` omitted | `INVALID: evaluationSamples missing required control category` |
| `unproven_cohort_separation` | `cohortSeparation.method` not in allowlist | `BLOCKED: cohortSeparation.method=... does not establish independent signer separation` |
| `signer_split_overlap` | Eval `signerGroupId` overlaps ref/dev cohort | `INVALID: ... split_overlap signerGroupId ... belongs to reference/development cohort` |
| `duplicate_content_across_split` | Identical motion content hash across splits | `INVALID: ... split_overlap duplicate_content matches referenceBank` |
| `repeat_scoring_guard` | Same `(configSha256, inputDigest)` already in ledger | `Refusing repeated scoring: runKey ... was already scored` |

## Owner Pre-Evaluation Checklist

- [ ] **Consent scope**: Separate informed permission recorded off-repo for recording, storage, publication, and offline recognition evaluation (public visibility alone is insufficient).
- [ ] **Retention, contacts & withdrawal**: Fill all `[PENDING OWNER DECISION]` fields in [Participant instructions](evaluation/participant-instructions.md); exclude withdrawn samples prior to manifest generation.
- [ ] **Group separation proof**: Independently documented disjoint signer cohorts across reference, development, and evaluation sets (never inferred from filenames or biometrics).
- [ ] **Deaf FSL educator review**: Qualified Deaf FSL educators have reviewed `One`, `Two`, `Three`, `Thanks`, and `Hello` variants (including height, thumb position, and regional differences) before locking holdout labels.
- [ ] **Single-shot discipline**: Freeze V3 (`ugnai-recognition-v3.0.0`) before scoring; never tune thresholds or weights on the independent holdout.
