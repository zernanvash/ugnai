"""Build local Habi candidates, recording failed labels instead of inventing joints."""
from collections import Counter
from contextlib import redirect_stdout
from io import StringIO
import json

from prepare_hands import DATA, ROOT, constrain_elbows, prepare, smooth

OUT = ROOT / "experiments" / "habi-library" / "transactional-fsl"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for folder in sorted(DATA.iterdir()):
        files = sorted(folder.glob("*.npy"))
        if not files:
            continue
        label = folder.name
        errors = Counter()
        # Prefer complete bilateral samples before considering single-hand recordings.
        for sides in ("LR", "L", "R"):
            for index, sample in enumerate(files):
                try:
                    with redirect_stdout(StringIO()):
                        tracks = prepare(label, index, sides, upper=True)
                    result = {key: smooth(frames) for key, frames in tracks.items()}
                    result["pose"] = constrain_elbows(result["pose"])
                    payload = json.dumps(result, allow_nan=False)
                except ValueError as exc:
                    errors[str(exc)] += 1
                    continue
                (OUT / f"{label}.json").write_text(payload, encoding="utf8")
                manifest[label] = dict(status="unreviewed", sample=sample.name, sides=sides)
                break
            if label in manifest:
                break
        else:
            manifest[label] = dict(status="blocked", failed_checks=errors)
            print("Blocked", label)
    (OUT / "_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf8")
    print(Counter(row["status"] for row in manifest.values()))


if __name__ == "__main__":
    main()
