"""Convert all 26 Transactional FSL labels into ugnai-motion-v1 MotionClip JSONs.

Reuses prepare_hands.py coordinate geometry and SG7 smoothing across contiguous
non-null runs, preserves missing frames as explicit null (never fabricating joints
or silently discarding an active hand), and exports top candidate clips per label
for automated Habi QA benchmarking.
"""

import json
from pathlib import Path
import numpy as np

from prepare_hands import DATA, ROOT, constrain_elbows

OUT_DIR = ROOT / "experiments" / "habi-library" / "transactional-fsl-clips"
FPS = 24
SG7 = np.array([-2, 3, 6, 7, 6, 3, -2], dtype=float) / 21.0


def smooth_contiguous(track):
    """Apply centered 7-point SG filter only across contiguous non-null runs."""
    n = len(track)
    out = [None] * n
    i = 0
    while i < n:
        if track[i] is None:
            i += 1
            continue
        j = i
        while j < n and track[j] is not None:
            j += 1
        run = np.asarray(track[i:j], dtype=float)
        if len(run) < 3:
            for k in range(i, j):
                out[k] = np.round(run[k - i], 5).tolist()
        else:
            padded = np.pad(run, ((3, 3), (0, 0), (0, 0)), mode="edge")
            windows = np.lib.stride_tricks.sliding_window_view(padded, 7, axis=0)
            smoothed = windows @ SG7
            for k in range(i, j):
                out[k] = np.round(smoothed[k - i], 5).tolist()
        i = j
    return out


def convert_sample(sample_path: Path):
    """Convert one .npy (75, 225) file into a ugnai-motion-v1 MotionClip dict or raise ValueError."""
    values = np.load(sample_path, allow_pickle=False)
    if values.shape != (75, 225) or not np.isfinite(values).all():
        raise ValueError("Unexpected sample structure")
    xyz = values.reshape(75, 75, 3)

    # Check pose validity across all 75 frames
    pose_raw = xyz[:, :17]
    pose_ok = pose_raw.any(axis=2).all(axis=1)
    if pose_ok.sum() < 45:
        raise ValueError("Insufficient pose frames")
    sh_dists = np.linalg.norm(pose_raw[pose_ok, 11] - pose_raw[pose_ok, 12], axis=1)
    if np.median(sh_dists) < 1e-4:
        raise ValueError("Degenerate shoulder width")

    # Determine observed hands (never silently discard an active hand)
    observed = {}
    hand_masks = {}
    for side, start, wrist in (("L", 33, 15), ("R", 54, 16)):
        points = xyz[:, start : start + 21]
        frame_ok = points.any(axis=2).all(axis=1)
        if frame_ok.sum() == 0:
            continue
        # Only evaluate wrist distance & anatomical finger proportions on valid frames
        valid_pts = points[frame_ok]
        valid_pose = xyz[frame_ok]
        distances = np.linalg.norm(valid_pose[:, 15:17, :2] - valid_pts[:, :1, :2], axis=2)
        lengths = np.linalg.norm(np.diff(valid_pts[:, 1:].reshape(-1, 5, 4, 3), axis=2), axis=3)
        prox_gt_dist = float((lengths[:, :, 0] > lengths[:, :, 2]).mean())
        if distances[:, wrist - 15].mean() >= distances[:, 16 - wrist].mean() or prox_gt_dist < 0.72:
            raise ValueError(f"Hand mapping failed on {side} (prox>dist={prox_gt_dist:.2f})")

        mapped = points[:, :, [0, 2, 1]].copy()
        mapped[:, :, 2] *= -1
        # Subtract wrist Y on valid frames only
        mapped[frame_ok, :, 1] -= mapped[frame_ok, :1, 1]
        observed[side] = mapped
        hand_masks[side] = frame_ok

    if not observed:
        raise ValueError("No valid hands observed")

    # Compute hand scale across all valid hand frames
    lengths_all = []
    for side, mapped in observed.items():
        mask = hand_masks[side]
        p = mapped[mask]
        chain = np.linalg.norm(np.diff(p[:, [0, 9, 10, 11, 12]], axis=1), axis=2).sum(axis=1)
        lengths_all.append(chain)
    med_chain = float(np.median(np.concatenate(lengths_all)))
    if med_chain < 1e-4:
        raise ValueError("Degenerate hand scale")
    scale = (95 + 44 + 29 + 20) / med_chain

    # Upper-body normalization matching prepare_hands.py
    pose = xyz[:, :17, [0, 2, 1]].copy()
    pose[:, :, 2] *= -1
    shoulders = pose[pose_ok][:, [11, 12]].mean(axis=1)
    # Use frame-wise shoulder mean where pose_ok, else median
    med_sh = np.median(shoulders, axis=0)
    sh_per_frame = np.where(pose_ok[:, None], pose[:, [11, 12]].mean(axis=1), med_sh)
    pose[:, :, 1] -= sh_per_frame[:, 1:2]
    pose[:, :, 1] *= 0.4
    center = np.median(shoulders, axis=0)
    center[1] = 0
    body_scale = 350.0 / float(np.median(np.linalg.norm(pose[pose_ok, 11] - pose[pose_ok, 12], axis=1)))
    body = (pose - center) * body_scale
    body[:, :, 2] += 60.0

    raw_tracks = {}
    for side, mapped in observed.items():
        mask = hand_masks[side]
        wrist_idx = 15 if side == "L" else 16
        track = [None] * 75
        for f in range(75):
            if not mask[f]:
                continue
            anchor = body[f, wrist_idx].copy()
            anchor[0] = (mapped[f, 0, 0] - center[0]) * body_scale
            anchor[2] = (mapped[f, 0, 2] - center[2]) * body_scale + 60.0
            body[f, wrist_idx] = anchor
            pts_norm = (mapped[f] - mapped[f, :1]) * scale + anchor[None, :]
            track[f] = pts_norm.tolist()
        raw_tracks[side] = track

    pose_track = [body[f].tolist() if pose_ok[f] else None for f in range(75)]
    smooth_pose = smooth_contiguous(pose_track)
    # Apply constrain_elbows on contiguous valid pose runs
    if all(p is not None for p in smooth_pose):
        smooth_pose = constrain_elbows(smooth_pose)

    smooth_L = smooth_contiguous(raw_tracks["L"]) if "L" in raw_tracks else [None] * 75
    smooth_R = smooth_contiguous(raw_tracks["R"]) if "R" in raw_tracks else [None] * 75

    frames = []
    l_cnt = r_cnt = p_cnt = 0
    for f in range(75):
        p = smooth_pose[f]
        lh = smooth_L[f]
        rh = smooth_R[f]
        if p is not None:
            p_cnt += 1
        if lh is not None:
            l_cnt += 1
        if rh is not None:
            r_cnt += 1
        frames.append({
            "t": round(f / FPS, 5),
            "pose": p,
            "leftHand": lh,
            "rightHand": rh,
            "face": None,
            "confidence": {
                "pose": 0.95 if p is not None else 0.0,
                "left": 0.95 if lh is not None else 0.0,
                "right": 0.95 if rh is not None else 0.0,
                "face": 0.0,
            },
        })

    # Compute hand coverage and gap stats for candidate ranking
    sides_str = ("L" if l_cnt > 0 else "") + ("R" if r_cnt > 0 else "")
    return {
        "clip": {
            "version": "ugnai-motion-v1",
            "fps": FPS,
            "mirrored": False,
            "source": "upload",
            "frames": frames,
            "summary": {
                "frameCount": 75,
                "leftTrackedFrames": l_cnt,
                "rightTrackedFrames": r_cnt,
                "poseTrackedFrames": p_cnt,
                "faceTrackedFrames": 0,
            },
        },
        "meta": {
            "sample": sample_path.name,
            "sides": sides_str,
            "coverageScore": l_cnt + r_cnt,
            "leftFrames": l_cnt,
            "rightFrames": r_cnt,
            "poseFrames": p_cnt,
        },
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    summary = {}
    for folder in sorted(DATA.iterdir()):
        if not folder.is_dir():
            continue
        files = sorted(folder.glob("*.npy"))
        if not files:
            continue
        label = folder.name
        candidates = []
        errors = {}
        for sample in files:
            try:
                res = convert_sample(sample)
                candidates.append(res)
            except ValueError as exc:
                msg = str(exc)
                errors[msg] = errors.get(msg, 0) + 1

        # Prefer bilateral candidates only if >= 25% of valid samples have BOTH hands
        # meaningfully active (>= 25 frames each). This avoids preferring 1-frame noise (e.g. PLEASE_13 R=1).
        bilateral_cnt = sum(
            1
            for c in candidates
            if c["meta"]["leftFrames"] >= 25 and c["meta"]["rightFrames"] >= 25
        )
        prefer_bilateral = bilateral_cnt >= max(1, int(0.25 * len(candidates)))
        candidates.sort(
            key=lambda c: (
                1
                if (
                    prefer_bilateral
                    and c["meta"]["leftFrames"] >= 25
                    and c["meta"]["rightFrames"] >= 25
                )
                else 0,
                c["meta"]["coverageScore"] if prefer_bilateral else max(c["meta"]["leftFrames"], c["meta"]["rightFrames"]),
                -abs(c["meta"]["leftFrames"] - c["meta"]["rightFrames"]) if prefer_bilateral else -(min(c["meta"]["leftFrames"], c["meta"]["rightFrames"])),
            ),
            reverse=True,
        )

        # Save top 5 candidates per label so QA benchmark can pick the cleanest one
        # and gallery can inspect alternatives!
        saved = []
        for cand in candidates[:5]:
            stem = Path(cand["meta"]["sample"]).stem
            out_name = f"{label}__{stem}.json"
            (OUT_DIR / out_name).write_text(
                json.dumps(cand["clip"], allow_nan=False), encoding="utf-8"
            )
            saved.append({
                **cand["meta"],
                "file": f"transactional-fsl-clips/{out_name}",
            })
        summary[label] = {
            "totalFiles": len(files),
            "validCandidates": len(candidates),
            "savedTop": saved,
            "errors": errors,
        }
        top_desc = saved[0] if saved else None
        print(f"{label:12s} valid={len(candidates):2d}/{len(files):2d} top={top_desc['sample'] if top_desc else 'NONE'} sides={top_desc['sides'] if top_desc else '-'} L={top_desc['leftFrames'] if top_desc else 0} R={top_desc['rightFrames'] if top_desc else 0}")

    (OUT_DIR / "_candidates.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
