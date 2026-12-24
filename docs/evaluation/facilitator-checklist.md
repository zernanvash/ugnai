# Facilitator Checklist (Draft for Owner & Deaf FSL Educator Review)

> **Status: DRAFT — Not for active data collection.** Complete all `[PENDING OWNER DECISION]` items in [Participant instructions](participant-instructions.md) and confirm Deaf FSL educator sign-off before running any session.

[Evaluation protocol](../v3-independent-evaluation.md) · [Participant instructions](participant-instructions.md) · [Trial sheet](trial-sheet.md)

## 1. Pre-session governance & setup
- [ ] Confirm retention period, authorized reviewer list, deletion SLA, and privacy contact are finalized by the project owner.
- [ ] Confirm participant has **not** contributed to any reference-bank or development archive cohort (document cohort separation in the off-repo cohort log; never guess from filenames).
- [ ] Provide [Participant instructions](participant-instructions.md) in the participant's preferred language (English, Filipino, and/or FSL interpretation as needed).
- [ ] Record **separate** Yes/No consent off-repo for: (1) Recording, (2) Storage, (3) Publication (default No), and (4) Offline V3 Evaluation (separate from ML training).
- [ ] Assign an opaque `signerGroupId` (e.g., `eval_cohort_01`) in the off-repo log only. Never write participant names, emails, or faces into JSON clips or manifests.
- [ ] Verify offline/local-only capture device (no cloud sync, no browser uploads, camera framing shows head, both shoulders, and full signing space).

## 2. During the session
- [ ] Remind the participant they can skip any trial, rest, or stop at any time.
- [ ] Administer trials using the [Trial sheet](trial-sheet.md), including all 5 target signs, all 3 required control categories (`static_palm`, `similar_number`, `two_handed`), idle rest periods, and any naturally occurring incomplete tracking.
- [ ] Keep a brief neutral rest pause (~1–2 seconds) between trials so attempt boundaries are unambiguous.
- [ ] Do **not** coach the participant to imitate a synthetic template or force a specific height/thumb variant. Note natural regional or stylistic variations in the trial sheet's separate Variant Review column.
- [ ] If the participant stops early or withdraws mid-session, immediately halt capture, discard in-memory buffers, and delete any unconsented local files.

## 3. Post-session review & manifest hygiene
- [ ] Submit flagged variants (`One`, `Two`, `Three`, `Thanks`, `Hello`) to qualified Deaf FSL educators **before** locking expected labels in the manifest.
- [ ] Verify every retained clip conforms to `pre-ik-normalized-v1` and contains zero raw video frames, face embeddings, or PII fields.
- [ ] Place clips and the private `ugnai-eval-manifest-v1` strictly inside git-ignored private storage (e.g., `research/experiments/holdout/`).
- [ ] Run validation-only first (`node scripts/evaluate-independent.mjs --validate <manifest.json>`) and confirm `VALID` with zero blockers before any single-shot `--evaluate` run.
- [ ] Never tune thresholds, weights, or templates after viewing holdout results.
