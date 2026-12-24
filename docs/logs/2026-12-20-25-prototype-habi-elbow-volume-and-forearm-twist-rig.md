# Prototype Habi elbow volume and forearm twist rig

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d](2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d.md)

## Goal and changes

Owner requested a polished armature prototype. Preserved the original Habi and added four sibling deform bones with local half-rotation constraints and new weights on eight rings per arm. Blender source is output/blender/habi/UGNAI-Habi-v2.blend (ignored local output). Export is apps/web/public/lab/UGNAI-Habi-v2.glb. No motion data embedded. The gallery selects it at /lab/sign-library?rig=v2. The default rig is unchanged.

Rebuild with Blender 5.1 from the repository root using the original file. This replaces the generated prototype.

~~~powershell
& 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe' --background --factory-startup --disable-autoexec output/blender/habi/UGNAI-Habi.blend --python-exit-code 1 --python tools/blender/habi_arm_v2.py
~~~

## What worked

Both elbow rings retained 94%, 90% and 86% of rest area at 90, 120 and 145 degrees versus 72%, 53% and 35%. At 58 degrees of roll the mid-forearm section retained 97% versus 92%. These controlled area tests measure skin collapse, not signing accuracy or full limb volume. Asset increase 1,172 bytes. Playwright loaded the v2 GLB and sampled MARCH frames 33, 34 and 37.

## What failed

MCP timed out. Used isolated background Blender. Corrected ring matching to armature space and set quaternion rotation mode explicitly before measuring. The first Three.js test failed because GLB omits Blender constraints. Added matching local slerp after solving the original joints in lib/motion/retargetThree.ts and normalized test quaternions. No changes to the active Blender scene.

## Verification and next step

In apps/web, tests/retarget-continuity.test.mjs checks both helpers and hand/index positions within 0.1 mm in three synthetic poses. npm test passed 62, one PostgreSQL skip. npm run check passed. Run node scripts/diagnose-motion-repair.mjs --repaired --rig-v2 --out ../../.cache/rig-v2.json. Compared with the prior 131-clip report, all core and finger peaks matched, no nonfinite transforms and no seek error above 0.1 degrees on the existing measured bones. Gallery integration is in app/lab/sign-library/SignLibraryGallery.tsx.

## Follow-ups

Review sleeve creasing and possible inner elbow overlap at deep bends before adopting the prototype. External GLB viewers require equivalent helper rotation logic when animating the original bones.
- [2026-12-20-26-correct-habi-finger-skinning · Correct Habi finger skinning](2026-12-20-26-correct-habi-finger-skinning.md)
