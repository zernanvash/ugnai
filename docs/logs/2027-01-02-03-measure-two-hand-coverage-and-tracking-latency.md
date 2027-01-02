# Measure two hand coverage and tracking latency

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui](2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui.md)

## Goal and changes

Separate one-hand and simultaneous two-hand detections in [the Android probe](../../apps/android-probe/README.md). practice.js now counts completed results by hand count, guides the second hand into frame and computes final FPS, inference and overlay averages through the last result on Stop. index.html explains the change. No frames or landmark histories are stored.

## What worked

The preceding build on Infinix X6731 showed GPU 2H 6.7 FPS at frame 22, 21 with at least one hand, with a window of 108 ms inference and 110 ms overlay. The camera disconnected after 49 seconds. The previous one-hand session showed 13.5 FPS over 1160 results. These measurements are from different sessions.

## What failed

The old counter could not establish simultaneous detection. The accessibility query timed out and USB disconnected before the final two-hand average was available. Owner switched to remote development. No further phone testing required for this iteration.

## Verification and next step

node --test apps/android-probe/practice.test.mjs first reproduced a misleading Hands in view message with one hand in two-hand mode. All 7 tests passed after the change, including synthetic counts 0, 1, 2, 2 over 400 ms yielding 2/4 both hands, 10 FPS, 80 ms inference and 100 ms overlay. Physical performance remains open on [A01](../../WORKBOARD.md).

## Follow-ups
- [2027-01-02-04-run-remote-android-checks-on-isolated-emulator · Run remote Android checks on isolated emulator](2027-01-02-04-run-remote-android-checks-on-isolated-emulator.md)
