# Build isolated Android device probe

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance](2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance.md)

## Goal and changes

Added an [offline Android probe](../../apps/android-probe/README.md) for A01. AndroidManifest.xml and Probe.java host bundled assets. index.html exercises one bilingual fixture and a static Habi mesh. build.py packages the original model and Three.js dependencies with their license. Updated workboard and log index.

## What worked

Debug signature v3 verified. Inspected archive contents. No Internet or camera permissions or private motion. Installed and launched on an isolated Android 14 x86_64 emulator with SwiftShader, Vulkan disabled, WebView 113.0.5672.136 and 390 x 844 override. Android reported 11217 ms cold launch. The page reported 5524 ms to issue the first render. These timings overlap and cannot predict phone performance.

## What failed

Default GPU initialization failed. Corrected missing keytool lookup and ZIP alignment warnings. System UI became unresponsive during interaction testing. No physical phone attached.

## Verification and next step

After dismissing the system dialog, screenshots confirmed full Habi rotation to a three-quarter view and Kumusta input with Hello / Kumusta displayed. English and negative lookups remain unchecked. Keep A01 open for hardware verification, permitted animation playback and camera lifecycle checks.

## Follow-ups

Compare with Chrome before choosing the delivery architecture.
- [2027-01-01-05-animate-habi-in-android-probe · Animate Habi in Android probe](2027-01-01-05-animate-habi-in-android-probe.md)
