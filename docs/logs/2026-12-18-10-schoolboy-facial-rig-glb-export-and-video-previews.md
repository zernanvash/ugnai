# Schoolboy facial rig, GLB export, and video previews

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-09-schoolboy-finger-rig](2026-12-18-09-schoolboy-finger-rig.md)

## Goal and changes

Extend the UGN.AI schoolboy signing avatar with asymmetric FSL-ready facial shape keys on `Face`, export a self-contained binary `.glb` for browser 3D inspection, and render playable 24 fps H.264 MP4 previews of the `THANK_YOU` (frames 1–75) and `HELLO` (frames 76–150) private trials.

Affected files:

- [tools/blender/schoolboy_facial_and_export.py](../../tools/blender/schoolboy_facial_and_export.py) — Applies the `Mirror` modifier on `Face` so left/right brows, eyes, and gaze can articulate independently, adds 11 named shape keys (`brow_raise_L/R`, `brow_furrow_L/R`, `eye_blink_L/R`, `gaze_left/right`, `mouth_open`, `mouth_smile`, `mouth_flat`) keeping `Basis` at `0.0` by default, saves Checkpoint 04 (`04_facial_rig.blend`), updates `UGNAI-Schoolboy.blend`, exports `UGNAI-Schoolboy.glb` (`594 KB`), and renders the 8-panel facial expression sheet.
- [tools/blender/schoolboy_render_videos.py](../../tools/blender/schoolboy_render_videos.py) — Renders playable 24 fps `640×640` H.264 MP4 previews (`output/blender/schoolboy/schoolboy_thank_you.mp4` and `schoolboy_hello.mp4`) using Blender's built-in FFmpeg output.
- [output/blender/schoolboy/facial_expression_sheet.png](../../output/blender/schoolboy/facial_expression_sheet.png) — 8-panel visual verification of neutral, raised brows, furrowed brows, blink, gaze left/right, open mouth, and warm smile.

## What worked

- All 8 facial expressions rendered cleanly with zero cheek clipping and clear low-poly readability.
- GLB round-trip import into a clean Blender 5.1 factory session verified all **65 bones**, all **12 shape key blocks** (`Basis` + 11 expressions), and both actions (`Armature|mixamo.com|Layer0` and `Schoolboy - THANK YOU then HELLO`).
- Both 75-frame 24 fps H.264 MP4 previews rendered cleanly (`schoolboy_thank_you.mp4` 528 KB, `schoolboy_hello.mp4` 408 KB).

## What failed

No failures observed. Note that glTF 2.0 caps vertex influences at 4 joints per vertex (highest 4 normalized), which produced an informational export warning on a few body vertices without affecting hand/face deformation.

## Verification and next step

- Visually inspected `facial_expression_sheet.png`.
- Verified `UGNAI-Schoolboy.glb` round-trip import (`65` bones, `12` shape keys, `2` actions) in background Blender 5.1 (`--factory-startup --disable-autoexec --python-exit-code 1`).
- Verified both MP4 files exist and are non-empty (`527,951` and `407,852` bytes).
- Next steps: Review the playable MP4 clips and facial expression sheet with Deaf FSL collaborators; confirm `Final_SchoolBoy.blend` asset rights before any public use; decide whether to integrate a browser GLB viewer or build a matching second presenter on the same 65-bone rig.

## Follow-ups
- [2026-12-18-11-neon-development-workboard · Neon development workboard](2026-12-18-11-neon-development-workboard.md)
- [2026-12-18-12-private-local-browser-playback-viewer · Private local browser playback viewer](2026-12-18-12-private-local-browser-playback-viewer.md)
