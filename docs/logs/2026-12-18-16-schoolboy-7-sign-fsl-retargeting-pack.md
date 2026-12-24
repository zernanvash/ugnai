# Schoolboy 7-sign FSL retargeting pack

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-13-schoolboy-motion-quality-audit-and-refinements](2026-12-18-13-schoolboy-motion-quality-audit-and-refinements.md)

## Goal and changes

Expand the private Schoolboy retargeting library from 2 signs to **7 diverse FSL trial signs** from `research/datasets/transactional-fsl` (`THANK_YOU`, `HELLO`, `PLEASE`, `YES`, `NO`, `WELCOME`, `PROBLEM`) covering both one-handed (`L` tracked, resting `R`) and two-handed (`LR`) movements, fist nodding, thumb-index pinch, chest rub, and two-handed gestures, audited across all 525 frames and exported as a multi-action GLB.

Affected files:

- [research/scripts/prepare_schoolboy_pack.py](../../research/scripts/prepare_schoolboy_pack.py) — Selects verified complete 75-frame tracks (zero missing joints, proximal-longer-than-distal `0.939–1.000`), applies Savitzky-Golay smoothing + 2-link elbow constraints, and writes `research/experiments/schoolboy-7signs-smooth.json`.
- [tools/blender/schoolboy_retarget_pack.py](../../tools/blender/schoolboy_retarget_pack.py) — Retargets all 7 signs as individual 75-frame Actions (`Sign - THANK_YOU` .. `Sign - PROBLEM`) with intra-clip 3-frame quaternion SLERP smoothing, runs a 525-frame BVH collision & RMS jitter audit (`output/blender/schoolboy/pack7_audit.json`), saves `UGNAI-Schoolboy-7Signs.blend`, exports `UGNAI-Schoolboy-7Signs.glb` (`1.07 MB`), and renders keyframe previews (`schoolboy_7signs_sheet.png`).

## What worked

- **0 BVH intersections across all 525 frames** (7 signs × 75 frames) against `Body` head, `Face`, `Hair`, and `Torso`.
- All 7 signs exported cleanly into one self-contained `1.07 MB` GLB (`UGNAI-Schoolboy-7Signs.glb`) alongside all 65 bones and 11 facial shape keys, ready for local inspection in `/lab/private-playback`.

## What failed

No failures observed. All tracks remain private unverified trials with estimated depth/timing and static neutral faces; linguistic accuracy requires Deaf FSL expert review.

## Verification and next step

- Verified 7-sign extraction (`prepare_schoolboy_pack.py`), 525-frame retargeting + BVH audit (`schoolboy_retarget_pack.py`), and visual contact sheet (`schoolboy_7signs_sheet.png`).
- Next: Ready to build a zero-Blender browser retargeting prototype (MediaPipe `@mediapipe/tasks-vision` -> pure JS IK/quaternion solver -> live `UGNAI-Schoolboy.glb` replay) if desired.

## Follow-ups
- [2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab · Shared MediaPipe motion core and zero-Blender reconstruction lab](2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab.md)
