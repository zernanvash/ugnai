# Repair Habi playback determinism, arm-twist continuity, and tracking gaps

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-20-hydrogen-habi-motion-repair-handoff](2026-12-20-20-hydrogen-habi-motion-repair-handoff.md) · [2026-12-20-19-inspect-habi-playback-discontinuities](2026-12-20-19-inspect-habi-playback-discontinuities.md) · [Hydrogen assignment](../hydrogen-habi-motion-repair.md)

## Goal and changes

Addressed all motion glitches, non-deterministic seek/scrub discrepancies, forearm/shoulder antipodal twist flips, and short tracking gaps across the 131 converted Habi clips in the private `/lab/sign-library` gallery without modifying original clip files, `manifest.json` sample selections, Habi's GLB mesh/rig, or live camera defaults (`HabiPlayer.tsx` / `PracticeStudio.tsx`).

### Changes made

1. **Deterministic precomputed skeletal playback** ([`deterministicPoseClip.ts`](../../apps/web/lib/motion/deterministicPoseClip.ts), [`SignLibraryGallery.tsx`](../../apps/web/app/lab/sign-library/SignLibraryGallery.tsx), [`deterministic-playback.test.mjs`](../../apps/web/tests/deterministic-playback.test.mjs)):
   - Clones only the Habi bone hierarchy (`cloneSkeletonHierarchy`), runs `SchoolboyRetargeter` sequentially once per clip+mirror+revision, stores per-frame bone quaternions and morph weights in compact typed arrays (`PrecomputedPoseClip`, LRU capped at 24 clips, stale loads cancelled via `loadTokenRef`), and uses `applyPrecomputedPoseAtTime` identically across initial load, scrub, step, replay, and loop playback.
   - Fixes loop duration (`N / fps` so frame `N - 1` holds for its full `1 / fps` interval before wrapping) and non-loop completion holding at `N - 1`.

2. **Geometric continuity & twist-unwrap fixes** ([`retargetThree.ts`](../../apps/web/lib/motion/retargetThree.ts), [`retarget-continuity.test.mjs`](../../apps/web/tests/retarget-continuity.test.mjs)):
   - Added antipodal guard (`dot < -0.9999`) to `rotDiff`.
   - Replaced direct `rotDiff(restWorldAxis, dir)` on `Arm` and `ForeArm` with forward-pole routing `armRotViaFront` (`+Z` chest front pole), moving the topological hairy-ball singularity from overhead signing space behind the torso (`-Z`) with exact Identity at rest and zero holonomy drift.
   - Added temporal `2π` unwrapping (`lastRawTwist`) on forearm pronation/supination twist (`rawTwistRad`) before clamping to `[-1.57, +1.57]` to stop `-179° ↔ +179°` flips between `-90°` and `+90°` on `ForeArmRoll` and `Hand`.
   - Smoothly blended `defaultPole` (`restPole -> activePole`) and `minBaseDepth` (`0.04m -> 0.085m`) by elevation `raise01`, and triggered `reacquireFrames = 2` on first hand appearance (`!this.lastHand[side]`) as well as post-dropout reacquisition.

3. **Non-destructive derived offline clip repair** ([`repairMotionClip.ts`](../../apps/web/lib/motion/repairMotionClip.ts), [`types.ts`](../../apps/web/lib/motion/types.ts), [`repair-motion-clip.test.mjs`](../../apps/web/tests/repair-motion-clip.test.mjs)):
   - Leaves source JSON files, `manifest.json`, timestamps, null fields, and confidence numbers untouched on disk (`baseline-snapshot.json` SHA-256 verified: `131/131` entries, `0` mismatches).
   - **Pass 1 (`strip_phantom`)**: strips isolated `<= 2`-frame opposite-side duplicate hands when own wrist rests `< -260` (`ownDist > 420mm`, `oppDist`/`oppHandDist` adjacent).
   - **Pass 2 (`stabilize_palm`)**: repairs isolated interior 1-frame palm roll flips (`span < 38°`, `outlier > 65°`) via spherical delta without distorting valid turning signs.
   - **Pass 3 (`bridge_gap`)**: bridges short bracketed dropouts (`<= 6` frames) where `poseWrist` dipped `< -220` or gap `>= 2` frames before a `>= 3`-frame continuation (e.g. `HOW_MANY` f22–25, `COLD` f31, `KNOW` f50), preserving long rest exits cleanly.
   - **Pass 4 (`guide_entry`)**: provides arm-only pre-entry wrist elevation (`derivedGuideWrist` while `leftHand`/`rightHand` stay `null`) over `3–4` frames before raised entry (`z > -290`, `distFromRest > 240mm`) without fabricating fingers or palm shapes.

4. **Upgraded automated QA & diagnostics** ([`qaBenchmark.ts`](../../apps/web/lib/motion/qaBenchmark.ts), [`diagnose-motion-repair.mjs`](../../apps/web/scripts/diagnose-motion-repair.mjs)):
   - Added `core6PeakDeg`, `core6PeakBone`, `core6PeakFrame1`, `core6StepsOver45Count`, `auxPeakDeg`, `fingerPeakDeg`, and `seekConsistencyMaxDeg` to `evaluateClipAgainstHabi`.
   - Froze immutable `research/experiments/habi-library/baseline-snapshot.json`, generated `baseline-motion-report.json` and `repair-regression-report.json`, and captured private Chrome WebGL evidence (`research/visualizations/motion-repair/before/` and `after/`).

## What worked

Measured across all **131** clips (`baseline-motion-report.json` → `repair-regression-report.json`):
- **Core-6 discontinuity clips (`>= 60°`)**: `14` → **`0`** (`Ready for visual review` `>= 60°`: `8` → **`0`**).
- **Core-6 elevated clips (`>= 45°`)**: `63` → **`27`** (`Ready for visual review` `>= 45°`: `37` → **`13`**).
- **Seek/scrub vs sequential discrepancy**: `seekSampleDiscrepancyGe45Count` `11` → **`0`**, `seekAllFramesDiscrepancyGt01Count` `131` → **`0` (`0.000°` max)**.
- **Non-finite transforms**: **`0`** across all 131 clips.
- **Regression guard (`> 5°` increase over baseline)**: only `1` mild clip out of `131` (`transactional-fsl:TEN`: `21.79° → 29.03°`, safely under `30°`).
- **Priority / nominated signs**:
  - `COIN`: `70.75° (LeftForeArm f46)` → **`19.07°`** (`seek 33.29° → 0°`)
  - `HOW_MANY`: `107.51° (LeftForeArm f26)` → **`59.39° (LeftHand f23)`** (`seek 59.93° → 0°`)
  - `MAN`: `77.27° (RightHand f37)` → **`44.73° (RightArm f84)`** (`seek 58.36° → 0°`)
  - `UNCLE`: `68.78° (RightForeArm f51)` → **`36.39° (RightForeArm f80)`** (`seek 58.19° → 0°`)
  - `KNOW`: `66.61° (LeftHand f49)` → **`38.4° (RightForeArm f87)`** (`seek 93.99° → 0°`)
  - `WHITE`: `68.55° (LeftArm f38)` → **`51.92° (RightArm f65)`** (`seek 35.98° → 0°`)
  - `HELLO (transactional)`: `55.29° (LeftHand f8)` → **`11.03° (LeftForeArm f59)`** (`seek 26.02° → 0°`)
  - `HELLO (FSL-105)`: `37.93°` → **`38.16°`** (`seek 56.81° → 0°`)
  - `TWO (transactional)`: `44.15°` → **`17.35°`** (`seek 20.78° → 0°`)
  - `TWO (FSL-105)`: `57.33°` → **`36.21°`** (`seek 83.5° → 0°`)
  - `BLACK`: `46.97°` → **`39.39°`** (`seek 88.85° → 0°`)
  - `SEPTEMBER`: `55.02°` → **`58.58°`** (`seek 79.71° → 0°`)

## What failed

1. **Rejected global 4-frame tracking grace delay**: Not deployed globally (previously broke 22 clean clips on intentional rest drops).
2. **Rejected synthetic pre-entry/exit `-Z` palm vertex slerp & entry palm realignment (`3a`)**: Early experiments generating synthetic exit/entry palm vertices (`guide_exit`, `-Z` neutral palm slerp) and rewriting blurry entry palms (`3a`) regressed 40–55 clips (`MARRIED 58° → 115°`, `FATHER 54° → 93°`, `FIVE 44.9° → 51.3°`, `FRIDAY 37.9° → 47.9°`). All were removed and replaced with arm-only `derivedGuideWrist` (`activeHand` kept `null`).
3. **Rejected extending `poseElbow` to `guideWrist` frames without active hand**: Regressed `PARENTS`, `WEDNESDAY`, `BOY`, and `GIRL` (`+12°..+23°`) due to pre-entry pose elbow jitter; reverted back to `if (activeHand && poseElbow && elbowVis >= 0.55)`.
4. **Known remaining limits**:
   - Rapid fast-sweep segments with genuine large inter-frame displacement (highest remaining across all 131 clips: `HOW_MANY` f23 `59.39°`, `MARRIED` f72 `59.14°`, `SEPTEMBER` f45 `58.58°`, `GIRL` f67 `55.45°`, `RED` f72 `55.02°`; `COLD` improved `62.58° → 36.43°`) reflect underlying 24fps source velocity or finger occlusion (`Needs adjustment` QA flags retained accurately).
   - Postgres runtime test remains skipped locally when Postgres is not running (`tests 61, pass 60, fail 0, skipped 1`).

## Verification and next step

- `npm.cmd run check` (`tsc --noEmit`): exited `0`.
- `npm.cmd test` (`node --test tests/*.test.mjs`): `tests 61, pass 60, fail 0, skipped 1` (Postgres skip).
- `npm.cmd run build` (`next build --webpack`): exited `0` (verified non-production gallery guards and zero private research assets in `apps/web/public/`).
- `node scripts/diagnose-motion-repair.mjs --repaired --out ../../research/experiments/habi-library/repair-regression-report.json`: `131` clips verified, `0` non-finite transforms, `0` `core6 >= 60°`, `0` seek discrepancies `> 0.1°`, `131/131` `baseline-snapshot.json` SHA-256 unchanged.
- `node scripts/verify-gallery-visual.mjs --mode after` (headless Chrome WebGL): verified front, side, close-up, `0.25x`–`1x` speeds, frame stepping, scrubbing, loop/replay, overlays, desktop/375px mobile layouts (`desktopOverflow: false`, `mobileOverflow: false`, `cameraRequested: false`, `consoleErrors: []`, `pageErrors: []`); visually inspected before/after PNGs under `research/visualizations/motion-repair/`.
- Verified `http://127.0.0.1:3001/`, `/dictionary`, `/dictionary/hello`, `/practice/hello`, and `/lab/sign-library` all return HTTP `200`.

## Follow-ups

- Deaf FSL educator linguistic validation and manual animation fidelity review inside `/lab/sign-library` (including fast signs `HOW_MANY`, `SEPTEMBER`, and existing `Needs adjustment` signs) before any public release.
- [2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition · Trace peak finger jumps to hand reacquisition](2026-12-20-22-trace-peak-finger-jumps-to-hand-reacquisition.md)
