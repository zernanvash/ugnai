# Profile repeat camera sessions on the synthetic emulator

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-10-clarify-accessible-framing-and-retry-guidance](2027-01-02-10-clarify-accessible-framing-and-retry-guidance.md)

## Goal and changes

Measure repeated on-device inference without a phone. The [smoke test](../../apps/android-probe/emulator-smoke.py) verifies the synthetic Test AVD, samples separate RSS values and checks release. [Practice](../../apps/android-probe/practice.js) avoids creating a set per frame. [Probe](../../apps/android-probe/Probe.java) offers explicit dictionary recovery after renderer loss.

## What worked

Android 14 Test, port 5580, 390x844, 160 dpi, default font, emulated front camera and one-hand CPU mode. All ten 25-second cycles reported inference and camera service disconnects. 385 frames, no hands detected. Session averages ranged from 1.7 to 2.3 FPS. One live reading showed 866 ms inference and 913 ms overlay delay. Habi loaded in 302 ms in one playback check.

| RSS in KB | App | WebView renderer |
| --- | ---: | ---: |
| Before camera | 186340 | 158876 |
| Highest sampled while active | 205172 | 265912 |
| After first stop | 195488 | 161976 |
| After tenth stop | 199980 | 166072 |

The earlier 0.3.0-dev three-cycle run started at 192764 / 155948 KB and ended at 199360 / 156024 KB, with 0.6 to 1.5 FPS. Sampling windows and host load differed. Cold activity start took 1395 ms in that run and 2063 ms in the ten-cycle run. These samples cannot establish a speed change. RSS includes shared pages.

## What failed

Direct memory dumps coincided with renderer crashes twice, including before tracking. Switched to ps -A -o RSS,NAME. Recovery after renderer loss still needs a controlled test. UIAutomator timed out collecting live stats in cycle three. Now check the camera service, tap Stop at the fixed viewport position and read the stable summary. Twelve seconds sometimes yielded no frames. Residual RSS warrants a longer soak.

## Verification and next step

Run python apps/android-probe/build.py and install on emulator-5580 as in the [README](../../apps/android-probe/README.md). Signed debug APK 10938287 bytes, CAMERA only, 53 fixtures, zero demonstrations. Run python apps/android-probe/emulator-smoke.py then repeat with --synthetic-camera 10. Both passed. Compare latency and tracking stability with real hands on the Infinix when available.

## Follow-ups
- [2027-01-02-14-deliver-verified-android-updates-through-github-releases · Deliver verified Android updates through GitHub Releases](2027-01-02-14-deliver-verified-android-updates-through-github-releases.md)
