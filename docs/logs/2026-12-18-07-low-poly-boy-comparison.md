# Low poly boy comparison

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-06-boy-model-signing-rig](2026-12-18-06-boy-model-signing-rig.md)

## Goal and changes

The owner requested a trial of resources/mesh_base_model/Low Poly Boy.fbx. Run Blender 5.1 with --background --factory-startup --python-exit-code 1 --python tools/blender/compare_boys.py after the prior boy study. The [comparison script](../../tools/blender/compare_boys.py) writes output/blender/UGNAI-Boy-Comparison.blend and frames 20 and 95. Left is the earlier boy. Right is the imported rig with temporary colors. Both use the same smoothed inputs with separate reach calibration.

## What worked

The FBX has 52 bones, including 30 weighted finger bones. Kept its 84-frame action alongside two 150-frame actions. THANK_YOU spans 1-75 and HELLO spans 76-150. HELLO has a resting right arm.

## What failed

The FBX has no materials or face controls. The initial Cycles pass needed explicit shader colors. Hand and head surfaces intersected on 52 HELLO frames, then 30. A trial edit also broke target assignment and was corrected. Moving the wrist outward and forward eliminated detected overlap but placed HELLO lower on the face.

## Verification and next step

Checked FBX wrist targets and finger directions, inspected two renders and reopened the saved comparison. No intersections detected across 150 frames between selected hand and head triangles. This cannot verify contact or FSL accuracy. Recommend retaining the first model for primary testing and investigating reach and face controls before switching. Keep private.

## Follow-ups
- [2026-12-18-08-schoolboy-model-neon-handoff · Schoolboy model Neon handoff](2026-12-18-08-schoolboy-model-neon-handoff.md)
