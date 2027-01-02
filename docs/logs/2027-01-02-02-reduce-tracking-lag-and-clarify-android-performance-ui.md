# Reduce tracking lag and clarify Android performance UI

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-01-test-android-probe-on-infinix-x6731](2027-01-02-01-test-android-probe-on-infinix-x6731.md)

## Goal and changes

The owner confirmed dots followed fingers but lagged. [Android probe](../../apps/android-probe/README.md) index.html adopts the web palette, compact player controls, hand limit and engine selectors, a mirrored preview sized to the viewport and separate performance readings. practice.js keeps at most one bitmap in flight and samples the latest frame when the worker becomes idle. hands.js uses worker names for GPU or CPU and one or two hands. Automatic falls back to a fresh CPU worker. The default is a one-hand engineering test. Two hands remain selectable. No scoring or recording.

## What worked

On the same Infinix X6731, Android 14, WebView 159, previous CPU configuration with two-hand capacity averaged 4.4 FPS in a short session. Intermediate GPU build with two-hand capacity averaged 6.4 FPS over 372 results. Stop disconnected device 1. These are separate sessions with different workloads.

Final build launched in 489 ms. GPU one-hand session averaged 17.5 FPS with a detection in 1080 of 1085 processed frames. Sample windows measured 50 to 54 ms inference and 52 to 56 ms sampling to overlay submission. These exclude sensor and display delay. The center prompt appeared at the edge. App PSS was 334568 KB while active and 241996 KB after Home and resume. Camera service confirmed disconnect on Home and no automatic restart. Metrics and Stop fit the portrait viewport. No accuracy or leak conclusion.

## What failed

Initial worker URLs with fragments failed in offline WebView. Using the unchanged asset URL and passing settings via Worker.name restored inference. The test for asynchronous bitmap dispatch needed an event loop turn before its assertions. Two-hand performance still needs separate profiling.

## Verification and next step

python apps/android-probe/build.py verified v3. adb -s SERIAL install --no-incremental -r .cache/android/probe.apk succeeded. Use shell am start -W -S -n tech.ugnai.probe/.Probe, inspect app accessibility labels and shell dumpsys media.camera. node --test apps/android-probe/practice.test.mjs passed 6/6 including fallback, timing, duplicate suppression, newest-frame selection and disposal. See [A01](../../WORKBOARD.md) for the pending Chrome comparison and repeated phone tests.

## Follow-ups
- [2027-01-02-03-measure-two-hand-coverage-and-tracking-latency · Measure two hand coverage and tracking latency](2027-01-02-03-measure-two-hand-coverage-and-tracking-latency.md)
