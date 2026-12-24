# Hello and Thank You motion transfer

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-17-04-inspect-downloaded-fsl-datasets](2026-12-17-04-inspect-downloaded-fsl-datasets.md) · [2026-12-17-01-blender-bridge-and-neutral-rig-test](2026-12-17-01-blender-bridge-and-neutral-rig-test.md)

## Goal and changes

Test motion transfer from two [credited transactional samples](../../research/ATTRIBUTION.md).
From the repository root with the neutral hand-study.blend present, run

```powershell
python research/scripts/prepare_hands.py
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/replay_hands.py
python research/scripts/build_preview.py
```

Open research/visualizations/compare.html locally. The generated bundle
includes motion data. Keep it and both output/blender files private.

## What worked

The [preprocessor](../../research/scripts/prepare_hands.py) used sorted sample
indices 36 (Hello, one tracked hand) and 6 (Thank You, two). Hypothesized
[pose wrists](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/python/solutions/pose.py)
matched their respective blocks more closely than the opposite wrist.
The [hand ordering](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/python/solutions/hands.py)
gave longer proximal than distal segments throughout. These tests support
the layout without proving handedness, augmentation history or capture rate.

[Blender replay](../../tools/blender/replay_hands.py) maps segment directions
onto fixed-length bones using parent-relative quaternions. The [viewer](../../research/scripts/preview.html)
uses evaluated mesh transforms. Both rigs passed the 0.1 degree direction
threshold across all 75 frames for each clip. This measures agreement with
the transformed input, not real-world accuracy.

## What failed

The second rig initially used Euler angles and palm axes were reversed.
After correcting both, scaling by the wrist-to-middle-tip chain improved
Thank You median tip error from 69.8 to 19.7 local rig units. Hello's median
was 12.5. Maximum offsets were 45.7 and 32.5 respectively. Minimum index-tip
spacing in Thank You was 45.1 in mapped data and 72.0 on the rig. Relative
wrist depth is unknown. Contact cannot be inferred. Neither rendition has
been reviewed for FSL accuracy.

## Verification and next step

Verified shared transforms after loading both scenes through the bridge.
The Playwright CLI was unavailable. Cached Playwright and Chromium passed
offline switching, play/pause and stepping checks. Both screenshots were
inspected. The default 24 fps is illustrative. Next calibrate proportions
and compare wrist depth, contact and orientation against authorized video.

## Follow-ups
- [2026-12-17-07-upper-body-reconstruction · Upper body reconstruction](2026-12-17-07-upper-body-reconstruction.md)
- [2026-12-17-08-reduce-hand-replay-jitter · Reduce hand replay jitter](2026-12-17-08-reduce-hand-replay-jitter.md)
