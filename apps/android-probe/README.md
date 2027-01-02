# UGN.AI Android device test

Internal engineering build only. Android 11 or later and a current WebView are needed. This tests an offline WebView, one hardcoded bilingual lookup and rendering the original Habi mesh with Three.js. Rotate changes the view by 45 degrees. Play runs a 2.4 second synthetic shoulder exercise with 0.45 second rest transitions. Scrubbing pauses playback. Check Replay, Loop and half speed (4.8 seconds), then background the player during a loop and confirm it returns paused. There is no sign animation, production dictionary, account, or network permission.

## Reproduce on Windows

Use the installed web dependencies, Python 3, JDK 24, Android SDK platform 35 and Build Tools 36.0.0. From the repository root run the following in PowerShell. Select the intended test device explicitly.

```powershell
python apps/android-probe/build.py
adb -s <serial> install -r .cache/android/probe.apk
adb -s <serial> shell am start -W -S -n tech.ugnai.probe/.Probe
```

Keep the generated debug key and APK local. Use the same key for update tests. Never use this key for release.

## Device observations

Record Android and WebView versions and whether the device is physical or emulated. Compare Android launch time with the separate in-page render timer. Confirm the mesh appears, rotate it, background the app and return. Enter Kumusta and Hello separately. Both should show Hello / Kumusta. An unrelated term should show No fixture found.

If rendering fails, record the visible message and verify WebGL 2 availability. A pass only establishes basic rendering. Next compare actual playback on the web and inside Android using a permitted fixture. Open Camera practice, read the notice and select Start Camera. Deny and retry, then allow. Verify Stop Camera, Home, Back to Habi and reopening without automatic capture. Run node --test apps/android-probe/*.test.mjs with Node 24.

## Offline hand test

Choose One hand for a speed test or Two hands for bilateral movement. Automatic requests GPU and falls back to CPU. CPU comparison forces CPU. Start Camera loads the bundled MediaPipe Tasks Vision 1.4.0 hand model in a dedicated worker. The mirrored preview and dots share the uncropped video aspect ratio. Show one hand, then two. Move to each edge, leave the frame and return. Expect center guidance near an edge. The camera should turn off on Stop, Back to Habi, Home or rotation that recreates the activity. Resume requires an explicit tap.

The three readings refresh in windows of at least 500 ms. Tracking FPS counts completed results. Inference measures model work. Overlay measures bitmap sampling through canvas draw submission, excluding sensor and display lag. After Stop the readings switch to averages over all completed frames through the last result, including the final partial window. Expand the engine summary for startup details. Camera time includes any permission wait. Model time includes worker startup. The summary shows session average FPS and the selected hand limit (1H or 2H). The fraction counts frames reaching the selected hand limit. Expand the summary for separate counts of zero, one and, in two-hand mode, both hands. Handedness confidence describes left/right classification only. No numeric tracking probability or sign grade is inferred.

On a physical phone record Android and WebView versions, cold and repeat timings, preview orientation and hand alignment in both orientations, lighting and dropout behavior, Stop responsiveness and app plus renderer memory across ten retries. Compare with Chrome on the same device before choosing a delivery architecture. Record only aggregate observations. See [emulator evidence](../../docs/logs/2027-01-01-08-measure-offline-hand-tracking-on-android.md).
