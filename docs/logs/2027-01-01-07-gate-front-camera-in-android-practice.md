# Gate front camera in Android practice

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-06-reproduce-android-probe-and-audit-local-inventory](2027-01-01-06-reproduce-android-probe-and-audit-local-inventory.md)

## Goal and changes

[Probe](../../apps/android-probe/README.md) manifest, Probe.java, index.html, practice.js and build.py add optional front video only, exact bundled origin and resource checks, Android permission handling and session cancellation. No audio, networking or frame storage.

## What worked

python apps/android-probe/build.py verified v3, 635940 bytes. adb install --no-incremental -r .cache/android/probe.apk succeeded. Android 14 Test AVD, emulated front camera, adb shell dumpsys media.camera showed device 1 connect, disconnect on Home, off on resume, second connect on Retry and disconnect on Stop. Back returned to Habi. node --test apps/android-probe/practice.test.mjs passed 4/4 including late streams and denied access.

## What failed

Permission dialog hid WebView, initially showing a generic stopped message on denial. Restrict visibility handling to attached streams and cancel pending requests on Activity stop. Google Play services font provider death killed the app. Temporarily disabled com.google.android.gms on the isolated Test AVD for retesting. Cold launch 3453 ms and first draw 9054 ms with it disabled, not comparable to normal devices.

## Verification and next step

Recheck denial on the integrated build, then physical rotation, mirroring, privacy controls and lifecycle. No learner scoring.

## Follow-ups
- [2027-01-01-08-measure-offline-hand-tracking-on-android · Measure offline hand tracking on Android](2027-01-01-08-measure-offline-hand-tracking-on-android.md)
