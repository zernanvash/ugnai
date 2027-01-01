# Reproduce Android probe and audit local inventory

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-05-animate-habi-in-android-probe](2027-01-01-05-animate-habi-in-android-probe.md)

## Goal and changes

Preserve the existing [Android probe](../../apps/android-probe/README.md), D10 and its workboard before adding camera support. Reviewed the five previously untracked probe files. No web changes included.

## What worked

Python 3.13.5, Java 24.0.2, Node 24.13 and SDK 35 with tools 36.0.0. python apps/android-probe/build.py verified one v3 signer, 631780 bytes. Android 14 Test AVD on 5580 with SwiftShader, Vulkan off and emulated front camera installed via adb install --no-incremental -r .cache/android/probe.apk. Habi appeared at 11323 ms page time. App process PSS sample 68046 KB.

## What failed

Early install before package service failed. After retry, am start -W -S -n tech.ugnai.probe/.Probe timed out at 14796 ms. System UI stalled. Wait restored the page. No phone attached.

## Verification and next step

node apps/web/scripts/dictionary-inventory.mjs counted 53 concepts. Private manifest entries with selectedSample total 131, alternateSamples lengths total 456 (587 combined), candidateSamples lengths total 2811. These counts establish neither evaluation nor clearance. Recheck playback and camera on hardware.

## Follow-ups
- [2027-01-01-07-gate-front-camera-in-android-practice · Gate front camera in Android practice](2027-01-01-07-gate-front-camera-in-android-practice.md)
