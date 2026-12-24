# Forward reach and pointing diagnosis

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-22-tracking-benchmark-cross-check](2026-12-18-22-tracking-benchmark-cross-check.md)

## Goal and changes

Investigate forward reach and pointing in the local motion lab. Added reproduction guidance to the [workboard](../../WORKBOARD.md). No runtime or asset changes.

## What worked

Open palms and upright pointing broadly followed the input in sampled views. Use them as controls.

## What failed

Forward pointing showed inconsistent elbow placement and apparent index curl. The pose overlay also shifted while the hand obscured the arm. A 2D overlay cannot establish metric joint angles or isolate the failing stage.

## Verification and next step

Reviewed sampled frames locally and inspected [normalization](../../apps/web/lib/motion/normalize.ts) and [arm solving](../../apps/web/lib/motion/retargetThree.ts). Reproduce with a stationary wrist tilt, then an actual forward reach, then a forward point held while the elbow disappears behind the hand. Compare the raw world index angles at landmarks 5-8 with filtered and final rig angles. Plot wrist depth, elbow visibility, projected pole magnitude and solved extension. Use local transient diagnostics only.

Check visibility gating and last reliable bend direction before normalizing a nearly axial pole. Test the 96% reach cap separately from optical depth. For equal segments it implies at least about 32.5 degrees of flexion. Do not force all pointing fingers straight. Include deliberate curls and retraction as controls. No live replay or fix verified.

## Follow-ups
- [2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl · Fix forward-reaching, pitch depth, elbow occlusion, and finger curl accuracy](2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl.md)
