import type { MotionFrame, Vec3 } from "./types";

export const assessmentCandidates = ["hello", "thanks", "one", "two", "three"];

// Measurements are for reference review. They cannot establish linguistic accuracy.
function bend(a: Vec3, b: Vec3, c: Vec3) {
  const x = b.map((v, i) => v - a[i]);
  const y = c.map((v, i) => v - b[i]);
  const lengths = Math.hypot(...x) * Math.hypot(...y);
  if (lengths < 1e-6) return NaN;
  const cos = x.reduce((sum, v, i) => sum + v * y[i], 0) / lengths;
  return Math.acos(Math.min(1, Math.max(-1, cos))) * 180 / Math.PI;
}

export function handTrack(frames: MotionFrame[], side: "left" | "right") {
  // Archive clips include leading/trailing rest. Keep the longest continuous
  // observation, never combine separate tracks across a dropout.
  let rows: number[][] = [];
  let run: number[][] = [];
  let last = -Infinity;
  let lastIndex = -1;
  for (const [index, frame] of frames.entries()) {
    const hand = side === "left" ? frame.leftHand : frame.rightHand;
    const a = frame.pose?.[11], b = frame.pose?.[12];
    if (!a || !b || hand?.length !== 21 || !(frame.confidence.pose >= .45) ||
        !(frame.confidence[side] >= .45) || (frame.poseVisibility &&
        !(frame.poseVisibility[11] >= .45 && frame.poseVisibility[12] >= .45))) continue;
    const width = Math.hypot(a[0] - b[0], a[2] - b[2]);
    if (!(width > 1e-6)) continue;
    const row = [
      (hand[0][0] - (a[0] + b[0]) / 2) / width,
      (hand[0][2] - (a[2] + b[2]) / 2) / width,
      ...[6, 10, 14, 18].map(i => bend(hand[i-1], hand[i], hand[i+1])),
    ];
    if (!row.every(Number.isFinite) || !Number.isFinite(frame.t)) continue;
    if (index !== lastIndex + 1 || frame.t <= last || frame.t - last > 0.12) run = [];
    lastIndex = index;
    last = frame.t;
    run.push([...row, index]);
    if (run.length > rows.length) rows = run;
  }
  return rows.length >= 8 ? rows : null;
}

export function measureHand(frames: MotionFrame[], side: "left" | "right") {
  const rows = handTrack(frames, side);
  if (!rows) return null;
  const quantile = (col: number, p: number) => {
    const sorted = rows.map(row => row[col]).sort((x,y) => x-y);
    return sorted[Math.floor((sorted.length - 1) * p)];
  };
  return {
    observed: rows.length,
    horizontalSpan: quantile(0,.9) - quantile(0,.1),
    verticalSpan: quantile(1,.9) - quantile(1,.1),
    height: quantile(1,.5),
    fingerBend: [2,3,4,5].map(i => Math.round(quantile(i,.5))),
  };
}
