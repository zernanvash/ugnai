# Boy model signing rig

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-05-cartoon-presenter-blockout](2026-12-18-05-cartoon-presenter-blockout.md)

## Goal and changes

The owner selected the supplied boy as the sole primary test model and paused Aya. [boy.py](../../tools/blender/boy.py) imports resources/boy_model/model.dae, packs four texture maps, skins nine meshes and maps the smoothed upper-body trials onto a 46-bone skeleton. Run Blender 5.1 with --background --factory-startup --python-exit-code 1 --python tools/blender/boy.py after preparing upper-smooth.json. This regenerates output/blender/UGNAI-Boy.blend and previews. Save manual edits separately.

## What worked

THANK_YOU occupies frames 1-75 and HELLO 76-150. Select the timeline range for a single trial. The untracked right arm in HELLO uses a resting pose.

## What failed

First trial misapplied forearm rotation. Finger axes also used bone-local coordinates. Corrected both in armature space and adjusted wrist placement for the head size. Timing, elbow poles and depth remain estimates. The face is static. The clip boundary is a cut.

## Verification and next step

Checked wrist targets and tracked finger directions at all 150 frames. Reopened in Blender and checked armature bindings, normalized weights and packed textures. Inspected renders at 20 and 95. Review joint deformation, hand contacts and facial cues before any linguistic evaluation. Confirm asset rights before redistribution. No publication.

## Follow-ups
- [2026-12-18-07-low-poly-boy-comparison · Low poly boy comparison](2026-12-18-07-low-poly-boy-comparison.md)
