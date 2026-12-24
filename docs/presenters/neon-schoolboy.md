# Neon handoff | Schoolboy signing prototype

**Completed modeling brief.** Continue from the [workboard](../../WORKBOARD.md). Its scope supersedes the Blender-only assignment below.

## Start here

Owner direction, 2026-12-18. Try the supplied schoolboy as the next primary test candidate. Preserve his design. Only remodel fingers and the minimum adjoining hand geometry needed to attach them. Keep Aya paused. This task covers Blender work only. Leave the frontend, database, existing models and other sessions untouched.

Read [the project index](../README.md), [avatar direction](../avatars.md), [rig brief](../avatar-rig.md), [pilot](../avatar-pilot.md) and [inspection log](../logs/2026-12-18-08-schoolboy-model-neon-handoff.md). The earlier Habi and Aya sheets describe a different design. Owner preference for this character takes priority.

## Exact source and inspection findings

Work from the UGN.AI root on Windows with Blender 5.1. Use a copy of `resources/lowpoly_boy_model/source/Final_SchoolBoy.blend`. Never save over it. The older `resources/mesh_base_model/Low Poly Boy.fbx` is a different, faceless comparison rig. No live Blender connection is required.

- Read-only Blender inspection found Armature with 33 Mixamo bones, Body with 979 vertices, 28 vertex groups and an armature modifier. Face and Hair are separate meshes parented to mixamorig:Head. Preserve their transforms, original outfit, silhouette, skin colors, UVs, proportions and the two-frame source action.
- Each wrist has one HandIndex1 through HandIndex4 chain. Only 1 through 3 have matching groups. Inspect the actual hand loops and weights before cutting. Do not assume these groups isolate an index finger. Check the bind pose and armature transforms before mirroring.
- Body uses Material.001 referencing //colors_10.png. Face and Hair use Material.002 referencing a missing colors_10.psd one directory above the blend. Neither image is packed. Only `resources/lowpoly_boy_model/textures/colors_10.png` is supplied. Relink the PNG in the working copy. Test that palette against the face and hair UVs, inspect shader connections and compare the result with the intended design. The PSD match is unverified. Pack the working textures. If colors are uncertain, document them and continue independent rig work.

## Work through these checks

1. Save a baseline front, profile and hand close-up. Record rest transforms, topology, skin weights and visible defects. Use versioned checkpoints under `output/blender/schoolboy/`. Keep reproducible Blender Python in `tools/blender/`. Use background Blender with --disable-autoexec and --python-exit-code 1. Avoid replacing an open file with unsaved work.
2. Build four separate tapered fingers and an opposable thumb per hand in the existing low-poly style. Keep readable finger gaps, joint loops, staggered lengths and a clean palm connection. Preserve the wrist seam. Reuse valid geometry. Add three independently articulated segments per digit including the thumb base. Align local axes on both sides, normalize weights and remove obsolete hand influences only where replaced. Preserve the existing body skeleton and head attachments.
3. Exercise both hands separately. Test spread and closed fingers, fist, independent index and little finger extension, thumb contact with each fingertip, wrist rotation and palm reversal. Examine palm and back views for webbing, pinching, seams, accidental neighboring motion and flips. Save close-ups. These are rig exercises with no assigned FSL meaning.
4. Retarget the same private trials as [boy.py](../../tools/blender/boy.py) and [compare_boys.py](../../tools/blender/compare_boys.py). Read their code before running anything. Running those scripts overwrites earlier study outputs. Write a separate schoolboy build. Use `research/experiments/upper-smooth.json` locally. If missing, consult [upper body reconstruction](../logs/2026-12-17-07-upper-body-reconstruction.md) before rebuilding from authorized local data. No uploads.
5. Match 24 fps for comparison. THANK_YOU occupies frames 1-75 and HELLO 76-150 with a cut. HELLO has only L tracking. Rest the untracked arm and disclose the assumption. Use each 21-point hand in wrist, thumb, index, middle, ring, little order. Calibrate reach, palm basis and elbow direction for this skeleton. Use armature-space rest axes, maintain quaternion continuity and preserve source handedness. The old FBX offset moved HELLO too low. Recompute contacts for this model.
6. Check both arms across all 150 frames for target error, finger direction, wrist flips, clipping, mesh collapse, jitter and head intersections. Define the hand and face regions from this model. Inspect closest approaches visually. Zero intersections alone cannot establish correct contact. Compare the same frames, especially 20 and 95, against `output/blender/UGNAI-Boy-Comparison.blend`. Check small-screen finger readability, face visibility and intended location. Document tradeoffs and rerun affected checks after each fix.

## Handoff criteria

Deliver a self-contained `output/blender/schoolboy/UGNAI-Schoolboy.blend`, reproducible script, hand pose sheet, side-by-side trial previews and concise results. Reopen in a clean Blender process and verify packed assets, both hands, actions, playback and original appearance. Keep iterating on observed defects until checks pass or a specific blocker requires owner input. Never claim perfect signing. Timing and depth are estimates. Facial grammar and linguistic accuracy need separate Deaf FSL review. Keep all trials private and verify asset rights before sharing.

Follow root AGENTS.md. Start the implementation log with the command below. Record failures, fixes, checks, paths and remaining risks. Link later experiments to the closest entry. Avoid private data in logs.

```powershell
rtk proxy node docs/logs/new.mjs "Schoolboy finger rig" --from 2026-12-18-08-schoolboy-model-neon-handoff
```
