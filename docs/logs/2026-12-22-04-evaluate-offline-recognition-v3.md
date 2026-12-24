# Evaluate offline recognition V3

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-22-03-assign-offline-recognition-v3-to-neon](2026-12-22-03-assign-offline-recognition-v3-to-neon.md)

## Goal and changes

Implemented and evaluated UGN.AI Recognition Engine V3 offline against the private development library (`131` primaries + `456` alternates = `587` clips across Transactional FSL v2 `99be19d3...` and FSL-105 v2 `85c32f3e...`; see [archive attribution](../../research/ATTRIBUTION.md) and [V3 handout](../neon-recognition-v3.md)). No separately approved, signer-disjoint clips exist under `research/datasets` (`fsl-105` and `transactional-fsl` only), and manifests lack reliable signer IDs, so all benchmark numbers are **clip-level exploratory**. Preserved V2, historical baseline/sequence modes, Habi, UI routes, camera pipeline, original datasets, and Hello practice untouched.

### Affected files
- [apps/web/scripts/sign-sequence.mjs](../../apps/web/scripts/sign-sequence.mjs) — Added `bodyNorm` (bounded absolute location `Math.tanh(cx)*0.45, Math.tanh(z)*0.45` + clip-median-relative trajectory `(cx-medX)*0.65, (z-medZ)*0.65`), `computeThumbOpposition` / `thumbOpposition` (canonical palm-frame thumb opposition `oppW`, `oppN`, and thumb MCP bend `1-2-3`, rejecting degenerate palm geometry), and `trimLeadingTrailingRest` / `temporalTrim` (conservative leading/trailing rest trimming). Default `sequence(frames)` and V2 flags remain unchanged.
- [apps/web/scripts/sign-matcher.mjs](../../apps/web/scripts/sign-matcher.mjs) — Added label-blind `filterConsistentPeers` (`selectionMode: "consistent"`) for intra-class outlier filtering using only eligible same-concept peers. Default `selectionMode: "nearest"` remains unchanged.
- [apps/web/scripts/benchmark-sign-matching.mjs](../../apps/web/scripts/benchmark-sign-matching.mjs) — Added explicit `--v3` paired comparison mode (V2-5C `single` & `multi` vs V3 `single` & `multi`) reporting per-source confusion matrices, reconciled totals, per-class recall, abstentions by reason, query-level diff from V2-5C, matched-recall sweeps, cached extraction time, p50/p95 query latency, and stretch-target checks. Preserved `--multi`, `--sequence`, and summary modes.
- [apps/web/tests/sign-matcher.test.mjs](../../apps/web/tests/sign-matcher.test.mjs) — Added 4 V3 regression tests (`12` tests total in file) covering `bodyNorm` (translated holds, location separation, vertical sweeps), `thumbOpposition` (Two vs Three separation, mirror symmetry, degenerate palm rejection), `trimLeadingTrailingRest` (dynamic trimming vs static hold preservation), and `filterConsistentPeers` (outlier exclusion).

## Diagnostic accounting of all 11 V2-5C abstentions and 7 false accepts

- **11 V2-5C abstentions (multi)**:
  - `4` Transactional `ONE` (`ONE_13/15/17/19`): all ranked `one` #1 (`ratio 0.580–0.765`), rejected on `max_distance` (`0.484–0.610`) due to vertical height spread (`-0.34..+0.01`, primary `+0.73`).
  - `4` Transactional `TWO` (`TWO_13/19/15/17`) + `1` FSL-105 `TWO` (`clips/21/0.MOV`) + `2` FSL-105 `THREE` (`clips/22/16.MOV`, `14.MOV`): all `7` rejected on `ambiguous_ratio` (`0.859–0.995`) against each other. Palm-frame thumb opposition `oppW` cleanly separated `TWO` from `THREE` with zero overlap in both datasets (`Transactional`: `TWO +0.30..+0.54` vs `THREE -0.59..-0.31`; `FSL-105`: `TWO +0.36..+0.41` vs `THREE -0.50..-0.39`), as did thumb MCP bend (`42°–58°` / `28°–33°` vs `3°–9°` / `5°–9°`).
- **7 V2-5C false accepts (multi)**:
  - Transactional (`3/84`): `FOUR_11 -> hello` (`d=0.278`, folded thumb `oppW=+0.30`, static), `NO_13 -> three` (`d=0.141`, similar extended thumb+index+middle handshape), `WAIT_17 -> hello` (`d=0.333`, static open palm).
  - FSL-105 (`4/338`): `DON'T KNOW -> hello` (`0.341`), `COUSIN -> hello` (`0.318`), `DEAF -> one` (`0.345`), `BREAD -> thanks` (`0.337`).

## What worked

### Isolated step-by-step ablations vs V2-5C multi (`d <= 0.35`, `ratio < 0.80`, `k=2`)

| Experiment | Transactional (C/W/A) | Tx FA | FSL-105 (C/W/A) | FSL FA | Combined (C/W/A) | Combined FA |
| --- | --- | --- | --- | --- | --- | --- |
| V2-5C baseline (`multi`) | `12 / 0 / 8` | `3 / 84` | `11 / 0 / 3` | `4 / 338` | `23 / 0 / 11` | `7 / 422` |
| Step 2: `+bodyNorm` (initial `0.25`) | `13 / 0 / 7` | `7 / 84` | `12 / 0 / 2` | `10 / 338` | `25 / 0 / 9` | `17 / 422` |
| Step 3: `+thumbOpposition` | `14 / 0 / 6` | `2 / 84` | `14 / 0 / 0` | `1 / 338` | `28 / 0 / 6` | `3 / 422` |
| Step 4: `+temporalTrim` | `12 / 0 / 8` | `4 / 84` | `11 / 0 / 3` | `4 / 338` | `23 / 0 / 11` | `8 / 422` |
| Step 5: `+consistentRef` | `12 / 0 / 8` | `3 / 84` | `11 / 0 / 3` | `4 / 338` | `23 / 0 / 11` | `7 / 422` |
| **V3 (`+bodyNorm 0.45/0.65 +thumbOpp`)** | **`15 / 0 / 5`** | **`3 / 84`** | **`14 / 0 / 0`** | **`1 / 338`** | **`29 / 0 / 5`** | **`4 / 422`** |

- **V3 paired comparison (`node scripts/benchmark-sign-matching.mjs --v3`, Node v24.13.0, win32 x64, 4 CPUs; 100% coverage `104/104` and `352/352`, `0` fallbacks)**:
  - **Transactional FSL**: `V3 multi` `15/20` (`hello 4/4, thanks 3/4, one 0/4, two 4/4, three 4/4`), `0` wrong, `5` abstained (`max_distance`), `3/84` FA, `p50 = 6.74 ms`, `p95 = 7.59 ms` (vs `V2-5C multi` `12/20, 0 wrong, 3/84 FA` and `V3 single` `10/20, 0 wrong, 3/84 FA`).
  - **FSL-105**: `V3 multi` `14/14` (`100%` across all 5 classes), `0` wrong, `0` abstained, `1/338` FA (`0.30%`, `BREAD -> thanks`), `p50 = 1.20 ms`, `p95 = 2.14 ms` (vs `V2-5C multi` `11/14, 0 wrong, 4/338 FA` and `V3 single` `14/14, 0 wrong, 2/338 FA`).
  - **Matched-recall sweeps (`ratioLimit=0.80`)**: Transactional at `15/20`: `V2-5C multi` `9/84` FA (`d<=0.5083`) vs `V3 multi` `2/84` FA (`d<=0.3029`). FSL-105 at `14/14`: `V2-5C multi` unreachable vs `V3 multi` `0/338` FA (`d<=0.3253`).
  - **Extraction time (cached once)**: `466` clips in `262.9 ms` (`0.56 ms/clip`).
  - **Stretch & replacement criteria**: Target recall `29/34 (85.3%) >= 85%` (PASS), wrong `0` (PASS), FA `4/422 (0.95%) <= 2%` and `<= 3/84, <= 4/338` (PASS), max `p95 = 7.59 ms <= 50 ms` (PASS).

## What failed

1. **Step 2 (`bodyNorm`) with overly small absolute weight (`0.25`)**: Loosened vertical location too much, increasing FA from `7/422` to `17/422`. Restoring bounded absolute weight to `0.45` (with `0.65` median-relative trajectory) preserved location separation and held FA at `4/422` across a stable plateau (`0.40–0.45`).
2. **Step 4 (`temporalTrim`) — discarded from default V3**: Added `+1` Transactional FA (`3 -> 4/84`) with `0` target gain because `handTrack()` already isolates the continuous visible hand window. Kept as an opt-in tested helper, omitted from default `--v3`.
3. **Step 5 (`consistentRef`) — discarded from default V3**: Produced identical results to `k=2` nearest (`23/34, 7/422 FA` alone; `29/34, 11/422` in Comb C) because `k=2` nearest already ignores single intra-class outliers. Dropped from default `--v3` per the simplicity rule.
4. **Remaining weaknesses**:
   - One per-sign regression on Transactional `THANK_YOU_31` (`thanks -> abstained` on `max_distance`; higher wrist `-0.06` and folded thumb `tipRatio=1.33`).
   - Transactional `ONE` (`4/4`) still abstains on `max_distance` (though ranked #1 on all 4) due to combined height and curled-finger bend spread.
   - `4/422` remaining FAs (`FOUR_11 -> hello`, `WAIT_15 -> hello`, `NO_13 -> three`, `BREAD -> thanks`).
   - No separately approved signer-disjoint dataset exists yet; results remain clip-level exploratory.

## Verification and next step

Commands run from `apps/web`:
- `node scripts/benchmark-sign-matching.mjs --multi --thumb --active-hand --two-hand` — exact V2-5C reproduction (`exit 0`).
- `node scripts/benchmark-sign-matching.mjs --v3` — `29/34`, `0` wrong, `4/422` FA, `p95 <= 7.59 ms` (`exit 0`).
- `npm.cmd test` — `86` passed, `0` failed, `1` skipped (PostgreSQL test skipped without `TEST_DATABASE_URL`).
- `npm.cmd run check` — `tsc --noEmit` (`exit 0`).
- `npm.cmd run build` — `next build --webpack` (`exit 0`).

### Recommendation
**Go — replace V2-5C with V3 (`bodyNorm` + `thumbOpposition` on top of V2-5C) as the offline recognition baseline**, while keeping recognition strictly **offline** and Hello practice unchanged.

## Follow-ups

- Freeze V3 and run a single-shot evaluation on separately consented, signer-disjoint recordings once available (checklist: documented consent & provenance, signer IDs verified disjoint, Deaf FSL educator review of `ONE`/`TWO`/`THREE`/`THANK_YOU` variants, no threshold tuning on the held-out set).
- Do not enable `/lab/recognition` or learner-facing cues until signer-independent validation and Deaf FSL educator review are complete.
- [2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon · Hand off V3 freeze and browser readiness to Neon](2026-12-22-05-hand-off-v3-freeze-and-browser-readiness-to-neon.md)
