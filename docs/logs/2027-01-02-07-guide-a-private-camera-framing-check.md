# Guide a private camera framing check

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android](2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md)

## Goal and changes

Exercise [A06](../../WORKBOARD.md) without implying linguistic assessment. [Android probe](../../apps/android-probe/README.md) index.html and practice.js add an unchecked framing option and a progress bar. Selected hand count, 21 finite image positions per hand, a 6% margin and two seconds of video timestamps are required. Over 500 ms between samples or from sampling to the result resets the hold. Stop, Back, failed tracking and completion release the camera. Retry starts a new attempt. Free preview remains available. These parameters are engineering defaults pending phone evaluation. No sign data, recordings or recognition scores.

## What worked

python apps/android-probe/build.py verified a 10929827-byte v3 debug APK. On Android 14 Test AVD emulator-5580 with CPU and synthetic front video, enabled the check manually and tapped Start Camera. The session reported 0/124 detections at 2.5 FPS, 384 ms inference and 393 ms sample-to-overlay average. No false completion. adb -s emulator-5580 shell dumpsys media.camera confirmed disconnect on Stop and after Retry then Android Back.

## What failed

The emulator has no real hands. Completion, missing hands, boundaries, invalid points and delays therefore used simulated worker output. The first completion regression test failed against continuous preview and passed after adding the hold and release. Full sign practice remains gated on A02/A05 per the [plan](../development-plan.md).

## Verification and next step

node --test apps/android-probe/*.test.mjs passed 14/14 including automatic stop, unavailable tracking, free preview, timing and navigation. Test real framing and comprehension when phone testing resumes. Keep live scoring disabled.

## Follow-ups
- [2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback · Inspect Habi hands and guard per-word playback](2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md)
- [2027-01-02-10-clarify-accessible-framing-and-retry-guidance · Clarify accessible framing and retry guidance](2027-01-02-10-clarify-accessible-framing-and-retry-guidance.md)
