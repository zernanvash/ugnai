# Blender bridge and neutral rig test

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-16-07-avatars](2026-12-16-07-avatars.md) · [2026-12-16-09-repair-npm-optional-dependencies](2026-12-16-09-repair-npm-optional-dependencies.md)

## Goal and changes

Use the local Blender 5.1 MCP bridge on port 9876 to check a shared action
on two pairs of hands. [Generator](../../tools/blender/hand_study.py) runs
in a background Blender process. The original interactive scene remains intact.

## What worked

Appended the study as a separate scene. Verified matching local transforms
on 32 bones per rig over 144 frames. The second rig is scaled to 93%.
Confirmed installed MediaPipe Tasks Vision and Three.js packages.

## What failed

Initial gray materials and overlapping thumbs at rest were fixed with shader
colors and revised spacing. Blender reported a nonfatal extension cache write
warning. These rigid segments test animation sharing only. No captured data,
independent character proportions or FSL fidelity were evaluated.

## Verification and next step

From the repo root use Blender 5.1 with
`--background --factory-startup --python-exit-code 1 --python tools/blender/hand_study.py`.
The ignored output/blender directory holds the blend file and rendered PNG.
Inspected the rest render. Next compare neutral tracked hand motion on both rigs.

## Follow-ups
- [2026-12-17-02-fsl-dataset-research · FSL dataset research](2026-12-17-02-fsl-dataset-research.md)
- [2026-12-17-06-hello-and-thank-you-motion-transfer · Hello and Thank You motion transfer](2026-12-17-06-hello-and-thank-you-motion-transfer.md)
