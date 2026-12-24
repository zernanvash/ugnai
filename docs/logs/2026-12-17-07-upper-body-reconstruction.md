# Upper body reconstruction

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-17-06-hello-and-thank-you-motion-transfer](2026-12-17-06-hello-and-thank-you-motion-transfer.md)

## Goal and changes

Resumed on 2026-12-18 after [jitter reduction](2026-12-17-08-reduce-hand-replay-jitter.md).
Extend [preparation](../../research/scripts/prepare_hands.py), [rig replay](../../tools/blender/replay_hands.py)
and [preview](../../research/scripts/preview.html) with [upper-body proxies](../../tools/blender/upper_body.py).
Use the [previous replay commands](2026-12-17-06-hello-and-thank-you-motion-transfer.md),
appending `-- --upper` to Blender and `--upper` to build_preview.py. Open
research/visualizations/upper-compare.html privately. Python caches are ignored.

## What worked

Eight additional diagnostic bones per rig follow shoulders, arms, torso,
neck and head. Wrist positions use hand XY and estimated pose depth.
Smoothing and a two-link elbow solve keep segment lengths constant per clip
without changing the smoothed wrists. Raw mode retains tracking fluctuations.

## What failed

The first preparation failed on a shoulder array index. After fixing that,
Thank You showed a forearm length ranging from 346 to 505 rig units. Fixing
lengths moved elbows by a median of 16.7 and up to 146.7 units for that clip.
Hello's median and maximum were 24.3 and 77.4. Pose depth scale 0.4 is a
heuristic. The torso is inferred from shoulders, head tilt from ears and nose.
No facial expressions or inferred missing Hello hand. The bridge refused
connections, so Blender ran in the background. Model download was blocked.

## Verification and next step

Verified endpoints, fixed segment lengths in smoothed samples, and viewer
framing for all 75 frames of each clip on both rigs. Playwright passed
switching, stepping, playback and stop checks. Compare to matched, authorized
source video before interpreting reach, contacts or linguistic accuracy.

## Follow-ups
- [2026-12-18-01-presenter-concepts-and-neon-handoff · Presenter concepts and Neon handoff](2026-12-18-01-presenter-concepts-and-neon-handoff.md)
