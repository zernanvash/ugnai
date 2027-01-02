# Automate emulator guest and Habi regression checks

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback](2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md)

## Goal and changes

Added [emulator-smoke.py](../../apps/android-probe/emulator-smoke.py) and [run instructions](../../apps/android-probe/README.md) for repeatable regression checks. The script requires Test on emulator-5580 at the default viewport. It restarts only the probe, uses Android accessibility bounds and removes its temporary XML. Camera consent is inspected without starting capture.

## What worked

python apps/android-probe/emulator-smoke.py passed on two builds. Both runs exercised Light, Liwanag and Magaan, clearance fallback, both hand views, joints, rotation, 100 ms steps, playback through Replay, Restart, practice consent and Android Back to the same results. Final process-cold start 1764 ms. Visual hand framing was checked separately.

## What failed

The first attempt searched for placeholder text that Android omitted. Switched to the query resource ID and combined bilingual row labels. A transient empty accessibility hierarchy was retried successfully.

## Verification and next step

Run after APK installation on the local Test AVD. The script needs default text scale and no obstructing system dialogs. It does not validate image fidelity, active camera tracking or real phone performance.

## Follow-ups
