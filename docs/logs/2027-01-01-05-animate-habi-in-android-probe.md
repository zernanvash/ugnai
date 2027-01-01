# Animate Habi in Android probe

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-04-build-isolated-android-device-probe](2027-01-01-04-build-isolated-android-device-probe.md)

## Goal and changes

Added an opt-in synthetic arm exercise to apps/android-probe/index.html and updated its [instructions](../../apps/android-probe/README.md), workboard and log index. No FSL sign or camera data is included.

## What worked

Installed the signed update on the Android 14 SwiftShader emulator. Observed a 9097 ms cold start and 5143 ms page render timer. Screenshots confirmed rest, scrubbed mid-pose, looping playback and paused position after Home and return. The tests do not estimate physical device speed.

## What failed

System UI stalled and recovered. During speed selection Android killed the probe because the Google Play services font provider died. The device half-speed check is incomplete.

## Verification and next step

Signature verification passed separately after PowerShell treated build warnings as errors. Inspected the asset list and matched the packaged page byte for byte. A Node controlled-clock check of the inline player with stubbed rendering passed half speed, exact rest endpoints, replay, loop remainder, seek and pause.

## Follow-ups

Repeat on hardware before choosing an architecture. Camera lifecycle and approved sign playback remain open.
- [2027-01-01-06-reproduce-android-probe-and-audit-local-inventory · Reproduce Android probe and audit local inventory](2027-01-01-06-reproduce-android-probe-and-audit-local-inventory.md)
