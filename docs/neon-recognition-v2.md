# Neon handout | UGN.AI Recognition V2

**Assignment for Neon, 22 December 2026.** Implement and evaluate a lightweight offline multi-reference matcher for Hello, Thanks, One, Two and Three. Decide whether it improves the existing sequence matcher. A reproducible negative result is a valid outcome. This assignment ends with a technical recommendation.

## Start here

Read [project instructions](../AGENTS.md), [knowledge index](README.md), [avatar direction](avatars.md), [governance](governance.md), [archive attribution](../research/ATTRIBUTION.md), [baseline](logs/2026-12-21-07-benchmark-five-sign-reference-matching-offline.md) and [sequence results](logs/2026-12-21-08-compare-time-aligned-hand-sequences-offline.md). Check git status. Preserve concurrent edits, including untracked files. Use Windows PowerShell and Node 24. No WSL, Blender, hosted database or new service is needed.

From the repository root, create the implementation log using the following command. Follow AGENTS.md for separate experiments and link outcomes in the workboard and log index.

~~~powershell
node docs/logs/new.mjs "Evaluate multi-reference recognition" --from 2026-12-22-01-hand-off-offline-recognition-v2-to-neon
Set-Location apps/web
node scripts/benchmark-sign-matching.mjs
node scripts/benchmark-sign-matching.mjs --sequence
~~~

## 1. Reproduce the comparison

The private working inventory previously contained 131 selected clips and 456 alternates. Only five exact concept mappings per dataset are targets. The others provide possible rejection controls. Do not use all 587 as positive templates.

| Existing mode | Correct / wrong / abstained on 34 targets | Transactional false accepts | FSL-105 false accepts |
| --- | --- | --- | --- |
| Summary | 20 / 7 / 7 | 8 / 84 | 113 / 338 |
| Sequence | 21 / 5 / 8 | 10 / 84 | 16 / 338 |

Reconcile any difference in input counts, mappings, skipped files or metrics before comparing V2. Preserve both commands and their behavior. If the local library is missing, complete synthetic tests and report the data blocker. Never substitute fabricated results.

## 2. Diagnose before changing distances

- Inspect [clip access](../apps/web/lib/signLibrary.ts), [track selection](../apps/web/lib/motion/measureHand.ts), [sequence features](../apps/web/scripts/sign-sequence.mjs) and [evaluation](../apps/web/scripts/benchmark-sign-matching.mjs).
- All four Transactional Two alternatives predicted Three. All four One alternatives abstained. Six unrelated Transactional clips predicted Hello. Check the primary and alternatives in the private /lab/sign-library gallery where available. Compare both hands, usable segment duration, palm direction, finger extension, thumb position and rest frames. The longest visible track may be the inactive hand.
- Record observations separately from hypotheses. Flag uncertain mappings and regional variants for Deaf FSL review. Do not relabel signs, change primary selections or modify Habi to improve scores.

## 3. Make the comparison fair

1. Keep the datasets separate. Use only eligible private development conversions, pre-IK landmarks and existing safe readers. Preserve original media, manifests, motion files and test splits. Record archive versions, checksums, transformations and exclusions. Check for synonyms before treating an unmapped entry as a negative.
2. Score each eligible alternate once. For each target query, exclude the query and all duplicates from every template pool by source identity and motion content. Exclude the same signer where reliable identifiers permit. If identity is unavailable, label results clip-level exploratory. Never infer identity from faces.
3. Compare a single primary with the primary plus eligible alternates under the same exclusions. Use identical queries for both arms. If a primary is excluded, record that pair as unavailable and report coverage. Keep the historical reproduction separate. Keep controls out of template pools.
4. Add a --multi mode. Start with existing bounded DTW and a mean of the two nearest eligible distances per concept. Use one when only one exists and count fallbacks. Compare the best and runner-up **distinct concepts**. Reject ties, ambiguous matches, excessive distance, missing competing classes and invalid input. Preserve the existing 0.35 distance and 0.8 ratio limits for the first comparison.
5. Cache extracted features once per clip in memory. Keep the implementation offline and dependency-light. Measure extraction time separately from query latency. Change one factor per experiment. Only test hand selection or extra finger features if the diagnostics justify it. Report the effect separately.

## 4. Verify and decide

- Add synthetic regression tests for duplicate exclusion, group separation, deterministic ranking, ties, missing evidence, low confidence, gaps, mirrored hands, tempo changes and distinct finger patterns. Include a failure case where two neighbors share a label and an unrelated motion must be rejected.
- Report counts by dataset and concept. Include a confusion matrix with other as an input row and abstained and insufficient as distinct output columns. Reconcile row totals. Report correct targets / all targets, false accepts / all controls, wrong target predictions, coverage and p50/p95 query time. Include exact commands and machine context.
- Compare false accepts at matched target recall using a descriptive threshold sweep. Keep fixed-limit results visible. If exact recall is unreachable, give neighboring points. Do not pick deployment thresholds from these examples.
- Recommend further private evaluation only if paired target recall is maintained or improved, false accepts do not increase in either dataset and at least one metric improves. Report any per-sign regressions, particularly Two versus Three. Otherwise retain the current baseline and explain the next experiment. The small development sample cannot demonstrate generalization.

Run from apps/web after implementation.

~~~powershell
node scripts/benchmark-sign-matching.mjs --multi
npm.cmd test
npm.cmd run check
npm.cmd run build
~~~

Avoid interfering with a running dev server. Use an isolated build if necessary. Report failures and skips honestly. Update the implementation log, docs/logs/README.md and WORKBOARD.md. Return changed paths, before/after tables, error analysis, limitations and a go or hold recommendation.

## Boundaries

Keep Hello as the sole experimental camera exercise. Leave the UI, camera pipeline, avatar, existing coaching and public routes unchanged. A likely sign label cannot justify a corrective cue. Camera expansion requires a separate decision, consented independent signer testing, permission checks and Deaf FSL educator review. No training, external uploads, deployment, private data in logs, or changes to secrets. Keep derived per-clip artifacts in ignored private storage.
