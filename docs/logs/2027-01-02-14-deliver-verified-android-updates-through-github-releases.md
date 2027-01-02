# Deliver verified Android updates through GitHub Releases

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator](2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator.md)

## Goal and changes

The owner authorized public synthetic engineering releases under [D11](../decisions.md#d11).
The [workflow](../../.github/workflows/android-preview.yml) tests Android inputs on
main and publishes monotonically numbered GitHub releases. The [build](../../apps/android-probe/build.py)
keeps the offline probe separate and rejects an internal motion allowlist for
public previews. Only the preview adds network and installer permissions.
[Probe](../../apps/android-probe/Probe.java) starts the [updater](../../apps/android-probe/Updates.java)
and handles the [dictionary link](../../apps/android-probe/index.html). A
[private provider](../../apps/android-probe/UpdateFile.java) grants temporary
read access to the Android installer. See [release operations](../../apps/android-probe/README.md#public-engineering-preview).

## What worked

[Run 1](https://github.com/zernanvash/ugnai/actions/runs/53284079584) built
revision 1c041cf and published [501](https://github.com/zernanvash/ugnai/releases/tag/android-501).
The public 10954675-byte APK matched GitHub SHA-256
7bd1d0cee9a44bacc11c4fd7576519e911528a72d14b9507b91866aee5852877.
Inspected the ZIP for 53 samples, zero demos and no recording files.
The dedicated signing key has a local Windows current-user encrypted backup
and GitHub Actions secrets. Preserve a separate protected recovery copy.

Android 14 Test offered 501 on manual and launch checks. Later deferred the offer.
Download verified the APK. Settings granted source permission. The Android
installer completed 500 to 501, keeping firstInstallTime 18:21:07 and changing
lastUpdateTime to 18:24:34. The original offline probe remains installed.

## What failed

One early launch did not show the offer. Retrying manually and relaunching
both worked. The first regression run started while Android's install-success
dialog was still open. Open the app before running UI automation. The anonymous
GitHub API can rate-limit checks. Offline use remains available. No background
push service or unattended installation. No Infinix verification this session.

## Verification and next step

Run node --test apps/android-probe/*.test.mjs (26 passed), python apps/android-probe/build.py --preview-code 500
and sign the baseline with the preview identity in a controlled environment.
Use the [release procedure](../../apps/android-probe/README.md#release-procedure) to
publish a higher code. Confirm with adb -s emulator-5580 shell dumpsys package tech.ugnai.preview.
For this run the smoke script was redirected in memory to tech.ugnai.preview
and activity tech.ugnai.probe.Probe. Search, both Light meanings, Habi controls,
practice consent and Back passed on 501. The memory check first found both WebViews. After stopping the offline probe on the AVD, --synthetic-camera 1 with the preview Stop position (195,603) produced 34 frames at 1.8 FPS, no hands, confirmed disconnect.
Check the next signed update on the Infinix. Keep A02 and A07 open.

## Follow-ups
