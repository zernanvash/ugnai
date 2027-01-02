# Inspect Habi hands and guard per-word playback

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-07-guide-a-private-camera-framing-check](2027-01-02-07-guide-a-private-camera-framing-check.md) · [2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance](2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance.md)

## Goal and changes

Advance [A05](../../WORKBOARD.md) with the existing rig. The [probe](../../apps/android-probe/README.md) now uses 0.3.0-dev (3). player.js separates the lazy renderer from index.html. build.py and prepare-player.mjs use Node 24 to strip types from the existing web hand guide and deterministic pose sampler. The camera follows the selected hand with optional joint markers. Full view restores the frontal camera. Restart and 100 ms steps pause for inspection.

dictionary.js uses concept identity, never label matching. approved.json is empty. The packaging check requires explicit internal rights and review records, a content digest, identity and pose dimensions. It cannot establish legal or linguistic approval. The build only projects baked pose fields and displays credit and variant. A missing approved file cannot silently switch to synthetic playback.

## What worked

python apps/android-probe/build.py produced a v3-signed 10938228-byte debug APK. adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk succeeded. Hand views, joints, rotation, stepping from 1.25 s to 1.35 s, replay and full view checked on Android 14 Test AVD. ZIP inspection confirmed 53 entries without demos, zero pose files, and both shared playback modules. aapt dump permissions showed CAMERA only.

## What failed

No approved sign exists to test. Generated poses tested packaging, rest transitions and rejection of missing approval fields, altered bytes and malformed timelines. No private research motion used. Existing Java deprecation and Node type-stripping warnings remain.

## Verification and next step

node --test apps/android-probe/*.test.mjs passed 21/21 across the combined iteration. Test a real cleared pose only after [A02 clearance](2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance.md), including rig, face and hand framing checks. No delivery architecture decision.

## Follow-ups
- [2027-01-02-09-automate-emulator-guest-and-habi-regression-checks · Automate emulator guest and Habi regression checks](2027-01-02-09-automate-emulator-guest-and-habi-regression-checks.md)
- [2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging · Verify Habi rig and animation framing before packaging](2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging.md)
