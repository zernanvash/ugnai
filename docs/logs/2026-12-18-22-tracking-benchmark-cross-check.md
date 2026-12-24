# Tracking benchmark cross-check

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades](2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades.md)

## Goal and changes

Cross-check the reported synthetic tracking gains. Added a follow-up to the [workboard](../../WORKBOARD.md). No runtime edits.

## What worked

Re-ran node apps/web/scripts/benchmark-motion.mjs and node --test apps/web/tests/motion.test.mjs. All eight tests passed. Reproduced zero aspect drift, zero swaps on the scripted crossing, 0.736% hold jitter and 69.9% pulse retention. Filter p95 was 0.56 ms versus 1.851 ms on this run. Excludes MediaPipe and rendering.

## What failed

The original width probe keeps landmark 5 at wrist height. The 90 px wrist-to-middle distance always wins the max in normalize.ts. Using index and pinky heights from makeHandAt and holding wrist position and pose Z fixed produced these internal wrist depths.

| Projected length / width (px) | Depth |
| --- | --- |
| 90 / 75 | -221.80 |
| 90 / 15 | -212.97 |
| 45 / 75 | -118.38 |

## Verification and next step

Run from the root with node --input-type=module on stdin. These synthetic projections isolate the depth heuristic. They do not establish webcam accuracy.

```js
import {normalizeClip} from './apps/web/lib/motion/normalize.ts';
for(const [length,width] of [[90,75],[90,15],[45,75]]){
 const pose=Array.from({length:17},()=>[.5,.5,0]); pose[11][0]=.65;pose[12][0]=.35;
 const h=Array.from({length:21},()=>[.5,.5,0]);
 h[9][1]-=length/720;h[5]=[.5-width/2560,.5-.92*length/720,0];h[17]=[.5+width/2560,.5-.85*length/720,0];
 const meta={videoWidth:1280,videoHeight:720,fps:30,mirrored:false,source:'webcam'};
 console.log(length,width,normalizeClip([{...meta,t:0,pose,leftHand:h,rightHand:null,face:null,confidence:{pose:1,left:1,right:0,face:0}}],meta).frames[0].leftHand[0][1]);
}
```

Test pitch and yaw independently with a stationary wrist, then real forward reach. Compare pose and hand world orientation with optical scale. Avoid suppressing genuine depth changes. Keep recognition paused pending live review.

## Follow-ups
- [2026-12-18-23-forward-reach-and-pointing-diagnosis · Forward reach and pointing diagnosis](2026-12-18-23-forward-reach-and-pointing-diagnosis.md)
