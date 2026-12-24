"""Bundle the Blender comparison locally. No server or external requests."""

import base64
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
three = root.parent / "apps/web/node_modules/three"
template = Path(__file__).with_name("preview.html").read_text(encoding="utf8")
core = base64.b64encode((three / "build/three.core.js").read_bytes()).decode()
module = (three / "build/three.module.js").read_text(encoding="utf8")
module = module.replace("./three.core.js", "data:text/javascript;base64," + core)
bundle = base64.b64encode(module.encode()).decode()
prefix = "upper-" if "--upper" in sys.argv else ""
data = (root / "experiments" / (prefix+"rigs.json")).read_text()
page = template.replace("BUNDLE_HERE", bundle).replace("DATA_HERE", data)
page += "\n<!-- " + (three / "LICENSE").read_text(encoding="utf8") + " -->"
out = root / "visualizations"
out.mkdir(exist_ok=True)
(out / (prefix+"compare.html")).write_text(page, encoding="utf8")
