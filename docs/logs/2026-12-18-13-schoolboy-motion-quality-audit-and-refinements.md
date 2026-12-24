# Schoolboy motion quality audit and refinements

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-12-private-local-browser-playback-viewer](2026-12-18-12-private-local-browser-playback-viewer.md) · [2026-12-18-09-schoolboy-finger-rig](2026-12-18-09-schoolboy-finger-rig.md)

## Goal and changes

Complete Workboard Task 2: run a quantitative 150-frame motion quality audit on `UGNAI-Schoolboy.blend` (wrist flips, angular velocity spikes, RMS acceleration jitter, BVH collisions against head/face/hair/torso/left-right hands, reach to chin/temple, and synthetic facial expression mesh clearance), fix all observed defects while preserving the schoolboy design and versioned checkpoints, and compare before vs. after.

Affected files:

- [tools/blender/schoolboy_motion_audit.py](../../tools/blender/schoolboy_motion_audit.py) — Quantitative 150-frame audit measuring per-bone angular jumps, wrist/fingertip RMS acceleration, BVH intersections (head, face, hair, torso, L/R hand), reach at frames 20 and 95, and synthetic facial shape-key head-overlap checks.
- [tools/blender/schoolboy_retarget.py](../../tools/blender/schoolboy_retarget.py) — Added intra-clip 3-frame quaternion SLERP smoothing (frames `2..74` and `77..149`, never crossing the 75/76 cut) and tightened chin/temple reach (`THANK_YOU` `+30 mm` toward chin, `HELLO` `+35 mm` toward temple).
- [tools/blender/schoolboy_facial_and_export.py](../../tools/blender/schoolboy_facial_and_export.py) — Pulled `gaze_left` and `gaze_right` `-5.5 mm` forward (`±11 mm` horizontal) to clear the angled cheek bevel cleanly.
- Saved versioned checkpoint `output/blender/schoolboy/05_motion_refined.blend` alongside updated `UGNAI-Schoolboy.blend` and `UGNAI-Schoolboy.glb` (`606.8 KB`).

## What worked

Before vs. After quantitative comparison across all 150 frames:

| Metric | Before | After |
| --- | --- | --- |
| BVH hits (head, face, hair, torso, L/R hands) | `0` | `0` |
| Synthetic expression head overlaps (`11` keys) | `2` (`gaze_left`, `gaze_right`) | **`0`** |
| `THANK_YOU` wrist RMS accel (L / R) | `8.31` / `7.09 mm/f²` | **`6.49` / `5.96 mm/f²`** (`-22%` / `-16%`) |
| `HELLO` L wrist / fingertip RMS accel | `8.29` / `11.63 mm/f²` | **`6.86` / `9.67 mm/f²`** (`-17%` / `-17%`) |
| Peak angular spike (`HELLO` `LeftHandThumb3` f138) | `24.84°/f` | **`18.53°/f`** (`-25%`) |
| Frame 20 `THANK_YOU` L tip-to-mouth / face dist | `115.6 mm` / `98.7 mm` | **`93.1 mm` / `71.3 mm`** |
| Frame 95 `HELLO` L tip-to-temple / hair dist | `158.7 mm` / `69.9 mm` | **`136.8 mm` / `45.2 mm`** |

Visual inspection of `trial_thank_you_20_profile.png` and `trial_hello_95_profile.png` confirmed natural chin and forehead/brow proximity with zero clipping.

## What failed

No regressions observed. Remaining documented assumptions: `HELLO` tracks the left arm only (right arm rests naturally); timing and depth remain estimates from `upper-smooth.json`; facial shape keys are synthetic rig tests only and do not establish FSL facial grammar.

## Verification and next step

- Ran `schoolboy_retarget.py`, `schoolboy_facial_and_export.py`, and `schoolboy_motion_audit.py` in background Blender 5.1 (`--factory-startup --disable-autoexec --python-exit-code 1`): all exited `0`.
- Next: Workboard Task 3 — audit and finish all Phase 1 dictionary checks (`apps/web`).

## Follow-ups
- [2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack · Schoolboy 7-sign FSL retargeting pack](2026-12-18-16-schoolboy-7-sign-fsl-retargeting-pack.md)
