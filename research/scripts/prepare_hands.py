"""Select two complete tracks from the audited archive. Never load pickle data."""

import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "datasets" / "transactional-fsl"


def prepare(label, index, sides, upper=False):
    sample = sorted((DATA / label).glob("*.npy"))[index]
    values = np.load(sample, allow_pickle=False)
    if values.shape != (75, 225) or not np.isfinite(values).all():
        raise ValueError("Unexpected sample structure")
    xyz = values.reshape(75, 75, 3)
    hands = {}
    for side, start, wrist in (("L", 33, 15), ("R", 54, 16)):
        points = xyz[:, start:start+21]
        if side not in sides:
            if points.any():
                raise ValueError("Unexpected additional hand")
            continue
        if not points.any(axis=2).all():
            raise ValueError("Missing hand joints")
        distances = np.linalg.norm(xyz[:, 15:17, :2] - points[:, :1, :2], axis=2)
        lengths = np.linalg.norm(np.diff(points[:, 1:].reshape(75, 5, 4, 3), axis=2), axis=3)
        valid = (lengths[:, :, 0] > lengths[:, :, 2]).mean()
        print(label, side, "median pose wrist distances", np.median(distances, axis=0),
              "proximal longer than distal", round(valid, 3))
        if distances[:, wrist-15].mean() >= distances[:, 16-wrist].mean() or valid < 0.8:
            raise ValueError("Review hand mapping before replay")
        # Screen Y points down. Relative hand depth is local to each wrist.
        mapped = points[:, :, [0, 2, 1]].copy()
        mapped[:, :, 2] *= -1
        mapped[:, :, 1] -= mapped[:, :1, 1].copy()
        hands[side] = mapped
    all_points = np.concatenate(list(hands.values()), axis=1)
    center = (all_points.max(axis=(0, 1)) + all_points.min(axis=(0, 1))) / 2
    center[1] = 0
    # Fit the entire wrist-to-middle-finger chain, including bent segments.
    lengths = [np.linalg.norm(np.diff(p[:, [0, 9, 10, 11, 12]], axis=1), axis=2).sum(axis=1)
               for p in hands.values()]
    scale = (95 + 44 + 29 + 20) / np.median(lengths)
    if upper:
        # Preserve pose XY relative to a fixed shoulder reference. The pose Z
        # and local hand Z channels have different origins and unknown units.
        pose = xyz[:, :17, [0, 2, 1]].copy()
        pose[:, :, 2] *= -1
        shoulders = pose[:, [11, 12]].mean(axis=1)
        pose[:, :, 1] -= shoulders[:, 1:2]
        pose[:, :, 1] *= 0.4
        center = np.median(shoulders, axis=0)
        center[1] = 0
        body_scale = 350 / np.median(np.linalg.norm(pose[:, 11]-pose[:, 12], axis=1))
        body = (pose-center)*body_scale
        body[:, :, 2] += 60
        tracks = {}
        for side, points in hands.items():
            anchor = body[:, 15 if side == "L" else 16].copy()
            anchor[:, [0, 2]] = (points[:, 0, [0, 2]]-center[[0, 2]])*body_scale
            anchor[:, 2] += 60
            body[:, 15 if side == "L" else 16] = anchor
            tracks[side] = ((points-points[:, :1])*scale + anchor[:, None]).round(5).tolist()
        tracks["pose"] = body.round(5).tolist()
        return tracks
    return {side: ((points-center)*scale).round(5).tolist() for side, points in hands.items()}


def smooth(frames):
    """Centered quadratic Savitzky-Golay filter for complete, offline tracks."""
    x = np.asarray(frames, dtype=float)
    if x.ndim != 3 or x.shape[1:] not in ((21, 3), (17, 3)) or not np.isfinite(x).all():
        raise ValueError("Expected a complete landmark track")
    padded = np.pad(x, ((3, 3), (0, 0), (0, 0)), mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(padded, 7, axis=0)
    weights = np.array([-2, 3, 6, 7, 6, 3, -2]) / 21
    return (windows @ weights).round(5).tolist()


def constrain_elbows(rows):
    """Two-link IK. Preserve the measured bend plane and both endpoints."""
    pose = np.asarray(rows, dtype=float).copy()
    for shoulder in (11, 12):
        start, elbow, end = (pose[:, j] for j in (shoulder, shoulder+2, shoulder+4))
        axis = end - start
        reach = np.linalg.norm(axis, axis=1, keepdims=True)
        if reach.min() < 1e-6:
            raise ValueError("Coincident wrist and shoulder")
        axis /= reach
        upper = np.median(np.linalg.norm(elbow-start, axis=1))
        lower = np.median(np.linalg.norm(end-elbow, axis=1))
        # Fit a single pair of segment lengths across this clip, with room to bend.
        extra = max(0, 1.01*reach.max()-upper-lower) / 2
        upper, lower = upper+extra, lower+extra
        offset = (upper**2 - lower**2 + reach**2) / (2*reach)
        bend = elbow-start
        bend -= (bend*axis).sum(axis=1, keepdims=True)*axis
        norm = np.linalg.norm(bend, axis=1, keepdims=True)
        if norm.min() < 1e-6 or abs(upper-lower) >= reach.min():
            raise ValueError("Ambiguous elbow or unreachable target")
        elbow[:] = start + offset*axis + np.sqrt(upper**2-offset**2)*bend/norm
    return pose.round(5).tolist()


if __name__ == "__main__":
    out = ROOT / "experiments"
    out.mkdir(exist_ok=True)
    for upper, prefix in [(False, ""), (True, "upper-")]:
        trials = {"HELLO": prepare("HELLO", 36, "L", upper),
                  "THANK_YOU": prepare("THANK_YOU", 6, "LR", upper)}
        (out / (prefix+"hands.json")).write_text(json.dumps(trials), encoding="utf8")
        filtered = {label: {side: smooth(frames) for side, frames in hands.items()}
                    for label, hands in trials.items()}
        if upper:
            for tracks in filtered.values():
                tracks["pose"] = constrain_elbows(tracks["pose"])
        (out / (prefix+"smooth.json")).write_text(json.dumps(filtered), encoding="utf8")
