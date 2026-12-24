# Isolate Habi rest pose between gallery signs

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-26-correct-habi-finger-skinning](2026-12-20-26-correct-habi-finger-skinning.md)

## Goal and changes

Investigated a gallery switching defect. Under apps/web, lib/motion/deterministicPoseClip.ts captures the original rig in a factory. app/lab/sign-library/SignLibraryGallery.tsx uses fresh clones for initial and subsequent solves and clears the factory on disposal. Added a two-rig regression test in tests/deterministic-playback.test.mjs.

## What worked

Playwright compared SEE YOU TOMORROW frame 50 on v2 with and without switching through CARD frame 17. After repair every rendered pixel below the 55-pixel telemetry strip matched. The idle hand returned to neutral.

## What failed

The selected source lacks left hand landmarks throughout. Cloning the displayed avatar as the next rest pose preserved the previous clip's finger curl and affected active joints. Previous single-clip checks used clean skeletons and missed this.

## Verification and next step

npm test passed 63 with PostgreSQL skipped. TypeScript passed. Reload any gallery tab open before the fix. Source clips and meshes unchanged.

## Follow-ups

Include sign switching in future gallery checks.
- [2026-12-21-01-ease-habi-playback-through-neutral-rest · Ease Habi playback through neutral rest](2026-12-21-01-ease-habi-playback-through-neutral-rest.md)
