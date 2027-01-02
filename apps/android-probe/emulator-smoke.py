"""Exercise the already installed probe on the isolated 390x844 Test AVD."""
import os
import sys
import re
from pathlib import Path
from subprocess import check_output
from time import monotonic, sleep
from xml.etree import ElementTree

sdk = Path(os.getenv("ANDROID_HOME") or Path(os.environ["LOCALAPPDATA"]) / "Android/Sdk")
adb = [sdk / "platform-tools/adb.exe", "-s", "emulator-5580"]
package = "tech.ugnai.probe"


def shell(*args):
    return check_output([*adb, "shell", *args], timeout=40).decode("utf-8")


def screen(expected):
    deadline = monotonic() + 40
    path = "/data/local/tmp/ugnai-smoke.xml"
    while monotonic() < deadline:
        raw = shell(f"uiautomator dump {path} >/dev/null && cat {path}; rm -f {path}")
        if "<hierarchy" not in raw:
            continue
        labels = {}
        for node in ElementTree.fromstring(raw).iter("node"):
            if node.get("package") != package:
                continue
            label = node.get("text") or node.get("content-desc") or node.get("resource-id")
            if label and node.get("enabled") == "true":
                labels[label] = node
        if expected in labels or expected is None:
            return labels
    raise RuntimeError(f"Missing enabled control or label: {expected}")


def tap(nodes, label):
    x, y, right, bottom = map(int, re.findall(r"\d+", nodes[label].get("bounds")))
    if x >= right or y >= bottom:
        raise RuntimeError(f"Control is off screen: {label}")
    shell("input", "tap", str((x + right)//2), str((y + bottom)//2))
    sleep(.35)


if check_output([*adb, "emu", "avd", "name"]).splitlines()[0] != b"Test":
    raise RuntimeError("Expected the isolated Test emulator")
if "390x844" not in shell("wm", "size"):
    raise RuntimeError("Use the default Test viewport (390x844)")


def memory_kb():
    rows = [line.split() for line in shell("ps -A -o RSS,NAME").splitlines() if line.strip()]
    app = [int(rss) for rss, name in rows if name == package]
    renderers = [int(rss) for rss, name in rows if "webview:sandboxed_process" in name]
    if len(renderers) != 1 or len(app) != 1:
        raise RuntimeError("Need a running probe and one isolated WebView renderer")
    return app + renderers


def camera_cycles(n):
    # Never use this test on a physical camera or a webcam-backed AVD.
    command = ("Get-CimInstance Win32_Process | Where-Object {"
               "$_.Name -like 'qemu-system-*' -and $_.CommandLine -match '-port 5580\\b' "
               "-and $_.CommandLine -match '-camera-front emulated\\b'} | Measure-Object | "
               "Select-Object -ExpandProperty Count")
    if check_output(["powershell.exe", "-NoProfile", "-Command", command]).strip() != b"1":
        raise RuntimeError("Synthetic camera configuration not verified")
    if shell("settings get system font_scale").strip() not in ("1", "1.0", "null") or "160" not in shell("wm density").splitlines()[-1]:
        raise RuntimeError("Expected default font scale and 160 dpi")
    tap(screen("Habi lab"), "Habi lab")
    tap(screen("Play"), "Camera practice")
    nodes = screen("Start Camera")
    if shell("getprop", "ro.hardware").strip() != "ranchu":
        raise RuntimeError("Expected CPU tracking")
    print("Baseline RSS KB (app, renderer)", memory_kb(), flush=True)
    try:
        for i in range(n):
            tap(nodes, "Retry camera" if i else "Start Camera")
            deadline = monotonic() + 30
            while monotonic() < deadline:
                if "Client Package Name: " + package in shell("dumpsys media.camera"):
                    break
                sleep(.5)
            else:
                raise RuntimeError("Camera did not connect")
            # Live diagnostics prevent UIAutomator from reaching idle. Sample
            # for a fixed interval, then read the frozen summary after Stop.
            sleep(25)
            live = memory_kb()
            shell("input", "tap", "195", "580")  # Test AVD, default text and density
            nodes = screen("Retry camera")
            if not any("FPS avg" in k for k in nodes):
                raise RuntimeError("No completed inference summary")
            events = [line for line in shell("dumpsys media.camera").splitlines()
                      if package in line and "CONNECT device" in line]
            if not events or "DISCONNECT device" not in events[0]:
                raise RuntimeError("Camera release not observed")
            print(i+1, "active", live, "stopped", memory_kb(),
                  next(k for k in nodes if "FPS avg" in k), flush=True)
    finally:
        shell("am", "force-stop", package)
        shell("am", "start", "-n", package + "/.Probe")


print(shell("am", "start", "-W", "-S", "-n", package + "/.Probe"))
if sys.argv[1:2] == ["--synthetic-camera"]:
    camera_cycles(int(sys.argv[2]))
    sys.exit()
home = screen("53 sample entries")
search = "query"
tap(home, search)
shell("input", "text", "Light")
sleep(.7)
shell("input", "keyevent", "BACK")
results = screen("2 sample entries")
tap(results, next(k for k in results if "Liwanag" in k))
tap(screen("1 of 2"), "Next")
detail = screen("Having little weight.")
if "Magaan" not in detail or not any("No approved sign" in k for k in detail):
    raise RuntimeError("Missing weight sense or clearance notice")
tap(detail, "Open Habi movement test")
controls = screen("Play")
for label in ["Left hand", "Joints", "Rotate", "Right hand", "Forward 100 milliseconds"]:
    tap(controls, label)
stepped = screen("0.10 / 2.40 s")
if stepped["Joints"].get("checked") != "true":
    raise RuntimeError("Joint markers not enabled")
tap(stepped, "Back 100 milliseconds")
tap(screen("0.00 / 2.40 s"), "Play")
tap(screen("Replay"), "Restart")
tap(screen("0.00 / 2.40 s"), "Camera practice")
screen("Start Camera")
for expected in ["Play", "2 of 2", "2 sample entries"]:
    shell("input", "keyevent", "BACK")
    screen(expected)
print("PASS: search, distinct meanings, unavailable state, hand controls, playback and Back")
