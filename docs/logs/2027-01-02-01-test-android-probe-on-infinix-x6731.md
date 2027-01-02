# Test Android probe on Infinix X6731

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-01-08-measure-offline-hand-tracking-on-android](2027-01-01-08-measure-offline-hand-tracking-on-android.md)

## Goal and changes

Test the unchanged [Android probe](../../apps/android-probe/README.md) at 7721021 on an Infinix X6731, Android 14, WebView 159.0.8154.107. Updated [A01](../../WORKBOARD.md) and the [release plan](../development-plan.md). No personal images, identifiers or hand coordinates collected.

## What worked

- Fresh install of the 10921506-byte v3-signed debug APK succeeded. CAMERA was the only declared permission and was off after install. Android reported 544 ms process-cold launch. The accessible UI showed hello, Hello / Kumusta, Replay and a Habi load of 61 ms with a single playback sample of 120.6 animation callbacks/s. This measures callback cadence, not displayed frames.
- Owner started the camera. Front sensor 1 connected. The page reported 1803 ms from Start to preview including any permission delay, 561 ms worker/model initialization, 480 x 640. At 22 frames, no hand detected, 5.5 FPS and 96 ms last inference. At 84 frames, Hands in view, 4.4 FPS and 120 ms last inference. All 62 intervening frames had a detection. These are observations of one session, not accuracy measurements or sign assessment.
- App process PSS samples 245407 KB during reference use and 257615 KB during tracking. Excludes separate renderer processes. No leak conclusion.

## What failed

ADB disconnected during tracking. Camera release and alignment require separate confirmation. Tracking at 4.4 FPS warrants profiling before a delivery decision.

## Verification and next step

Run apksigner verify --verbose and aapt dump permissions against .cache/android/probe.apk. Use adb -s SERIAL install --no-incremental .cache/android/probe.apk on a clean device, then shell am start -W -S -n tech.ugnai.probe/.Probe. Read only the probe's accessibility labels and aggregate diagnostics. Compare shell dumpsys meminfo tech.ugnai.probe and shell dumpsys media.camera across retries. node --test apps/android-probe/practice.test.mjs passed 5/5. Complete the phone checklist and compare Chrome with the same inputs. Keep A01 open.

## Follow-ups
- [2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui · Reduce tracking lag and clarify Android performance UI](2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui.md)
