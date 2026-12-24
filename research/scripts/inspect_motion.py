"""Summarize numeric NumPy motion files without printing participant data."""

from collections import Counter
from pathlib import Path

import numpy as np


def inspect(root):
    formats = Counter()
    invalid = 0
    for path in root.rglob("*.npy"):
        try:
            arr = np.load(path, mmap_mode="r", allow_pickle=False)
            if not isinstance(arr, np.memmap) or not arr.size or arr.dtype.kind not in "fiu":
                invalid += 1
            elif not np.isfinite(arr).all():
                invalid += 1
            else:
                formats[(arr.shape, str(arr.dtype))] += 1
        except (OSError, EOFError, ValueError):
            invalid += 1
    return formats, invalid


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "datasets" / "transactional-fsl"
    formats, invalid = inspect(root)
    if not formats and not invalid:
        raise SystemExit("No .npy files. Extract the transactional dataset first.")
    for (shape, dtype), count in sorted(formats.items()):
        print(f"{count} arrays, shape={shape}, dtype={dtype}")
    print(f"Rejected arrays: {invalid}")
    raise SystemExit(int(invalid > 0))
