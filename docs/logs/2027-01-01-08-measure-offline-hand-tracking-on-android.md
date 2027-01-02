# Measure offline hand tracking on Android

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-07-gate-front-camera-in-android-practice](2027-01-01-07-gate-front-camera-in-android-practice.md)

## Goal and changes

Continue A01 with [the Android probe](../../apps/android-probe/README.md). build.py stages only explicit assets in a fresh directory. Probe.java serves WASM. hands.js runs a two-hand CPU model with one transferred bitmap at a time. practice.js skips repeated timestamps and caps scheduling at 12.5 Hz. Stop terminates the worker, clears the overlay and releases the stream. index.html mirrors the video and overlay together and separates diagnostics. No pose model needed for hand framing. No recognition, private motion or real sign demonstration. Updated [workboard](../../WORKBOARD.md) and [plan](../development-plan.md).

## What worked

Android 14 x86_64 Test AVD, SwiftShader, Vulkan off, 390 x 844, WebView 113.0.5672.136, synthetic front sensor. Google Play services temporarily disabled after font provider crashes, restored to default and verified enabled before shutdown. Camera permission revoked after tests.

- python apps/android-probe/build.py verified v3. APK 10921506 bytes vs 631780 baseline. aapt dump permissions showed CAMERA only. Python zipfile inspection confirmed just Habi, Three, hand model, runtime, notices and probe resources.
- adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk and shell am start -W -S -n tech.ugnai.probe/.Probe succeeded. Two process-cold launches 4278 and 1841 ms. Separate page first renders 8827 and 5085 ms including GLB loads 389 and 157 ms. Sampled 14.1 to 22.0 animation FPS. These timers overlap.
- Hello and Kumusta matched. Kumustax missed. Verified rotated scrub pose, half-speed mid-play and Replay, looping then paused after Home. No precision timing claim.
- Granted camera to playback 1014 ms, worker/model 7300 ms. Mirrored 480 x 640 source. At 17 and 33 frames effective throughput 0.8 and 1.1 FPS, last inference 867 and 621 ms. No hands in 33 synthetic frames. Show-a-hand prompt visible. App process PSS via dumpsys meminfo tech.ugnai.probe 75256 KB during practice and 79486 KB shortly after Stop. Separate run 72217 KB after leaving during startup. Renderer excluded. Insufficient for leak conclusions.
- Deny showed retry and settings guidance. Retry granted. adb shell dumpsys media.camera confirmed disconnect on Stop, Home and Back during startup. Resume stayed off. Returned to Habi.
- node --test apps/android-probe/practice.test.mjs passed 5/5 with mocked streams, landmark coordinates, edge hints, stale callbacks and duplicate frames. From apps/web, node scripts/verify-v3-freeze.mjs passed with zero mismatches. The exploratory baseline remains frozen.

## What failed

Software inference too slow for smooth feedback. MediaPipe logged a normalized rectangle projection warning. The emulator cannot establish real landmark alignment or stability. No signer or physical phone test, release clearance or architecture decision. Handedness confidence is not tracking accuracy.

## Verification and next step

Follow the linked phone checklist with the same fixture and a Chrome comparison. Measure ten start/stop cycles including renderer memory. If the phone also struggles, compare native hand inference before committing to a stack.

## Follow-ups
- [2027-01-02-01-test-android-probe-on-infinix-x6731 · Test Android probe on Infinix X6731](2027-01-02-01-test-android-probe-on-infinix-x6731.md)
