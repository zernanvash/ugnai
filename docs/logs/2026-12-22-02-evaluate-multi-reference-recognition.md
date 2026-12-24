# Evaluate multi-reference recognition

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-22-01-hand-off-offline-recognition-v2-to-neon](2026-12-22-01-hand-off-offline-recognition-v2-to-neon.md)

## Goal and changes

Implemented and evaluated UGN.AI Recognition Engine V2 offline against the private development library (`131` primaries + `456` alternates = `587` clips across Transactional FSL v2 `99be19d3...` and FSL-105 v2 `85c32f3e...`; see [archive attribution](../../research/ATTRIBUTION.md) and [Neon V2 handout](../neon-recognition-v2.md)). Neither manifest contains reliable signer IDs, so all benchmark numbers are **clip-level exploratory**. No original motion files, manifests, Habi assets, UI routes, or Hello practice behavior were changed.

### Affected files
- [apps/web/scripts/sign-sequence.mjs](../../apps/web/scripts/sign-sequence.mjs) — Preserved default `sequence(frames)` and `distance(a, b)` unchanged; added optional `selectHandTrack(frames, "active")`, `thumbFeature` (thumb IP bend + normalized thumb reach), `twoHandFlag` (both-hands-tracked indicator), and deterministic `clipContentHash(clip)`.
- [apps/web/scripts/sign-matcher.mjs](../../apps/web/scripts/sign-matcher.mjs) — Added pure offline multi-reference matcher (`isExcludedTemplate`, `rankConcepts`, `predictFromRanked`, `matchMultiReference`, `buildConfusionMatrix`, `summarizeRecords`, `sweepThresholds`, `percentile`) with duplicate exclusion by source identity, path, motion content hash, and signer ID; deterministic ranking; `k=2` mean with `k<2` fallback counting; tie/ratio/distance/missing-class rejection.
- [apps/web/scripts/benchmark-sign-matching.mjs](../../apps/web/scripts/benchmark-sign-matching.mjs) — Preserved historical summary and `--sequence` modes unchanged; added `--multi` paired single-vs-multi evaluation with in-memory feature caching, separate extraction vs. p50/p95 query latency, confusion matrices (`other` row, `abstained` and `insufficient` columns, reconciled row totals), threshold sweeps at matched target recall, and controlled experiment flags (`--thumb`, `--active-hand`, `--two-hand`).
- [apps/web/tests/sign-matcher.test.mjs](../../apps/web/tests/sign-matcher.test.mjs) — Added 8 synthetic regression tests covering duplicate/content-hash/signer exclusion, deterministic ranking, `k=2 -> k=1` fallbacks, ties, missing competing classes, unrelated-motion rejection when two neighbors share a label, low-confidence/gap/invalid-input handling, mirrored hands, tempo changes, thumb discrimination, active-hand selection, and confusion matrix reconciliation.

## Diagnostic observations (separate from hypotheses)

1. **Inventory & controls**: `transactional-fsl` (`26` entries, `104` alternates: `20` target, `84` control); `fsl-105` (`105` entries, `352` alternates: `14` target, `338` control). Zero duplicate SHA-256 content hashes across all 587 clips. Non-target entries contain `GOOD MORNING`, `GOOD AFTERNOON`, and `GOOD EVENING`, with no unmapped synonyms for `hello`, `thanks`, `one`, `two`, or `three`.
2. **Transactional `TWO` vs `THREE` (4/4 `two -> three`, 1/4 `three -> two` in baseline)**:
   - *Height mismatch*: Primary `TWO_11` has median wrist `height = +0.50`, whereas all 4 `TWO` alternates sit at `-0.33 .. +0.07`. Primary `THREE_17` sits at `-0.08` (matching `TWO` alternates), while alternate `THREE_21` sits at `+0.41` (matching `TWO_11`).
   - *Missing thumb signal*: Index/middle/ring/pinky bends are identical between `TWO` and `THREE` in both datasets. Thumb tip-to-wrist / palm-length ratio has zero overlap in Transactional FSL (`TWO`: `0.84–0.98`; `THREE`: `1.18–1.28`), and thumb IP bend has zero overlap in FSL-105 (`TWO`: `31°–44°`; `THREE`: `12°–16°`).
3. **Transactional `ONE` (4/4 abstained)**: Primary `ONE_11` sits at `height = +0.73`, while all 4 `ONE` alternates sit at `-0.34 .. +0.01`, adding `~0.45–0.68` per-frame distance (total `0.608–0.826 > 0.35`).
4. **Transactional `HELLO` false accepts (`6/84`)**: `FOUR_11` and `WAIT_15/17/19` share an open palm (`bends` `<15°`) while mostly static; `PROBLEM_9/32` are two-handed (`L` and `R` both active) whereas `HELLO` is one-handed.
5. **FSL-105 `ONE` false accepts (`10/16` from Months)**: `JANUARY`, `MARCH`, `APRIL`, `MAY`, `SEPTEMBER` (x4), `OCTOBER`, and `DECEMBER` are two-handed signs where the longer `L` track is a low, static index-extended base hand (`height -0.65..-0.28`, `pathLen 0.29..0.78`) while the shorter `R` track is raised and actively signing (`pathLen` up to `1.79`).

## What worked

### 1. Exact baseline reproduction
- `node scripts/benchmark-sign-matching.mjs`: `20 / 7 / 7` on 34 targets; `8/84` Transactional FA, `113/338` FSL-105 FA.
- `node scripts/benchmark-sign-matching.mjs --sequence`: `21 / 5 / 8` on 34 targets; `10/84` Transactional FA, `16/338` FSL-105 FA.

### 2. Controlled experiments (Node v24.13.0, win32 x64, 4 logical CPUs; fixed limits `d <= 0.35`, `ratio < 0.80`; 100% pair coverage `104/104` and `352/352`, `0` `k<2` fallbacks)

| Experiment | Arm | Transactional targets (C/W/A) | Transactional FA | FSL-105 targets (C/W/A) | FSL-105 FA | Combined targets (C/W/A) | Combined FA |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline / Exp 1 | `single` | `11 / 5 / 4` | `10 / 84` | `10 / 0 / 4` | `16 / 338` | `21 / 5 / 8` | `26 / 422` |
| Exp 1 (`--multi` only) | `multi (k=2)` | `9 / 2 / 9` | `9 / 84` | `10 / 0 / 4` | `22 / 338` | `19 / 2 / 13` | `31 / 422` |
| Exp 2 (`--thumb`) | `single` | `9 / 4 / 7` | `5 / 84` | `12 / 0 / 2` | `11 / 338` | `21 / 4 / 9` | `16 / 422` |
| Exp 2 (`--thumb`) | `multi (k=2)` | `12 / 0 / 8` | `4 / 84` | `11 / 0 / 3` | `14 / 338` | `23 / 0 / 11` | `18 / 422` |
| Exp 3 (`--active-hand`) | `single` | `11 / 5 / 4` | `10 / 84` | `10 / 0 / 4` | `10 / 338` | `21 / 5 / 8` | `20 / 422` |
| Exp 3 (`--active-hand`) | `multi (k=2)` | `9 / 2 / 9` | `9 / 84` | `10 / 0 / 4` | `17 / 338` | `19 / 2 / 13` | `26 / 422` |
| Exp 4 (`--two-hand`) | `single` | `11 / 5 / 4` | `7 / 84` | `10 / 0 / 4` | `5 / 338` | `21 / 5 / 8` | `12 / 422` |
| Exp 4 (`--two-hand`) | `multi (k=2)` | `9 / 2 / 9` | `6 / 84` | `10 / 0 / 4` | `10 / 338` | `19 / 2 / 13` | `16 / 422` |
| Exp 5A (`--thumb --active-hand`) | `multi (k=2)` | `12 / 0 / 8` | `3 / 84` | `11 / 0 / 3` | `9 / 338` | `23 / 0 / 11` | `12 / 422` |
| Exp 5B (`--thumb --two-hand`) | `multi (k=2)` | `12 / 0 / 8` | `3 / 84` | `11 / 0 / 3` | `4 / 338` | `23 / 0 / 11` | `7 / 422` |
| Exp 5C (`--thumb --active-hand --two-hand`) | `single` | `9 / 4 / 7` | `4 / 84` | `12 / 0 / 2` | `2 / 338` | `21 / 4 / 9` | `6 / 422` |
| Exp 5C (`--thumb --active-hand --two-hand`) | `multi (k=2)` | `12 / 0 / 8` | `3 / 84` | `11 / 0 / 3` | `4 / 338` | `23 / 0 / 11` | `7 / 422` |

- **Matched-recall threshold sweeps (Exp 5C, `ratioLimit=0.80`)**:
  - Transactional FSL at Recall `12/20`: `single` required `d <= 0.6264` (`4` wrong, `24/84` FA); `multi` achieved `d <= 0.2754` (`0` wrong, `1/84` FA).
  - FSL-105 at Recall `11/14`: both `single` (`d <= 0.3098`) and `multi` (`d <= 0.3157`) achieved `0` wrong and `0/338` FA. At Recall `12/14`, `single` achieved `0/338` FA (`d <= 0.3216`), while `multi` could not reach `12/14` due to one `two` alternate failing the `0.80` ratio limit (`ratio = 0.881`).
- **Latency (Exp 5C)**: Feature extraction cached once per clip: `466` clips in `5.17 s` (`11.1 ms/clip`). Query latency (DTW only): Transactional `p50 = 19.77 ms` (`p95 = 31.42 ms`) for `multi` vs `3.73 ms` (`p95 = 8.80 ms`) for `single`; FSL-105 `p50 = 2.27 ms` (`p95 = 3.95 ms`) for `multi` vs `0.54 ms` (`p95 = 1.41 ms`) for `single`.

## What failed

1. **Pure `--multi` alone (Exp 1) — reproducible negative result**: Without feature improvements, adding alternate references reduced Transactional target recall (`11/20 -> 9/20`, losing 2 `three` matches to `two`/`three` ratio ambiguity) and increased FSL-105 false accepts (`16/338 -> 22/338`, especially `other -> hello` `2 -> 7` and `other -> thanks` `2 -> 4`).
2. **Remaining abstentions in Exp 5B/5C**:
   - Transactional `ONE` (`4/4` abstained): multi-reference ranked `one` #1 for all 4 alternates (`ratio 0.58–0.77`), but vertical wrist height spread (`-0.34 .. +0.73`) kept `d = 0.484–0.610 > 0.35`.
   - Transactional `TWO` (`4/4` abstained) and FSL-105 `THREE` (`2/2` abstained): adding `--thumb` eliminated all 5 wrong `two <-> three` predictions (`5 -> 0`), converting them to safe `abstained` (`ambiguous_ratio` `0.859–0.995`), because `two` and `three` share 27 of 29 dimensions.
3. **Paired `multi` vs `single` on FSL-105**: Under the same Exp 5B/5C features, `single` slightly outperformed `multi` on FSL-105 (`12/14` vs `11/14`, `2/338` vs `4/338` FA), whereas `multi` strongly outperformed `single` on Transactional FSL (`12/20` vs `9/20`, `0` vs `4` wrong, `3/84` vs `4/84` FA).
4. **Initial test catch**: `matchMultiReference` initially spread `...rankedResult` after `...decision`, overwriting `decision.reason` (`"tie"`, `"max_distance"`) with `null`; caught by `tests/sign-matcher.test.mjs` and fixed immediately.

## Verification and next step

Commands run from `apps/web`:
- `node scripts/benchmark-sign-matching.mjs` — exact baseline reproduction (`exit 0`).
- `node scripts/benchmark-sign-matching.mjs --sequence` — exact sequence reproduction (`exit 0`).
- `node scripts/benchmark-sign-matching.mjs --multi` (+ `--thumb`, `--active-hand`, `--two-hand`, and combinations) — all `exit 0`.
- `npm.cmd test` — `82` passed, `0` failed, `1` skipped (PostgreSQL test skipped without `TEST_DATABASE_URL`).
- `npm.cmd run check` — `tsc --noEmit` `exit 0`.
- `npm.cmd run build` — `next build --webpack` `exit 0`.

### Decision
- **Hold on pure `--multi` alone** (fails the decision rule on both datasets).
- **Proceed with further private offline evaluation** of the **V2 feature upgrades (`--thumb`, `--two-hand`, `--active-hand`)** comparing `single` vs `multi` on **consented, signer-independent held-out clips** before any live learner integration. Keep recognition offline and Hello practice unchanged.

## Follow-ups

- Collect signer-disjoint evaluation clips and Deaf FSL educator review of `TWO` / `THREE` / `ONE` regional variants and primary clip height outliers (`ONE_11`, `TWO_11`).
- Evaluate height-relative or trajectory-delta normalization for static number signs (`ONE`, `TWO`, `THREE`) without breaking height-sensitive signs (`HELLO`, `THANK_YOU`).
- [2026-12-22-03-assign-offline-recognition-v3-to-neon · Assign offline recognition V3 to Neon](2026-12-22-03-assign-offline-recognition-v3-to-neon.md)
