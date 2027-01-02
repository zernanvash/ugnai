"""Exercise the already installed probe on the isolated 390x844 Test AVD."""
import os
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
        if expected in labels:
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
print(shell("am", "start", "-W", "-S", "-n", package + "/.Probe"))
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
