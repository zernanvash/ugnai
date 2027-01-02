# Verify Habi rig and animation framing before packaging

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback](2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md)

## Goal and changes

[Player](../../apps/android-probe/player.js) and [build validation](../../apps/android-probe/check-rig.mjs) share the [rig setup](../../apps/android-probe/rig.js). Cache bone and morph lookups for baked playback. The [packager](../../apps/android-probe/prepare-player.mjs) rejects duplicate tracks and non-unit rotations, then checks approved assets against the actual GLB at source frame times and rest endpoints. The SDK build includes the shared helper.

## What worked

All 61 bones in full view and the selected hand joints in close-up stayed in frame across 25 synthetic samples, three views and eight rotations. A generated baked pose passed 96 views.

## What failed

A foreign bone name, zero and scaled rotations and duplicate tracks were rejected as intended. Projection cannot detect self-occlusion, skin artifacts or incorrect signing. Interpolated frames between samples are unchecked.

## Verification and next step

Run node --test apps/android-probe/*.test.mjs (26 passed) and python apps/android-probe/build.py. The approval list remains empty. Before adding a sign, obtain derivative distribution rights, document the variant and credit, secure educator and fidelity review and owner approval for the exact asset. Repeat playback and visual review on hardware.

## Follow-ups
