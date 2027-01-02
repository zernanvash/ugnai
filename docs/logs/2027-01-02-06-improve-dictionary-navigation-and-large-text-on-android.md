# Improve dictionary navigation and large text on Android

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator](2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator.md)

## Goal and changes

Continue [A03 and A04](../../WORKBOARD.md) remotely. Version 0.2.0-dev (2) adds Previous and Next within filtered results, position, clear filters on any active search, focus return and text that reflows. Files in [the probe](../../apps/android-probe/README.md) include AndroidManifest.xml, dictionary.js, dictionary.test.mjs and index.html.

## What worked

Created a disposable CleanProbe AVD from only Test's hardware configuration with a new data partition, Android 14, synthetic camera, no host webcam. Confirmed package absent. After sys.boot_completed reached 1, adb -s emulator-5582 install --no-incremental .cache/android/probe.apk succeeded without replacement. First launch showed all 53 entries, CAMERA ungranted and the visible version. Verified Next from Afternoon to Angry at 200% text. Subsequent cold launch 12971 ms. Stopped this AVD after restoring settings.

## What failed

Installing too early failed inside Android StorageManagerService. First launch timed out after 12201 ms during system and System UI stalls. Wait recovered. Original search placeholder clipped at 320x568 and the category selector clipped at 568x320. Shortened text, allowed controls to wrap and adjusted landscape sizing. Java compilation continues to warn about the legacy Back override.

## Verification and next step

The final combined build upgraded the original Test AVD via adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk. Rechecked both orientations with settings put system font_scale 2.0 and wm size, then restored 390x844 and the default scale. Cold launches 9518 and 8399 ms respectively. node --test apps/android-probe/dictionary.test.mjs passed 4/4 including filtered navigation, boundaries and focus. No phone, TalkBack or content approval claim. See [release plan](../development-plan.md).

## Follow-ups
- [2027-01-02-07-guide-a-private-camera-framing-check · Guide a private camera framing check](2027-01-02-07-guide-a-private-camera-framing-check.md)
- [2027-01-02-12-streamline-bilingual-dictionary-browsing · Streamline bilingual dictionary browsing](2027-01-02-12-streamline-bilingual-dictionary-browsing.md)
