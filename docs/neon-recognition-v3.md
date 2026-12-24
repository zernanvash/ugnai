# Neon assignment | Recognition V3

**Ready for implementation, 22 December 2026.** Improve recognition of Hello, Thanks, One, Two and Three in private offline experiments. The question is whether we can recover missed signs without accepting unrelated movements. Deliver code, regression tests, measured comparisons and a recommendation. A documented hold is an acceptable outcome.

## Reproduce the starting point

Read [AGENTS.md](../AGENTS.md), [knowledge index](README.md), [avatar direction](avatars.md), [governance](governance.md), [attribution](../research/ATTRIBUTION.md), [V2 protocol](neon-recognition-v2.md) and [V2 results](logs/2026-12-22-02-evaluate-multi-reference-recognition.md). Preserve other people's edits. Use Node 24 on Windows. Start at the repository root.

~~~powershell
git status --short
node docs/logs/new.mjs "Evaluate offline recognition V3" --from 2026-12-22-03-assign-offline-recognition-v3-to-neon
Set-Location apps/web
node scripts/benchmark-sign-matching.mjs --multi --thumb --active-hand --two-hand
~~~

Reconcile both V2 experiment 5C arms before changing code. Counts are correct / wrong / abstained. FA means unrelated queries assigned a target label.

| Arm | Transactional targets | FA | FSL-105 targets | FA | Combined targets |
| --- | --- | --- | --- | --- | --- |
| Single | 9 / 4 / 7 | 4 / 84 | 12 / 0 / 2 | 2 / 338 | 21 / 4 / 9 |
| Multi | 12 / 0 / 8 | 3 / 84 | 11 / 0 / 3 | 4 / 338 | 23 / 0 / 11 |

Use multi as the primary comparator. Single recognized more FSL-105 targets and accepted fewer unrelated clips there. Keep both arms. Preserve historical modes and defaults. Add an explicit --v3 comparison mode in [the benchmark](../apps/web/scripts/benchmark-sign-matching.mjs). Reuse [sequence extraction](../apps/web/scripts/sign-sequence.mjs), [matcher](../apps/web/scripts/sign-matcher.mjs) and [tests](../apps/web/tests/sign-matcher.test.mjs). Keep V3 offline and dependency-light.

## Work in measurable steps

1. **Account for all 11 abstentions.** Group them by dataset, expected class, top two predictions and rejection reason. Compare wrist height, track quality, thumb geometry and score margins. Inspect the seven false accepts too. Distinguish tracking failure, unusual primary, plausible variant and matcher failure. Flag uncertain interpretations for a Deaf FSL educator. Keep source files, labels and selections intact.

2. **Test height sensitivity.** All four Transactional One queries exceeded the distance limit. Compare existing shoulder-relative positions with a bounded contribution from absolute height plus wrist trajectory relative to the clip median. Preserve an absolute location signal. Test translated static holds, real vertical motion and location-sensitive Hello and Thanks controls. No per-label offsets or query-label routing.

3. **Test handshape evidence.** All four Transactional Two and both FSL-105 Three queries failed the ratio check. V2 already measures thumb IP bend and reach. Test one additional signal at a time, starting with thumb opposition relative to the palm, then adjacent fingertip separation or finger extension if supported by errors. Normalize by stable palm scale. Reject degenerate geometry. Check mirrored inputs, palm rotation, occlusion and near-contact. Landmark proximity alone cannot establish physical contact.

4. **Test temporal segmentation.** Compare full continuous tracks with conservative trimming of sustained leading and trailing rest. Preserve static holds, repeated movements, brief reversals and intentional pauses. Never bridge gaps or use avatar rest transitions. Fall back to the full valid track when boundaries are uncertain. Test different signing speeds and dropped frames.

5. **Compare reference strategies.** Keep primary-only and two-neighbor mean controls. Try a deterministic selection rule using only eligible reference consistency or observed track quality. Never use the expected label, dataset-specific winners, clip IDs or evaluation outcomes to choose a prediction. Retain rejection for missing classes, ties, invalid tracks and ambiguous scores. Drop extra complexity if a simpler method performs as well.

For each step run an isolated comparison to V2 before combining changes. Record regressions and discarded attempts per AGENTS.md. Keep default distance <= 0.35 and ratio < 0.80 for the fixed comparison. Document scale changes and show matched-recall sweeps separately. Threshold sweeps are descriptive. Never tune on an independent evaluation set.

## Evaluation contract

- Reuse the same 456 alternate queries with 34 targets and 422 controls across both datasets. Keep datasets separate. Exclude query identity, duplicate motion content and known same-signer templates before computing any reference statistics. No official test split. Count insufficient input and unavailable pairs explicitly. Do not silently remove difficult examples.
- Current manifests lack reliable signer identities. Report development results as exploratory. Check whether separately approved, signer-disjoint clips exist. If available, freeze the method first and evaluate once with documented consent and provenance. Otherwise report the block and provide a future evaluation checklist. Do not solicit recordings, collect camera data or infer signer identities.
- Output per-source confusion matrices, reconciled totals, per-class recall, false accepts, abstentions by reason, changes from V2 on the same queries, coverage, extraction time and cached p50/p95 query time on the same machine. Include commands, runtime, archive attribution and limitations. Keep per-clip artifacts private and ignored.
- Proposed stretch goals on the unchanged development set are at least 29/34 correct, zero wrong target labels, at most 8/422 false accepts and p95 <= 50 ms per dataset. For a recommendation to replace V2 offline, also require improved combined recall, no per-dataset recall loss and no increase over 3/84 or 4/338 false accepts. Report each criterion separately. Keep V2 if evidence is mixed. No metric authorizes live use.

## Finish and report

From apps/web run the original 5C command again, then the following checks. Preserve any running dev server with an isolated build if needed.

~~~powershell
node scripts/benchmark-sign-matching.mjs --v3
npm.cmd test
npm.cmd run check
npm.cmd run build
~~~

If private inputs are missing, finish synthetic tests and report unverified measurements explicitly. Update WORKBOARD.md, the linked logs and their index. Return changed paths, reproducible commands, before/after tables, remaining failure cases and a go or hold decision for further offline evaluation.

**Outside this assignment** Leave Habi, learner feedback, Hello camera practice, public routes, Supabase and deployment untouched. No model training, uploads or data exports. Recognition cannot determine signing correctness. Defer /lab/recognition until independent evaluation, permission checks, qualified Deaf FSL review and an explicit follow-up decision.
