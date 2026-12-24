# Cartoon presenter blockout

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-04-blender-presenter-reference-scene](2026-12-18-04-blender-presenter-reference-scene.md)

## Goal and changes

Run [cartoon.py](../../tools/blender/cartoon.py) in background Blender 5.1 after [upper body reconstruction](2026-12-17-07-upper-body-reconstruction.md). It builds HELLO_CARTOON and THANK_YOU_CARTOON scene files and PNGs. Appended both scenes to a copy of the reference project in output/blender/UGNAI-Cartoon-Studies.blend.

## What worked

The shared motion drives both cartoon heads and segmented bodies. Separate shirt colors distinguish presenters.

## What failed

Initial framing clipped an elbow. Fit the camera to mesh bounds across all frames. Adjusted neck length and smile depth after rendering. HELLO lacks a second hand track. Fixed smiles cannot convey facial grammar.

## Verification and next step

Reviewed frame 20 renders and checked the combined file for shared actions. Improve joint seams and facial controls and check contacts with reviewers before teaching use.

## Follow-ups
- [2026-12-18-06-boy-model-signing-rig · Boy model signing rig](2026-12-18-06-boy-model-signing-rig.md)
