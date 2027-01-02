# Run remote Android checks on isolated emulator

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-03-measure-two-hand-coverage-and-tracking-latency](2027-01-02-03-measure-two-hand-coverage-and-tracking-latency.md)

## Goal and changes

Owner requested emulator-only work while remote. [Probe.java](../../apps/android-probe/Probe.java) selects CPU on ranchu hardware at local page load. Other hardware retains the GPU-first profile. [Remote instructions](../../apps/android-probe/README.md#remote-development-on-the-test-avd) document the headless Android 14 Test AVD on emulator-5580. No webcam or physical phone required.

## What worked

python apps/android-probe/build.py passed v3 signature verification. Installed with adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk. The 2048 MB CPU run reported 7317 ms cold launch via shell am start -W -S -n tech.ugnai.probe/.Probe, 13148 ms page render and 612 ms Habi load. Verified Two hands and CPU comparison. Preview opened in 2906 ms and worker/model took 45569 ms. Final 53 synthetic frames averaged 1.3 FPS, 720 ms inference and 790 ms overlay. All 53 correctly showed no detected hands on the synthetic scene. Stop, Retry, Home during startup and manual return verified through shell dumpsys media.camera and the visible camera-off state. Left emulator running with camera off.

## What failed

System UI stalled on boot and recovered after Wait. The first 3072 MB SwiftShader run exited during GPU testing with a missing ColorBuffer error. CPU run reported Google Play services disabled on this AVD. This environment is useful for UI and lifecycle testing only. No physical two-hand performance inference.

## Verification and next step

node --test apps/android-probe/practice.test.mjs passed 7/7. Use the emulator while remote, keep [A01](../../WORKBOARD.md) hardware comparisons open and use simulated landmarks to test hand-count behavior.

## Follow-ups
- [2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator · Test versioned offline dictionary on Android emulator](2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator.md)
