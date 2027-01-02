# Test versioned offline dictionary on Android emulator

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-04-run-remote-android-checks-on-isolated-emulator](2027-01-02-04-run-remote-android-checks-on-isolated-emulator.md)

## Goal and changes

Continue emulator-only work while the delivery choice is open. [A03 and A04](../../WORKBOARD.md) remain provisional under the [release plan](../development-plan.md). In the [probe](../../apps/android-probe/README.md), AndroidManifest.xml sets version 0.1.0-dev (1). build.py derives the visible version and exports five concept fields from web/db/001.sql and demo.sql in memory. No database, recording, review status or private sign motion is bundled. dictionary.js and index.html implement guest search, category filtering, separate meanings, reset and a clear unavailable state. Habi loads on first lab entry. Probe.java routes Android Back through camera, lab, detail and the original list.

## What worked

- python apps/android-probe/build.py produced a 10925731-byte v3-signed debug APK. adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk upgraded the existing build. shell am start -W -S -n tech.ugnai.probe/.Probe returned process-cold timings of 2405 and 1748 ms. Habi lab first render took 2334 ms from opening, including 177 ms GLB loading.
- Android 14 Test AVD showed 53 entries. Light returned Liwanag and Magaan. Magaan opened the weight definition. Back restored results. Mixed-case tUBig matched Water. Greetings plus tUBig returned no matches. Clear filters restored all entries. Greetings returned three entries. Hello opened the separate synthetic lab. Android Back released the synthetic camera per dumpsys media.camera, paused playback remained paused, and two more Back actions restored Greetings.
- node --test apps/android-probe/*.test.mjs passed 10/10 including three dictionary.test.mjs tests. Python zipfile and sqlite3 comparison matched every displayed source row across 17 categories. aapt dump permissions reported CAMERA only. No network access required.

## What failed

Stacked sticky filters took nearly half of the 568x320 screen. Moved them side by side on short wide screens, rebuilt and verified 568x320 and 320x568, then restored 390x844. Final process-cold launches took 2392 and 1948 ms. javac reports the legacy Activity Back override as deprecated. No fresh install of this version, predictive Back on newer Android, physical testing or validation of FSL demonstrations. The 53 entries are sample vocabulary only.

## Verification and next step

See the linked [smoke instructions](../../apps/android-probe/README.md#offline-dictionary-check). Verify a fresh install independently and check increased text scale on the emulator. Keep A01 and A02 open.

## Follow-ups
- [2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android · Improve dictionary navigation and large text on Android](2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md)
