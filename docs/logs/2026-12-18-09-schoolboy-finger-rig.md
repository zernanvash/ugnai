# Schoolboy finger rig

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-08-schoolboy-model-neon-handoff](2026-12-18-08-schoolboy-model-neon-handoff.md)

## Goal and changes

Complete the UGN.AI schoolboy signing avatar from a working copy of `resources/lowpoly_boy_model/source/Final_SchoolBoy.blend` (original source untouched) following [docs/presenters/neon-schoolboy.md](../presenters/neon-schoolboy.md): restore and pack textures, remodel five-finger low-poly hands preserving the original outfit and wrist seam, complete the 65-bone Mixamo rig, exercise both hands independently, retarget `THANK_YOU` (frames 1–75) and `HELLO` (frames 76–150) at 24 fps from `research/experiments/upper-smooth.json`, refine framing/contact/lighting, and compare against the two earlier boy rigs.

Reproducible Blender 5.1 Python scripts (`--background --factory-startup --disable-autoexec --python-exit-code 1`):

- [tools/blender/schoolboy_inspect.py](../../tools/blender/schoolboy_inspect.py) — Read-only baseline inspection (`output/blender/schoolboy/baseline_report.json`), relinking and packing `resources/lowpoly_boy_model/textures/colors_10.png` onto `Material.001` (Body) and `Material.002` (Face, Hair), Checkpoint 01 (`01_baseline_restored.blend`), and baseline front/profile/hand renders.
- [tools/blender/schoolboy_build_hands.py](../../tools/blender/schoolboy_build_hands.py) — Surgical BMesh remodeling of both hands distal to the original 6-vertex hexagonal wrist seams (preserving red cuffs, fingerless-glove palms, flat-shaded low-poly style, and skin/glove UVs), adding 4 separate tapered 6-sided fingers and 1 opposable thumb per hand with 3 articulated segments each, completing the 65-bone Mixamo armature (`HandThumb/Index/Middle/Ring/Pinky` 1–4 on both sides with aligned dorsal rolls), normalizing weights, cleaning leaked `HandIndex1/2/3` cuff weights, enabling `use_deform_preserve_volume`, and saving Checkpoint 02 (`02_five_finger_rig.blend`).
- [tools/blender/schoolboy_hand_poses.py](../../tools/blender/schoolboy_hand_poses.py) — Independent Left and Right hand rig exercise suite (8 poses × 2 hands = 16 close-ups: spread, closed dorsal, fist, index-only, pinky-only, thumb-to-index, thumb-to-pinky, and 155° wrist reversal) stitched into `output/blender/schoolboy/hand_pose_sheet.png` (plus `_L` and `_R`).
- [tools/blender/schoolboy_retarget.py](../../tools/blender/schoolboy_retarget.py) — Retargeting of `THANK_YOU` (1–75) and `HELLO` (76–150, left arm tracked, right arm resting naturally) at 24 fps in armature-space rest coordinates with quaternion continuity, 150-frame BVH intersection and clearance audit against `Body` head, `Face`, and `Hair`, purging unreferenced broken image datablocks, saving Checkpoint 03 (`03_retargeted.blend`) and final self-contained `output/blender/schoolboy/UGNAI-Schoolboy.blend`, and rendering front/profile trial previews.
- [tools/blender/schoolboy_compare.py](../../tools/blender/schoolboy_compare.py) — Non-destructive 3-way comparison (`UGNAI-Boy` vs `Low Poly Boy FBX` vs `UGN.AI Schoolboy`) saved to `output/blender/schoolboy/UGNAI-Schoolboy-Comparison.blend` with frames 20 and 95 rendered.

## What worked

- **Texture restoration**: Relinking `colors_10.png` onto both `Material.001` and `Material.002` matched the original character palette cleanly across Body, Face, and Hair (dark brown hair, dark eyes/brows, smile, red vest, white sleeves, fingerless gloves, jeans, boots).
- **Hand anatomy & rigging**: All 16 Left/Right hand pose exercises passed cleanly with exact Left/Right symmetry (thumb-to-index tip distance `29.6 mm`, thumb-to-pinky `16.4 mm`), zero neighbor finger bleed, and clean 155° wrist reversal without candy-wrapper collapse.
- **Retargeting accuracy & collision clearance**: Across all 150 frames, max wrist target error was `0.0004 mm`, minimum tracked finger bone direction dot product was `1.000000`, and BVH overlap checks detected **0 intersections** between hand/finger triangles and `Body` head (`200` polys), `Face`, or `Hair`.
- **3-way comparison**: Compared to `UGNAI-Boy.blend` (oversized head / boxy elbow) and `Low Poly Boy.fbx` (faceless / low cheek-level `HELLO`), the Schoolboy delivers natural arm proportions, readable face and bangs, forehead-level `HELLO` placement (frame 95), chin-level `THANK_YOU` placement (frame 20), and legible fingers even at `320px` mobile width.

## What failed

- **Blender operator context in background mode**: Opening `Final_SchoolBoy.blend` directly in background mode left Pose mode active, causing `bpy.ops.object.light_add` and `bpy.ops.object.select_all` to fail poll checks. Fixed by creating lights/cameras via `bpy.data` and explicitly switching to `OBJECT` mode before `EDIT` mode.
- **Thumb base cap protrusion**: Initial thumb root at `n = -0.005` exposed a flat skin cap on the palmar glove surface; recentering `THUMB_BASE` at `(0.038, -0.022, -0.001)` seated it cleanly inside the palm.
- **Leaked Mixamo `HandIndex1/2/3` cuff weights & BMesh vertex index trap**: Visual inspection of the first hand pose sheet revealed the red wrist cuffs spiking when `HandIndex1` curled because original Mixamo auto-skinning bled `HandIndex` weights onto the cuff. The first cleanup attempt checked `v.index < orig_vert_count`, which accidentally matched newly created BMesh vertices (`v.index == -1`) and froze the new Index finger. Fixed by snapshotting `orig_verts = set(bm.verts)` before editing and cleaning obsolete weights only on surviving original vertices.
- **Orphan missing image datablocks**: `bpy.ops.file.pack_all()` initially failed on unreferenced `//colors_10.png` from the source directory. Fixed by unlinking all non-packed legacy image datablocks and asserting a single packed `colors_10.png`.

## Verification and next step

- Clean-process reopen verification of `output/blender/schoolboy/UGNAI-Schoolboy.blend` in Blender 5.1 (`--background --factory-startup --disable-autoexec --python-exit-code 1`): **Passed** — confirmed 65 bones, 1,439 `Body` vertices with `0` unweighted vertices, `Face` and `Hair` bone-parented to `mixamorig:Head`, 1 packed texture (`colors_10.png`), both actions preserved (`Armature|mixamo.com|Layer0` and `Schoolboy - THANK YOU then HELLO`), and clean 24 fps evaluation across frames 1–150.
- Visually inspected baseline renders, dorsal/palm close-ups, 16-pose Left/Right contact sheets, front/profile `THANK_YOU`/`HELLO` trials, 3-way comparison frames 20 & 95, and `320px` mobile readability strip.
- **Remaining limitations**: Face mesh is currently static (no brow/eye/mouth blendshapes yet); `HELLO` right arm uses an estimated resting pose because the local dataset tracks `L` only; timing and depth are estimates from `upper-smooth.json`; linguistic accuracy and facial grammar require separate Deaf FSL review; confirm asset rights before any public sharing.

## Follow-ups
- [2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews · Schoolboy facial rig, GLB export, and video previews](2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews.md)
- [2026-12-18-13-schoolboy-motion-quality-audit-and-refinements · Schoolboy motion quality audit and refinements](2026-12-18-13-schoolboy-motion-quality-audit-and-refinements.md)
