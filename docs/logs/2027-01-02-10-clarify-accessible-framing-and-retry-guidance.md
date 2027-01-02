# Clarify accessible framing and retry guidance

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-07-guide-a-private-camera-framing-check](2027-01-02-07-guide-a-private-camera-framing-check.md)

## Goal and changes

In [camera practice](../../apps/android-probe/README.md), practice.js now gives inward directions based on the mirrored preview, distinguishes missing one and two hands, announces the halfway point and returns focus to retry. index.html describes the framing option and preview and associates status with the retry control. Updated practice.test.mjs and [A06](../../WORKBOARD.md). No scoring.

## What worked

node --test apps/android-probe/*.test.mjs passed 21/21 including all four mirrored directions, lost hands and the halfway cue. The synthetic camera showed the one-hand prompt, 0 detections across 51 frames, 2.0 FPS, 485 ms inference and 496 ms overlay. Stop displayed the session summary. adb -s emulator-5580 shell dumpsys media.camera confirmed release.

## What failed

A synthetic sensor cannot test actual fingers, end-user comprehension or TalkBack audio. No device or recognition evaluation performed.

## Verification and next step

Use the [emulator walkthrough](2027-01-02-09-automate-emulator-guest-and-habi-regression-checks.md) and keep real signer and accessibility checks pending in the [plan](../development-plan.md).

## Follow-ups
- [2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator · Profile repeat camera sessions on the synthetic emulator](2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator.md)
