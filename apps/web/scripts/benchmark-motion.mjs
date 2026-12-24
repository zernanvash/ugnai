/**
 * Comprehensive lightweight tracking benchmark for UGN.AI motion pipeline (before/after comparison).
 * Evaluates:
 *  1. Aspect-ratio depth invariance (1280x720 vs 1280x1280 — Codex repro)
 *  2. Fixed-depth edge-on palm rotation drift (75px flat vs 15px edge-on)
 *  3. Static hold jitter RMS (% of shoulder width): old 12-frame rolling window vs new One Euro LiveMotionFilter
 *  4. Fast 4-frame finger pulse peak amplitude retention & peak timing error (frames)
 *  5. Cross-body hand crossing swap count (naive MediaPipe label vs HandIdentityTracker)
 *  6. Per-frame normalization + filtering latency (mean & p95 ms, max theoretical FPS)
 */

import { performance } from "node:perf_hooks";
import { HandIdentityTracker } from "../lib/motion/handTracker.ts";
import { LiveNormalizer, normalizeClip } from "../lib/motion/normalize.ts";
import { OneEuroMotionFilter } from "../lib/motion/oneEuro.ts";

function makePose(shL = [0.65, 0.5, 0], shR = [0.35, 0.5, 0], wL = [0.68, 0.55, -0.15], wR = [0.32, 0.55, -0.15]) {
  const p = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  p[0] = [0.5, 0.3, -0.05];
  p[7] = [0.56, 0.3, 0];
  p[8] = [0.44, 0.3, 0];
  p[11] = [...shL];
  p[12] = [...shR];
  p[13] = [shL[0] + 0.04, 0.65, -0.05];
  p[14] = [shR[0] - 0.04, 0.65, -0.05];
  p[15] = [...wL];
  p[16] = [...wR];
  return p;
}

function makeHandAt(wx, wy, palmLenNorm, palmWidthNorm, curl01 = 0) {
  const h = Array.from({ length: 21 }, () => [wx, wy, 0]);
  h[0] = [wx, wy, 0];
  h[5] = [wx - palmWidthNorm * 0.5, wy - palmLenNorm * 0.92, 0];
  h[9] = [wx, wy - palmLenNorm, 0];
  h[13] = [wx + palmWidthNorm * 0.25, wy - palmLenNorm * 0.94, 0];
  h[17] = [wx + palmWidthNorm * 0.5, wy - palmLenNorm * 0.85, 0];
  const ext = 1 - curl01 * 0.72;
  h[10] = [wx, wy - palmLenNorm * (1 + 0.35 * ext), -0.01 * curl01];
  h[11] = [wx, wy - palmLenNorm * (1 + 0.60 * ext), -0.025 * curl01];
  h[12] = [wx, wy - palmLenNorm * (1 + 0.82 * ext), -0.04 * curl01];
  return h;
}

// 1. Codex aspect-ratio & edge-on palm foreshortening repro
function evalCodexDepthRepro() {
  const runCase = (width, height, palmWidthPx) => {
    const pose = makePose([0.65, 0.5, 0], [0.35, 0.5, 0], [0.5, 0.5, 0], [0.35, 0.5, 0]);
    const h = Array.from({ length: 21 }, () => [0.5, 0.5, 0]);
    h[9][1] -= 90 / height;
    h[5][0] -= palmWidthPx / (2 * width);
    h[17][0] += palmWidthPx / (2 * width);
    const clip = normalizeClip(
      [{ t: 0, videoWidth: width, videoHeight: height, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } }],
      { fps: 30, mirrored: false, source: "webcam", videoWidth: width, videoHeight: height },
    );
    return clip.frames[0].leftHand[0][1];
  };

  const d720 = runCase(1280, 720, 75);
  const d1280 = runCase(1280, 1280, 75);
  const dEdge = runCase(1280, 720, 15);
  return {
    depth_1280x720_flat75: Number(d720.toFixed(2)),
    depth_1280x1280_flat75: Number(d1280.toFixed(2)),
    aspectErrorUnits: Number(Math.abs(d720 - d1280).toFixed(2)),
    depth_720p_edge15: Number(dEdge.toFixed(2)),
    edgeRotationDriftUnits: Number(Math.abs(d720 - dEdge).toFixed(2)),
  };
}

// 2. Static hold jitter & latency: old rolling-12 window vs new O(1) One Euro LiveMotionFilter
function evalLiveFiltering() {
  const noise = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * 0.004;
  const rawHold = [];
  for (let i = 0; i < 90; i++) {
    const pose = makePose();
    const h = makeHandAt(0.65 + noise(i, 1), 0.5 + noise(i, 2), 90 / 720, 75 / 1280, 0);
    rawHold.push({ t: i / 30, videoWidth: 1280, videoHeight: 720, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } });
  }

  // Old 12-frame rolling normalizeClip
  const oldTimes = [];
  const win = [];
  const oldX = [];
  for (const r of rawHold) {
    const t0 = performance.now();
    win.push(r);
    if (win.length > 12) win.shift();
    const norm = normalizeClip(win, { fps: 30, mirrored: false, source: "webcam", videoWidth: 1280, videoHeight: 720 });
    oldTimes.push(performance.now() - t0);
    oldX.push(norm.frames[norm.frames.length - 1].leftHand[0][0]);
  }

  // New O(1) LiveNormalizer + One Euro adaptive filter
  const liveNorm = new LiveNormalizer();
  const liveFilter = new OneEuroMotionFilter();
  const newTimes = [];
  const newX = [];
  for (const r of rawHold) {
    const t0 = performance.now();
    const f = liveFilter.filter(liveNorm.normalize(r, false));
    newTimes.push(performance.now() - t0);
    newX.push(f.leftHand[0][0]);
  }

  const rmsPct = (arr) => {
    const tail = arr.slice(10); // skip initial warmup
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    const rms = Math.sqrt(tail.reduce((a, b) => a + (b - mean) ** 2, 0) / tail.length);
    return Number(((rms / 350) * 100).toFixed(3));
  };
  const p95 = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    return Number(s[Math.floor(s.length * 0.95)].toFixed(3));
  };

  // Fast 4-frame open->claw->open finger pulse (frames 20..24) through One Euro
  const pulseNorm = new LiveNormalizer();
  const pulseFilter = new OneEuroMotionFilter();
  const rawPulse = [];
  const oneEuroTips = [];
  const tipDist = (h) => Math.hypot(h[12][0] - h[0][0], h[12][1] - h[0][1], h[12][2] - h[0][2]);
  for (let i = 0; i < 45; i++) {
    const curl = i >= 20 && i <= 24 ? Math.sin(((i - 20) / 4) * Math.PI) : 0;
    const pose = makePose();
    const h = makeHandAt(0.65, 0.5, 90 / 720, 75 / 1280, curl);
    const rf = { t: i / 30, videoWidth: 1280, videoHeight: 720, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } };
    rawPulse.push(rf);
    const out = pulseFilter.filter(pulseNorm.normalize(rf, false));
    oneEuroTips.push(tipDist(out.leftHand));
  }
  const baseExt = oneEuroTips[10];
  let minExt = Infinity;
  let minIdx = 0;
  for (let i = 15; i <= 30; i++) {
    if (oneEuroTips[i] < minExt) {
      minExt = oneEuroTips[i];
      minIdx = i;
    }
  }
  // True unfiltered drop at frame 22
  const rawBase = Math.hypot(rawPulse[10].leftHand[12][0] - rawPulse[10].leftHand[0][0], (rawPulse[10].leftHand[12][1] - rawPulse[10].leftHand[0][1]) * (720 / 1280));
  const rawMin = Math.hypot(rawPulse[22].leftHand[12][0] - rawPulse[22].leftHand[0][0], (rawPulse[22].leftHand[12][1] - rawPulse[22].leftHand[0][1]) * (720 / 1280));
  const trueDropRatio = (rawBase - rawMin) / rawBase;
  const obsDropRatio = (baseExt - minExt) / baseExt;

  return {
    rolling12_holdJitterPctShoulder: rmsPct(oldX),
    oneEuro_holdJitterPctShoulder: rmsPct(newX),
    rolling12_p95Ms: p95(oldTimes),
    oneEuro_p95Ms: p95(newTimes),
    speedupFactor: Number((p95(oldTimes) / Math.max(0.001, p95(newTimes))).toFixed(1)),
    oneEuro_fastPulseRetentionPct: Number(((obsDropRatio / trueDropRatio) * 100).toFixed(1)),
    oneEuro_fastPulsePeakTimingErrFrames: Math.abs(minIdx - 22),
  };
}

// 3. Cross-body crossing with MediaPipe handedness flip & low-visibility pose wrist occlusion
function evalCrossBodyIdentity() {
  const tracker = new HandIdentityTracker();
  let naiveSwaps = 0;
  let trackerSwaps = 0;

  for (let i = 0; i < 40; i++) {
    // True anatomical Left hand moves smoothly across body from x=0.72 -> x=0.32
    const xL = 0.72 - (i / 39) * 0.40;
    const yL = 0.45;
    // Simulate MediaPipe handedness label flipping to "Right" during crossing (frames 15..28)
    const mpLabel = i >= 15 && i <= 28 ? "Right" : "Left";
    if (mpLabel !== "Left") naiveSwaps++;

    // Simulate Pose wrist 15 dropping to low visibility during overlap (frames 18..24) while pose 16 sits nearby
    const pose = makePose([0.65, 0.5, 0], [0.35, 0.5, 0], [xL, yL, -0.1], [0.38, 0.48, -0.1]);
    const vis = Array.from({ length: 17 }, () => 0.9);
    if (i >= 18 && i <= 24) vis[15] = 0.2;

    const assigned = tracker.assign(
      [{ pts: makeHandAt(xL, yL, 0.12, 0.06, 0), score: 0.88, rawLabel: mpLabel }],
      pose,
      vis,
      720 / 1280,
      i / 30,
      false,
    );
    if (!assigned.leftHand || assigned.rightHand) trackerSwaps++;
  }

  return {
    totalFrames: 40,
    naiveMediaPipeLabelSwaps: naiveSwaps,
    persistentTrackerSwaps: trackerSwaps,
  };
}

console.log("=== UGN.AI MOTION PIPELINE BENCHMARK (AFTER) ===");
console.log("1. Aspect Ratio & Edge-On Rotation:", JSON.stringify(evalCodexDepthRepro(), null, 2));
console.log("2. Live Filtering (Rolling-12 vs One Euro):", JSON.stringify(evalLiveFiltering(), null, 2));
console.log("3. Cross-Body Hand Identity:", JSON.stringify(evalCrossBodyIdentity(), null, 2));
