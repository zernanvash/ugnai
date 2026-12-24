# Neon assignment | Freeze V3 and verify browser readiness

**22 December 2026.** Implement a reproducible offline baseline, an independent evaluation runner and a browser worker parity test. Keep the three outcomes separate. A passing browser test cannot establish recognition quality on unfamiliar signers.

Read [AGENTS.md](../AGENTS.md), [knowledge index](README.md), [avatar direction](avatars.md), [governance](governance.md), [source attribution](../research/ATTRIBUTION.md), [V3 assignment](neon-recognition-v3.md) and [V3 results](logs/2026-12-22-04-evaluate-offline-recognition-v3.md). Preserve other contributors' edits. Use Windows and Node 24.

## 1. Freeze the reported implementation

~~~powershell
git status --short
node docs/logs/new.mjs "Freeze V3 recognition baseline" --from 2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon
Set-Location apps/web
node scripts/benchmark-sign-matching.mjs --v3
~~~

Reproduce the results before refactoring. Compare the same queries before and after. Retain the summary, sequence, V2 and V3 commands.

| V3 multi | Correct | Wrong | Abstained | False accepts |
| --- | ---: | ---: | ---: | ---: |
| Transactional | 15 | 0 | 5 | 3/84 |
| FSL-105 | 14 | 0 | 0 | 1/338 |

- Capture a versioned configuration shared by [the benchmark](../apps/web/scripts/benchmark-sign-matching.mjs) and the evaluation runner. Preserve active hand selection, thumb features, two-hand flag, body normalization, thumb opposition, two-neighbor mean, distance <= 0.35 and ratio < 0.80. Leave temporal trimming and consistent-peer filtering off. Include feature weights, preprocessing, reference selection and exclusion rules in the reproducibility record.
- Record source and configuration fingerprints, reference inventory digest and runtime locally. Check in aggregate expectations and deterministic synthetic fixtures only. Test that a changed feature, threshold or reference inventory triggers a visible mismatch. Never silently refresh expected results.
- Verify all 456 query outcomes including rejection reasons against the pre-refactor capture. Investigate differences before accepting the freeze. Report cached timing separately. Do not tune against the remaining One, Thanks or false-positive examples.

## 2. Build an independent evaluation runner

Implement a local CLI with a validation-only mode, synthetic dry run and explicitly separate evaluated run. Document exact commands, input schema, consent requirements and failure messages. Use pre-IK normalized landmarks compatible with [hand measurement](../apps/web/lib/motion/measureHand.ts). No new recordings in this assignment.

1. Require a private, ignored manifest with opaque sample and signer-group IDs, source provenance, usage authorization for evaluation, reviewed concept or unrelated control, variant review status and compatible input metadata. Keep actual consent documents and identities outside this repository. Validate before inference. Reject missing evidence, withdrawn permission, path escapes, invalid data, duplicate content and split overlap.
2. **Existing archives lack reliable signer IDs.** New IDs alone cannot prove separation. Require independently documented disjoint cohorts or verifiable group identities across reference, development and evaluation sets. If evidence is absent, report blocked. Never use filenames or biometric matching to infer identity. Never relabel development samples as independent.
3. Predeclare the reference bank, expected sign coverage, unrelated controls, metrics and evaluation protocol before scoring. Select the bank independently of query labels. Include static palms, similar numbers and two-handed controls. Separate expected labels from matcher inputs. Capture rejection and tracking failures in totals.
4. Run synthetic fixtures through the whole pipeline, including refusal cases. Emit aggregate confusion matrices, per-sign recall, false acceptance, wrong labels, abstentions, insufficient input and signer counts. Avoid identifiable breakdowns. Bind results to the frozen version and input digest. Guard against accidental repeated scoring. Do not run the real holdout in this assignment.
5. Provide an owner checklist for consent scope, retention, withdrawal, group separation and Deaf FSL educator review of One, Two, Three and Thanks. Mark real evaluation pending when prerequisites are missing. Continue all independent work.

## 3. Test browser execution without a learner route

- [sign-sequence.mjs](../apps/web/scripts/sign-sequence.mjs) imports node:crypto and [sign-matcher.mjs](../apps/web/scripts/sign-matcher.mjs) imports that module. Isolate Node-only hashing, filesystem and benchmark code. Share pure feature and scoring logic between Node and a module Web Worker. Preserve content exclusion in the offline runner. Avoid duplicate implementations and Node polyfills.
- Build a local test harness outside public routes. Use deterministic synthetic landmark sequences and synthetic templates only. Do not bundle private references or load a webcam. Run in an actual browser. Compare extracted features, candidate ordering, predicted labels and rejection reasons against Node, with documented floating-point tolerance. Include mirrors, varied tempo, missing hands, ties, invalid frames, unrelated movements and threshold boundaries.
- Verify initialization, bounded pending work, stale-result rejection and worker termination. Report cold startup, warm p50/p95 scoring and round-trip time separately with device, browser and sample count. Verify zero camera requests and no external transfers. A simulated worker is insufficient for browser sign-off.

## Finish

Run the historical benchmark checks, frozen replay, synthetic evaluation, browser parity test, npm.cmd test, npm.cmd run check and npm.cmd run build. Preserve any running development server. Record blocked checks accurately. Follow AGENTS.md for linked logs per distinct experiment. Update WORKBOARD.md and the knowledge index.

Return changed paths, commands, replay discrepancies, browser parity and timings, eligibility blockers and three individual decisions for freeze, independent evaluation and browser readiness. Keep Habi, Hello practice, UI, Supabase and deployment unchanged. No training, external uploads, learner feedback or /lab/recognition route. A later live trial requires separate authorization, independent evidence and Deaf FSL review.
