# Single frame dropout diagnosis

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl](2026-12-18-24-fix-forward-reaching-pitch-depth-elbow-occlusion-and-finger-curl.md)

## Goal and changes

Owner confirmed forward reach improved and reported intermittent flicker. Added a controlled reproduction to the [workboard](../../WORKBOARD.md). No runtime change.

## What worked

Loaded Habi via [the pointing diagnostic](../../apps/web/scripts/diagnose-forward-point.mjs). In a temporary copy beside the original, replace its final scenario loop with this probe and run with Node 24.

```js
for(const k of [0,3,4]){
const root=loadHabiSkeleton(), rig=new SchoolboyRetargeter(root), norm=new LiveNormalizer(), filter=new OneEuroMotionFilter();
for(let i=0;i<17;i++){
 const raw=synthHandScenario(scenarios[k][1]);raw.t=i/30;
 if(i===15){raw.leftHand=raw.leftHandWorld=null; raw.confidence.left=0}
 rig.applyFrame(filter.filter(norm.normalize(raw,false)),false);
 if(i>=14)console.log(k,i,JSON.stringify(measureRenderedRig(root,'Left')))
}}
```

## What failed

With stationary full reach (k=3), wrist Z went 0.495 -> 0.253 -> 0.431 m, extension 99.6 -> 80.3 -> 96.5 percent and elbow flexion 10.3 -> 73.3 -> 30.4 degrees. The [held-hand branch](../../apps/web/lib/motion/retargetThree.ts) replaces fused wrist depth with absolute pose wrist depth during dropout. The original diagnostic only measures settled poses.

## Verification and next step

Control run kept the filtered pose and changed only pose[15][1] on frame 15 to the previous filtered leftHand[0][1] immediately before applyFrame. All three frames measured 0.495 m and 10.3 degrees. This demonstrates a synthetic failure mode. Live attribution remains open.

Neon should add a regression test first. Bridge short gaps using cached fused depth and reliable relative pose displacement, then expire gracefully. Do not freeze prolonged losses. Reset history across streams, mirror changes and seeks. Check both sides, one to three dropped frames, moving reacquisition, intentional lowering, no pose, full reach and deliberate curl. Record worst single-frame displacement, alongside final values.

## Follow-ups
- [2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an · Eliminate short hand dropout flicker with temporal continuity and graceful expiry](2026-12-18-26-eliminate-short-hand-dropout-flicker-with-temporal-continuity-an.md)
