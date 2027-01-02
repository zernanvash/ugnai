"""Windows SDK-only build for the local Android feasibility trial."""
import json
import os
import sqlite3
from xml.etree import ElementTree
from tempfile import TemporaryDirectory
from pathlib import Path
from shutil import copyfile
from subprocess import run
from zipfile import ZipFile

src = Path(__file__).resolve().parent
web = src.parent / "web"
sdk = Path(os.getenv("ANDROID_HOME") or Path(os.environ["LOCALAPPDATA"]) / "Android/Sdk")
tools = sdk / "build-tools/36.0.0"
platform = sdk / "platforms/android-35/android.jar"
out = src.parents[1] / ".cache/android"
out.mkdir(parents=True, exist_ok=True)
stage = TemporaryDirectory(dir=out)
assets = Path(stage.name) / "assets"
three = web / "node_modules/three"


def command(*args):
    run(list(map(str, args)), cwd=out, check=True)


for name in ["build/three.module.js", "build/three.core.js", "examples/jsm/loaders/GLTFLoader.js",
             "examples/jsm/utils/BufferGeometryUtils.js", "examples/jsm/utils/SkeletonUtils.js", "LICENSE"]:
    target = assets / name
    target.parent.mkdir(parents=True, exist_ok=True)
    copyfile(three / name, target)
for name in ["practice.js", "hands.js", "dictionary.js", "player.js", "rig.js"]:
    copyfile(src / name, assets / name)
# Read only the checked-in fixtures, never a developer database or media files.
db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
for script in ["001.sql", "demo.sql"]:
    db.executescript((web / "db" / script).read_text(encoding="utf-8"))
words = [dict(row) for row in db.execute("""
    SELECT concept_id AS id, english, filipino, definition, category
    FROM concept_versions WHERE displayed = 1 ORDER BY english COLLATE NOCASE, filipino
""")]
db.close()
if not words or len({word["id"] for word in words}) != len(words):
    raise ValueError("Expected one displayed entry per dictionary concept")
(assets / "words.json").write_text(json.dumps(words), encoding="utf-8")
command("node", src / "prepare-player.mjs", assets)
manifest = ElementTree.parse(src / "AndroidManifest.xml").getroot()
version = manifest.attrib["{http://schemas.android.com/apk/res/android}versionName"]
page = (src / "index.html").read_text(encoding="utf-8")
(assets / "index.html").write_text(page.replace("{{version}}", version), encoding="utf-8")
vision = web / "node_modules/@mediapipe/tasks-vision"
for name in ["vision_bundle.js", "wasm/vision_wasm_internal.js", "wasm/vision_wasm_internal.wasm", "LICENSE", "NOTICE"]:
    target = assets / "vision" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    copyfile(vision / name, target)
copyfile(web / "public/mediapipe/models/hand_landmarker.task", assets / "hand.task")
copyfile(web / "public/lab/UGNAI-Habi.glb", assets / "Habi.glb")
command("javac", "--release", "8", "-classpath", platform, "-d", ".", src / "Probe.java")
command("java", "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--min-api", 30,
        "--lib", platform, *out.glob("tech/ugnai/probe/Probe*.class"))
command(tools / "aapt2.exe", "link", "-I", platform, "--manifest", src / "AndroidManifest.xml",
        "-A", assets, "-o", "base.apk")
stage.cleanup()
with ZipFile(out / "base.apk") as base, ZipFile(out / "dex.apk", "w") as apk:
    for entry in base.infolist():
        apk.writestr(entry, base.read(entry))
    apk.write(out / "classes.dex", "classes.dex")
command(tools / "zipalign.exe", "-f", "4", "dex.apk", "aligned.apk")
if not (out / "debug.jks").exists():
    settings = run(["java", "-XshowSettings:properties", "-version"], capture_output=True, text=True, check=True)
    home = next(line.split(" = ", 1)[1] for line in settings.stderr.splitlines() if "java.home = " in line)
    command(Path(home) / "bin/keytool.exe", "-genkeypair", "-keystore", "debug.jks", "-storepass", "android",
            "-keypass", "android", "-alias", "debug", "-keyalg", "RSA", "-validity", 365,
            "-dname", "CN=Local Android Debug")
signer = ["java", "-jar", tools / "lib/apksigner.jar"]
command(*signer, "sign", "--ks", "debug.jks", "--ks-pass", "pass:android",
        "--out", "probe.apk", "aligned.apk")
command(*signer, "verify", "--verbose", "probe.apk")
print(out / "probe.apk")
