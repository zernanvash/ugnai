# Refine Habi framing contact handshape rest and review workflow

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-02-assign-neon-private-habi-animation-refinement](2026-12-21-02-assign-neon-private-habi-animation-refinement.md)

## Goal and changes

Completed the next private Habi animation refinement pass across all 131 converted FSL reference signs (`105` FSL-105 + `26` Transactional FSL, `456` alternate samples, `587` total candidates) while preserving Habi's character design, both original and opt-in V2 armatures, deterministic playback, `0.45s` rest transitions, and all `131/131` original motion file SHA-256 hashes.

- **Automatic stable camera framing** (`apps/web/lib/motion/cameraFraming.ts`, wired into `apps/web/app/lab/sign-library/SignLibraryGallery.tsx` and `apps/web/app/components/HabiPlayer.tsx`): measures exact 3D upper-body/head/wrist/fingertip bounds per baked clip and fits the default front camera once per sample and viewport with HUD clearance, refitting on resize without camera pumping while preserving manual orbit and Side/Close-up presets.
- **Calibrated contact audit & targeted handshape/torso fixes** (`apps/web/lib/motion/contactAudit.ts`, `apps/web/lib/motion/retargetThree.ts`, `SOLVER_REVISION` bumped to `habi-retarget-v7-torso-pip-guard` in `apps/web/lib/motion/deterministicPoseClip.ts`): calibrated head/torso/palm body proxies directly from `UGNAI-Habi.glb` vertex bounds; added smooth spatial-falloff torso front-surface clearance (`PLEASE` f73-75); added smooth clamped-MCP PIP bend guard (`YES` f24-25) so clamped knuckles cannot dump excess flexion into straight PIP joints without affecting unclamped curls (`CORRECT` unchanged).
- **Alternative candidate ranking & matched-progress A/B comparison** (`apps/web/scripts/rank-habi-candidates.mjs`, `apps/web/lib/signLibrary.ts`, `apps/web/app/api/lab/sign-library/route.ts`, `SignLibraryGallery.tsx`): ranked all 587 candidates read-only (`0` test-split footage, `26` shortlisted for human review, `manifest.json` untouched); fixed review panel to always name and bind notes/flags to the actual displayed candidate; added single-viewer **Compare A ↔ B** at matched playback progress and reversible `proposedPreferredPath` persistence.
- **Deterministic relaxed rest** (`apps/web/lib/motion/deterministicPoseClip.ts`, `HabiPlayer.tsx`, `SignLibraryGallery.tsx`): added gentle anatomical finger relaxation (`8°–22°` inward curl) to the neutral rest pose only (`restQuaternions`) and a deterministic, rest-only exit blink (`computeRestIdleBlink`, strictly `0` at `t=0`, `t=end`, during all signing frames, when paused/scrubbing, or under `prefers-reduced-motion`). Omitted procedural breathing during the `0.45s` transition because a `0.45s` cycle looks unnaturally fast while a `~4s` wall-clock cycle would break deterministic wrap-pose identity (`pose(0) === pose(end)`).
- **Compact review workflow** (`SignLibraryGallery.tsx`, `sign-library.css`): added Unresolved / Flagged queue filter, Prev/Next flagged navigation, explicit three-tier review separation (Automated checks vs. Human fidelity review vs. Qualified Deaf FSL linguistic review), candidate issue flags, unsaved-change indicator, empty-state filter reset, and list/clip retry buttons.

## What worked

- **Framing across 131 clips**: Desktop (`780x380`) cropped clips fell from `93` (`2,817` frames) to **`0`** (`minBodyFrac = 39.1%`, `maxDist = 2.70m`); 320px phone (`256x300`) cropped clips fell from `108` (`3,284` frames) to **`0`** (`minBodyFrac = 32.1%`, `maxDist = 3.28m`).
- **Contact & handshape across 131 clips**: Calibrated clear torso penetrations fell from `1` (`transactional-fsl:PLEASE` f73-75, `73.0mm`) to **`0`**; `<20° raw -> >60° solved` PIP over-bends fell from `4` to **`2`** (`transactional-fsl:YES` f24-25 eliminated; remaining 2 are `fsl-105:100 TEA` f72 post-dropout reacquisition carryover); `YES` finger peak dropped `-8.00°` (`66.23° -> 58.23°`), `PARENTS` dropped `-8.62°` (`48.30° -> 39.68°`), `PLEASE` core6 dropped `-1.46°` (`11.79° -> 10.33°`), `CORRECT` stayed `85.47°` (`0.00°` delta), and **`0`** clips regressed `>0.5°` on either original or V2 rigs (`0` non-finite transforms, `0` seek discrepancies `>0.1°`, `0` core6 peaks `>= 60°`).
- **Visual QA (headless Chrome + WebGL ANGLE D3D11)**: `12/12` checks passed across original and V2 rigs at 1280px and 320px (`0` overflow, `0` console/page errors, `0` camera requests while browsing/watching, `CARD` f17 -> `SEE YOU TOMORROW` f50 identical to direct load, `CARD` f31 A/B switch matched progress & displayed sample label, `PLEASE` f74 front/side clean on chest surface, `YES` f24 clean fist, `/dictionary/hello` and `/practice/hello` gates intact).

## What failed

- `playwright` npm package was not installed in `apps/web`; used headless Chrome + WebGL (ANGLE D3D11) via Node 24 CDP (`apps/web/scripts/verify-gallery-visual.mjs` pattern) to inspect rendered frames directly.
- First two visual QA runs scrubbed before the newly clicked clip finished fetching; fixed clip-load synchronization so screenshots captured exact target frames (`PLEASE` f74, `YES` f24, `CARD` f31 A/B, `SEE YOU TOMORROW` f50, `HOW_MANY` f25).
- `fsl-105:100 TEA` f72 still shows `RMiddlePIP` / `RRingPIP` carryover from `f71` missing tracking (`Right:NULL`); left unforced and documented for human review.

## Verification and next step

- `npm.cmd run check`: passed (`tsc --noEmit`).
- `npm.cmd test`: **69 pass, 0 fail, 1 skipped** (`tests/postgres.test.mjs` skipped without `TEST_DATABASE_URL`). Added `tests/camera-framing.test.mjs`, `tests/contact-and-handshape.test.mjs`, relaxed rest/blink tests in `tests/deterministic-playback.test.mjs`, and per-candidate review persistence tests in `tests/sign-library.test.mjs`.
- `npm.cmd run build`: passed (production build clean; gallery routes remain gated by `NODE_ENV !== "production"`).
- Fixed-sample diagnostics: `.cache/neon-original-{before,after}.json` and `.cache/neon-v2-{before,after}.json` verified `131/131` clips and `131/131` unchanged SHA-256 hashes.

## Follow-ups

- Conduct human animation fidelity review on the 26-sign candidate shortlist (especially `HOW_MANY`, `COIN`, `fsl-105:15 YES`, `MEAT`, `CARD`, `SEPTEMBER`) using the A/B comparison controls at `/lab/sign-library` and `/lab/sign-library?rig=v2`.
- Obtain qualified Deaf FSL educator linguistic validation and confirmed archive redistribution rights before enabling any public dictionary playback.
- [2026-12-21-04-private-sign-dictionary-and-assessment-pilot · Private sign dictionary and assessment pilot](2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md)
