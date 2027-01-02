# UGN.AI Android device test

The default debug build is internal only. See [public engineering preview](#public-engineering-preview) for the separate update-enabled APK. Android 11 or later and a current WebView are needed. This tests an offline WebView, 53 bilingual sample entries across 17 categories and rendering the original Habi mesh with Three.js. Rotate changes the view by 45 degrees. Play runs a 2.4 second synthetic shoulder exercise with 0.45 second rest transitions. Scrubbing pauses playback. Check Replay, Loop and half speed (4.8 seconds), then background the player during a loop and confirm it returns paused. There is no sign animation, production dictionary, account, or network permission.

## Offline dictionary check

The version badge comes from AndroidManifest.xml. build.py uses only the checked-in web fixture schema and seed in memory and exports the displayed concept IDs, bilingual labels, definitions and categories. Do not substitute a user database. There are no review badges or permitted sign clips in this sample.

Search Light and check both Liwanag and Magaan. Previous and Next follow the filtered list. Clear filters is available even when there are matches. At 200% Android text verify both 320x568 and 568x320 layouts. Select each meaning, then use Android Back. Search Tubig, choose Greetings, verify the empty state and clear filters. Choose Greetings again and open Hello. Enter Habi lab, play the synthetic movement, open Camera practice and use Back to return through the player and detail to the same filtered list. Dictionary browsing must not request camera access.

## Reproduce on Windows

Use Node 24, the installed web dependencies, Python 3, JDK 24, Android SDK platform 35 and Build Tools 36.0.0. From the repository root run the following in PowerShell. Select the intended test device explicitly.

```powershell
python apps/android-probe/build.py
adb -s <serial> install -r .cache/android/probe.apk
adb -s <serial> shell am start -W -S -n tech.ugnai.probe/.Probe
```

Keep the generated debug key and APK local. Use the same key for update tests. Never use this key for release.

## Device observations

Record Android and WebView versions and whether the device is physical or emulated. Compare Android launch time with the separate in-page render timer. Open Habi lab. Confirm the mesh appears, rotate it, background the app and return. Enter Kumusta and Hello separately. Both should show Hello / Kumusta. An unrelated term should show No matches and Clear filters.

If rendering fails, record the visible message and verify WebGL 2 availability. A pass only establishes basic rendering. Next compare actual playback on the web and inside Android using a permitted fixture. Open Camera practice, read the notice and select Start Camera. Deny and retry, then allow. Verify Stop Camera, Home, Back to Habi and reopening without automatic capture. Run node --test apps/android-probe/*.test.mjs with Node 24.

## Habi inspection

Left hand and Right hand refer to Habi. Full view restores the front camera angle. Joints overlays the rig points. Rotate in 45-degree steps. Restart and the 100 ms controls pause playback. The synthetic exercise is separate from dictionary signs.

The checked-in approved.json list stays empty until rights and review are documented. Each internal-only entry needs a distinct id, concept ID in concept, credit, variant, clearanceRef, audience internal-android, sha256 of the exact reviewed JSON, and true ownerApproved, derivativeDistribution, educatorReviewed and fidelityReviewed flags. One entry per concept is supported in this probe. Use only explicitly cleared files under approved/<id>.json with matching id and concept and the web baked timeline fields. Never put research exports, permissions documents or identifiable signer details here. See [clearance log](../../docs/logs/2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md).

## Optional framing check

In Habi lab open Camera practice. Enable Two-second framing check, select one or two hands and press Start Camera. Bring all fingers inside the frame and keep them there for two seconds. The bar resets when tracking becomes unclear, too slow or too close to the edge. Completion releases the camera. Retry is manual. This checks framing only. Leave it unchecked for continuous preview. On the synthetic emulator sensor expect no completion.

## Offline hand test

Choose One hand for a speed test or Two hands for bilateral movement. Automatic requests GPU and falls back to CPU. CPU comparison forces CPU. Start Camera loads the bundled MediaPipe Tasks Vision 1.4.0 hand model in a dedicated worker. The mirrored preview and dots share the uncropped video aspect ratio. Show one hand, then two. Move to each edge, leave the frame and return. Expect center guidance near an edge. The camera should turn off on Stop, Back to Habi, Home or rotation that recreates the activity. Resume requires an explicit tap.

The three readings refresh in windows of at least 500 ms. Tracking FPS counts completed results. Inference measures model work. Overlay measures bitmap sampling through canvas draw submission, excluding sensor and display lag. After Stop the readings switch to averages over all completed frames through the last result, including the final partial window. Expand the engine summary for startup details. Camera time includes any permission wait. Model time includes worker startup. The summary shows session average FPS and the selected hand limit (1H or 2H). The fraction counts frames reaching the selected hand limit. Expand the summary for separate counts of zero, one and, in two-hand mode, both hands. Handedness confidence describes left/right classification only. No numeric tracking probability or sign grade is inferred.

On a physical phone record Android and WebView versions, cold and repeat timings, preview orientation and hand alignment in both orientations, lighting and dropout behavior, Stop responsiveness and app plus renderer memory across ten retries. Compare with Chrome on the same device before choosing a delivery architecture. Record only aggregate observations. See [emulator evidence](../../docs/logs/2027-01-01-08-measure-offline-hand-tracking-on-android.md).

## Remote development on the Test AVD

Use emulator-5580 only during remote work. This local Android 14 AVD uses synthetic front video and no host webcam. The probe preselects CPU on ranchu emulator hardware because GPU inference with SwiftShader exited during testing. Keep the physical phone profile separate.

From the repository root on this Windows host, if the emulator is stopped:

~~~powershell
$sdk = "$env:LOCALAPPDATA/Android/Sdk"
$env:ANDROID_AVD_HOME = "$pwd/.cache/emu"
Start-Process "$sdk/emulator/emulator.exe" -WindowStyle Hidden -ArgumentList '-avd Test -port 5580 -no-window -no-snapshot -no-audio -gpu swiftshader_indirect -feature -Vulkan -camera-front emulated -camera-back none -memory 2048 -no-boot-anim'
~~~

Check boot completion (1) before installing. Rebuild after source changes.

~~~powershell
$adb = "$env:LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"
& $adb -s emulator-5580 shell getprop sys.boot_completed
python apps/android-probe/build.py
& $adb -s emulator-5580 install --no-incremental -r .cache/android/probe.apk
& $adb -s emulator-5580 shell am start -W -S -n tech.ugnai.probe/.Probe
~~~

Use Two hands and CPU comparison. Expect no hand detections on the synthetic sensor. Confirm Stop and Home disconnect the camera with adb shell dumpsys media.camera on the same serial. Run node --test apps/android-probe/practice.test.mjs for simulated partial and simultaneous detections. Phone speed and motion alignment cannot be inferred from this AVD.

After installing, run python apps/android-probe/emulator-smoke.py on the unlocked Test emulator at 390x844, density 160, default font scale. This restarts the probe, tests the dictionary and synthetic player, opens the consent page without activating the camera and returns to the filtered list. Dismiss any emulator system stall dialog before starting.

### Repeat camera test on Windows

With camera permission already granted on the isolated Test AVD, run
`python apps/android-probe/emulator-smoke.py --synthetic-camera 10`.
This explicitly starts the emulated front camera and requires the host
QEMU flags for port 5580 and an emulated front sensor. Each cycle waits
for an inference summary, stops the preview and checks the latest camera
service event for release. Use an isolated AVD with only one WebView
renderer. The two RSS values in KB include shared pages, so compare each
process over time and avoid adding them. The test restarts the probe
afterward. No camera images are saved.

### Motion preflight

Run `node --test apps/android-probe/*.test.mjs` with the web dependencies
installed. The SDK build checks any cleared poses against Habi before
packaging. Review transitions, finger intersections, occlusion, facial
expression and sign accuracy separately. Keep approved.json empty until
distribution rights and the required reviews are documented.

## Public engineering preview

Install [UGNAI.apk](https://github.com/zernanvash/ugnai/releases/latest/download/UGNAI.apk)
from [GitHub Releases](https://github.com/zernanvash/ugnai/releases/latest).
The launcher name is UGN.AI Preview (tech.ugnai.preview). It installs alongside
the offline Device Test. The two apps do not share preferences or permissions.
This channel is only for synthetic engineering tests. It is separate from
pilot approval and any future Play Store signing and distribution.

On a fresh launch the preview requests the public latest release metadata
from GitHub. Tap Updates on the dictionary to retry or check an already
running app. GitHub sees standard network metadata including the IP address.
No account, search, camera frame or landmark is sent. A network failure
leaves the bundled dictionary and on-device practice available. The WebView
uses bundled content. Only the native updater downloads a release.

Select Download to fetch a newer build. The app checks size, GitHub's SHA-256,
package identity, increasing version and matching Android signing certificate.
If prompted, enable Allow from this source for UGN.AI Preview, return and
confirm Android's installer. Permission for the browser that downloads the
first APK is separate. You can decline, keep using the app and retry later.

### Release procedure

[Android engineering preview](../../.github/workflows/android-preview.yml)
runs on main changes to the listed Android inputs or manual dispatch on main.
It runs the probe tests and builds with Node 24, Java 17 and SDK 35. A separate
job signs with the preview identity, checks the public certificate fingerprint
and publishes android-N with a single UGNAI.apk. N is 500 plus the workflow
run number. Preserve that sequence and the signing identity. Rerunning an
old job cannot advance the version. To roll back code, revert it with a
newer build number. Reserve the repository's latest release for this channel.

The preview refuses nonempty approved.json. Do not add private clips, scoring
or internal-only assets. The build requires GitHub Actions secrets
UGNAI_PREVIEW_KEY (base64 PKCS12) and UGNAI_PREVIEW_PASSWORD. Do not print
or commit these. Protect main and review workflow changes. Keep a separate
recoverable backup before migrating signing hosts. For local unsigned checks
run python apps/android-probe/build.py --preview-code 500. The default build
remains the camera-only debug APK.
