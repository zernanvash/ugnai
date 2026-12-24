"""Extract and smooth 7 complete FSL trial tracks from transactional-fsl (private local study)."""
import json
from pathlib import Path
import numpy as np
from prepare_hands import DATA, prepare, smooth, constrain_elbows

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "experiments" / "schoolboy-7signs-smooth.json"

CANDIDATES = [
    ("THANK_YOU", "LR", [6, 13, 17]),
    ("HELLO", "L", [36, 16, 18]),
    ("PLEASE", "L", [6, 8, 10, 12, 14]),
    ("YES", "L", [0, 2, 4, 6, 8]),
    ("NO", "L", [1, 3, 4, 5, 7]),
    ("WELCOME", "LR", [1, 36, 39]),
    ("PROBLEM", "LR", [8, 10, 13, 15]),
]

pack = {}
for label, sides, indices in CANDIDATES:
    picked = None
    for idx in indices:
        try:
            raw = prepare(label, idx, sides, upper=True)
            filt = {side: smooth(frames) for side, frames in raw.items()}
            filt["pose"] = constrain_elbows(filt["pose"])
            picked = (idx, filt)
            break
        except Exception as err:
            print(f"  skip {label}[{idx}]: {err}")
    if not picked:
        # Fallback: scan all files in folder
        total = len(sorted((DATA / label).glob("*.npy")))
        for idx in range(total):
            try:
                raw = prepare(label, idx, sides, upper=True)
                filt = {side: smooth(frames) for side, frames in raw.items()}
                filt["pose"] = constrain_elbows(filt["pose"])
                picked = (idx, filt)
                break
            except Exception:
                continue
    assert picked is not None, f"No valid track found for {label}"
    idx, filt = picked
    pack[label] = filt
    print(f"SELECTED {label}[{idx}] sides={sides}")

OUT.write_text(json.dumps(pack), encoding="utf8")
print(f"Wrote {OUT} ({OUT.stat().st_size} bytes) with {len(pack)} signs.")
