"""Offline checks of the two extracted FSL datasets. Prints aggregate data only."""

import csv
import hashlib
from collections import Counter
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "datasets"


def motion():
    files = sorted((ROOT / "transactional-fsl").glob("*/*.npy"))
    samples = np.stack([np.load(p, allow_pickle=False) for p in files])
    assert samples.shape[1:] == (75, 225) and np.isfinite(samples).all()
    print("Arrays, classes, shape:", len(files), len({p.parent for p in files}), samples.shape)
    print("Distinct array values:", len({hashlib.sha256(a).digest() for a in samples}))
    xyz = samples.reshape(-1, 75, 3)
    present = []
    # Hypothesis only. Compare each proposed wrist to both pose wrists in XY.
    for start in (33, 54):
        block = xyz[:, start:start + 21]
        mask = np.any(block != 0, axis=(1, 2))
        present.append(mask)
        dist = np.linalg.norm(xyz[mask, 15:17, :2] - block[mask, :1, :2], axis=2)
        print("Block", start, "present:", mask.sum(), "median wrist distances:",
              np.median(dist, axis=0).round(4))
    counts = np.sum(present, axis=0)
    print("Rows with 0, 1, 2 candidate hands:", np.bincount(counts, minlength=3))
    print("Entirely zero rows:", (~xyz.any(axis=(1, 2))).sum())
    for label in ("HELLO", "THANK_YOU", "PLEASE", "YES", "NO"):
        active = counts.reshape(len(files), -1)[[p.parent.name == label for p in files]]
        print(label, len(active), "samples, best hand coverage:",
              (active > 0).sum(axis=1).max(), "/ 75")


def videos():
    root = ROOT / "fsl-105"

    def read(name):
        with (root / name).open(encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))

    labels = {r["id"]: r["label"] for r in read("labels.csv")}
    train, test = read("train.csv"), read("test.csv")
    print("Labels, train, test:", len(labels), len(train), len(test))
    paths = [Path(r["vid_path"].replace(chr(92), "/")) for r in train + test]
    files = {p.relative_to(root) for p in (root / "clips").rglob("*.MOV")}
    print("Missing, unlisted, repeated paths:", len(set(paths)-files),
          len(files-set(paths)), len(paths)-len(set(paths)))
    print("Label mismatches:", sum(labels.get(r["id_label"]) != r["label"]
                                  for r in train + test))
    formats, failures = Counter(), 0
    for path in sorted(files):
        cap = cv2.VideoCapture(str(root / path))
        try:
            ok, frame = cap.read()
            if ok:
                formats[(frame.shape[:2], round(cap.get(cv2.CAP_PROP_FPS), 2))] += 1
            else:
                failures += 1
        finally:
            cap.release()
    print("First frame failures:", failures, "common (height, width), fps:", formats.most_common(5))


if __name__ == "__main__":
    motion()
    videos()
