# Reduce hand replay jitter

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-17-06-hello-and-thank-you-motion-transfer](2026-12-17-06-hello-and-thank-you-motion-transfer.md)

## Goal and changes

Investigated visible shaking. Added centered seven-sample filtering to
[preparation](../../research/scripts/prepare_hands.py), separate output to
[retargeting](../../tools/blender/replay_hands.py), and interpolated playback
with a raw comparison in the [viewer](../../research/scripts/preview.html).

## What worked

RMS second differences of mesh origin coordinates across both rigs fell
from 11.60 to 4.84 for Hello and 9.87 to 4.01 for Thank You, in rig units
per sample squared. Static and interior linear synthetic tests passed.

## What failed

Raw clips jump at the loop boundary. Stop the browser at frame 75.
Blender can still loop. Filtering also reduces genuine motion. Hello's
horizontal wrist range decreased from 82 to 76. No linguistic sign-off.

## Verification and next step

Regenerated both smooth files and loaded them via Blender bridge. Cached
Playwright verified raw switching at the same frame, stepping and stopping
on frame 75. Compare against unfiltered motion before using for instruction.

## Follow-ups
