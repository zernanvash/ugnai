# Lightweight tracking diagnosis

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d](2026-12-18-19-build-fluid-from-scratch-habi-avatar-and-upgrade-perspective-z-d.md)

## Goal and changes

Owner reported tracking trouble and requested lightweight open-source options. Inspected logs 17-19 and the current motion lab. Added an investigation to the [workboard](../../WORKBOARD.md). No runtime changes. The exact webcam symptom remains unconfirmed.

## What worked

All five motion tests passed via node --test apps/web/tests/motion.test.mjs. Reproduce the depth issue from the repo root with Node 24 via node --input-type=module on stdin.

```js
import {normalizeClip} from './apps/web/lib/motion/normalize.ts';
function depth(height,width) {
 const pose=Array.from({length:17},()=>[.5,.5,0]);pose[11][0]=.65;pose[12][0]=.35;
 const h=Array.from({length:21},()=>[.5,.5,0]);h[9][1]-=90/height;h[5][0]-=width/2560;h[17][0]+=width/2560;
 return normalizeClip([{t:0,pose,leftHand:h,rightHand:null,face:null,confidence:{pose:1,left:1,right:0,face:0}}],{fps:30,mirrored:false,source:'webcam'}).frames[0].leftHand[0][1]
}
console.log(depth(720,75),depth(1280,75),depth(720,15))
```

## What failed

[normalize.ts](../../apps/web/lib/motion/normalize.ts) lines 187-215 combine differently normalized axes. Same 384 px shoulders and 90 by 75 px palm spans with fixed pose depth produced -211.32 at 1280x720 versus -89.79 at 1280x1280. Changing just projected palm width to 15 px at 720p produced -107.15. These are internal units. The latter simulates foreshortening, not a real rotation capture.

## Verification and next step

Recommended order for Neon. Measure before and after each change using identical private input, browser and device. Keep recording local.

1. In [MotionCaptureLab](../../apps/web/app/lab/motion-capture/MotionCaptureLab.tsx) lines 212-248, separate inference from rendering. Use [requestVideoFrameCallback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback), guard repeated media times, and fall back to currentTime checks. Record actual timestamps and play recordings by elapsed time. Profile face on/off. If blocking persists, use one worker with one frame in flight and drop stale frames.
2. Pass intrinsic video dimensions through webcam and upload. Preserve raw overlay coordinates. For distances use pixel deltas or width units (dy times height/width). Apply consistently to pose scale, wrist matching and palm depth. Recalibrate the 0.43 baseline on corrected data. Add aspect ratio and fixed-depth palm rotation tests. See [MediaPipe coordinates](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/web/components/containers/landmark.d.ts).
3. In [mediapipe.ts](../../apps/web/lib/motion/mediapipe.ts) test [worldLandmarks](https://ai.google.dev/edge/api/mediapipe/js/tasks-vision.handlandmarkerresult) for relative finger directions. Retain body anchors for global placement. Reduce optical influence on edge-on palms. Gate wrist assignment on per-wrist visibility and recent hand trajectories during crossings. Handedness confidence measures side classification.
4. Compare a timestamp-aware [One Euro JS filter](https://github.com/casiez/OneEuroFilter/blob/main/javascript/OneEuroFilter.js) (BSD-3-Clause) against the 12-frame live window. Use [MediaPipe smoothing](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/calculators/util/landmarks_smoothing_calculator_utils.cc) (Apache-2.0) as a scale reference. Reset on reacquisition. Preserve centered smoothing for offline comparison. Tune slow holds first and fast motion second per the [authors](https://gery.casiez.net/1euro/).
5. Compare raw overlay, normalized skeleton and rendered rig separately. Test holds, repeated fast finger transitions, crossing, occlusion, rotation, and chin/temple contact. Report duplicate frames, effective inference FPS, p95 processing time, hold jitter relative to shoulder width, depth drift, swaps, dropouts and peak timing error. Reject smoothing that hides finger transitions. No live benchmark yet.

## Follow-ups
- [2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades · Tracking accuracy and lightweight performance upgrades](2026-12-18-21-tracking-accuracy-and-lightweight-performance-upgrades.md)
