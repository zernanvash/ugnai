# Duplicate hand and contact review

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges](2026-12-18-28-implement-anatomically-constrained-ik-with-signed-finger-hinges.md)

## Goal and changes

Review residual motion issues after constrained IK. Added a [workboard task](../../WORKBOARD.md). No app edits or saved recordings.

## What worked

The open palm and raised arm generally followed the source. Reviewed local samples and verified that the overlay colors represent assigned hands in [the lab](../../apps/web/app/lab/motion-capture/MotionCaptureLab.tsx).

## What failed

A resting arm briefly lifted as both hand overlays appeared on one raised fist. [HandIdentityTracker](../../apps/web/lib/motion/handTracker.ts) always fills both slots from two detections. A second issue is hand location relative to the mouth and ear. The screen alone cannot establish the exact raw inputs or 3D contact.

## Verification and next step

Run this synthetic sequence from the repository root with node --input-type=module on stdin. Output active hand counts were 1, 2, 1 for both mirror settings. Expected 1, 1, 1 for this duplicate fixture.

```js
import {HandIdentityTracker} from './apps/web/lib/motion/handTracker.ts';
const pose=Array.from({length:17},()=>[.5,.5,0]);
pose[15]=[.74,.32,0]; pose[16]=[.21,.96,0];
const make=x=>({pts:Array.from({length:21},(_,i)=>[x+.012*(i%4),.32-.015*i,0]),score:.96,rawLabel:"Left"});
for(const mirror of [false,true]){
 const tracker=new HandIdentityTracker();
 for(const hands of [[make(.74)],[make(.74),make(.742)],[make(.74)]]){
 const a=tracker.assign(hands,pose,null,.75,trackerTime(),mirror);
 console.log(mirror,a.leftHand?.[0][0],a.rightHand?.[0][0]);
 }
}
function trackerTime(){return (trackerTime.i=(trackerTime.i??0)+1)/30}
```

Allow unmatched candidates before updating track history. Combine palm-relative landmark similarity, reliable pose wrist evidence and track continuity. Never reject on proximity or matching labels alone. Test genuine two-hand contact, crossing, occlusion and fast entry in both mirror modes. Then compare fingertip positions relative to mouth, ear and brow during head turns. Keep prior IK and dropout controls.

## Follow-ups
- [2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac · Suppress phantom duplicate hands and refine face-relative contact accuracy](2026-12-18-30-suppress-phantom-duplicate-hands-and-refine-face-relative-contac.md)
