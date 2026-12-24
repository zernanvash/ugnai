import type {
  FacialWeights,
  MotionClip,
  MotionFrame,
  RawLandmarkFrame,
  Vec3,
} from "./types";

const SG7 = [-2, 3, 6, 7, 6, 3, -2].map((w) => w / 21);

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round5(v: number): number {
  return Math.round(v * 100000) / 100000;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Map MediaPipe FaceLandmarker 52 ARKit blendshapes onto the 11 Schoolboy facial shape keys.
 * Reusable by both video-upload reconstruction and live webcam practice.
 */
export function mapBlendshapesToSchoolboy(
  categories: Array<{ categoryName: string; score: number }> | undefined,
): FacialWeights | null {
  if (!categories || categories.length === 0) return null;
  const m = new Map<string, number>();
  for (const c of categories) m.set(c.categoryName, c.score);
  const g = (name: string) => m.get(name) ?? 0;

  const browRaiseL = clamp01((g("browOuterUpLeft") + g("browInnerUp")) * 0.95);
  const browRaiseR = clamp01((g("browOuterUpRight") + g("browInnerUp")) * 0.95);
  const browFurrowL = clamp01(g("browDownLeft") * 1.25);
  const browFurrowR = clamp01(g("browDownRight") * 1.25);
  const eyeBlinkL = clamp01(g("eyeBlinkLeft") * 1.3);
  const eyeBlinkR = clamp01(g("eyeBlinkRight") * 1.3);
  const gazeLeft = clamp01((g("eyeLookOutLeft") + g("eyeLookInRight")) * 0.75);
  const gazeRight = clamp01((g("eyeLookOutRight") + g("eyeLookInLeft")) * 0.75);
  const mouthOpen = clamp01(g("jawOpen") * 1.55);
  const mouthSmile = clamp01((g("mouthSmileLeft") + g("mouthSmileRight")) * 0.95);
  const mouthFlat = clamp01(g("mouthPressLeft") * 0.55 + g("mouthPressRight") * 0.55);
  const mouthPucker = clamp01(g("mouthPucker") * 1.25);
  const cheekPuff = clamp01(g("cheekPuff") * 1.35);
  const eyeWideL = clamp01(g("eyeWideLeft") * 1.2);
  const eyeWideR = clamp01(g("eyeWideRight") * 1.2);
  const browSqueeze = clamp01((g("browDownLeft") + g("browDownRight")) * 0.65);

  return {
    brow_raise_L: round5(browRaiseL),
    brow_raise_R: round5(browRaiseR),
    brow_furrow_L: round5(browFurrowL),
    brow_furrow_R: round5(browFurrowR),
    eye_blink_L: round5(eyeBlinkL),
    eye_blink_R: round5(eyeBlinkR),
    gaze_left: round5(gazeLeft),
    gaze_right: round5(gazeRight),
    mouth_open: round5(mouthOpen),
    mouth_smile: round5(mouthSmile),
    mouth_flat: round5(mouthFlat),
    mouth_pucker: round5(mouthPucker),
    cheek_puff: round5(cheekPuff),
    eye_wide_L: round5(eyeWideL),
    eye_wide_R: round5(eyeWideR),
    brow_squeeze: round5(browSqueeze),
  };
}

/**
 * Centered 7-point quadratic Savitzky-Golay filter applied ONLY across contiguous
 * non-null runs so missing frames are preserved honestly and never fabricated.
 */
export function smoothLandmarkTrack(track: Array<Vec3[] | null>): Array<Vec3[] | null> {
  const out: Array<Vec3[] | null> = new Array(track.length).fill(null);
  let start = 0;
  while (start < track.length) {
    if (!track[start]) {
      start++;
      continue;
    }
    let end = start;
    while (end < track.length && track[end]) end++;
    const runLen = end - start;
    const nPts = track[start]!.length;
    if (runLen < 3) {
      for (let i = start; i < end; i++) out[i] = track[i];
    } else {
      for (let i = 0; i < runLen; i++) {
        const framePts: Vec3[] = [];
        for (let p = 0; p < nPts; p++) {
          let sx = 0, sy = 0, sz = 0;
          for (let k = -3; k <= 3; k++) {
            const idx = start + Math.max(0, Math.min(runLen - 1, i + k));
            const pt = track[idx]![p];
            const w = SG7[k + 3];
            sx += pt[0] * w;
            sy += pt[1] * w;
            sz += pt[2] * w;
          }
          framePts.push([round5(sx), round5(sy), round5(sz)]);
        }
        out[start + i] = framePts;
      }
    }
    start = end;
  }
  return out;
}

export type NormalizeMeta = {
  fps: number;
  mirrored: boolean;
  source: "upload" | "webcam";
  videoWidth?: number;
  videoHeight?: number;
};

export type NormalizationCalibration = {
  aspect: number;
  xSign: 1 | -1;
  centerX: number;
  centerZ: number;
  bodyScale: number;
  handScale: number;
};

/**
 * Resolve isotropic aspect ratio (height / width) so normalized image X and Y
 * share the exact same width-unit scale across 16:9, 4:3, 1:1, and 9:16 streams.
 */
export function resolveAspectRatio(
  videoWidth?: number,
  videoHeight?: number,
): number {
  if (videoWidth && videoHeight && videoWidth > 0 && videoHeight > 0) {
    return videoHeight / videoWidth;
  }
  return 1;
}

/**
 * O(1) incremental live calibration for webcam streams (replaces 12-frame rolling normalizeClip).
 * Smoothly tracks shoulder center, shoulder width, and hand chain scale without window drift.
 */
export class LiveNormalizer {
  private cal: NormalizationCalibration | null = null;
  private mirrored = true;

  reset(): void {
    this.cal = null;
  }

  normalize(raw: RawLandmarkFrame, mirrored: boolean): MotionFrame {
    if (mirrored !== this.mirrored) {
      this.mirrored = mirrored;
      this.cal = null;
    }
    const aspect = resolveAspectRatio(raw.videoWidth, raw.videoHeight);
    const xSign: 1 | -1 = mirrored ? -1 : 1;
    const toWorldRaw = (p: Vec3): Vec3 => [p[0] * xSign, p[2], -p[1] * aspect];

    if (!this.cal) {
      this.cal = {
        aspect,
        xSign,
        centerX: 0.5 * xSign,
        centerZ: -0.45 * aspect,
        bodyScale: 1000,
        handScale: 900,
      };
    } else {
      this.cal.aspect = aspect;
      this.cal.xSign = xSign;
    }

    if (raw.pose && raw.pose.length >= 17) {
      const lSh = toWorldRaw(raw.pose[11]);
      const rSh = toWorldRaw(raw.pose[12]);
      const cx = (lSh[0] + rSh[0]) * 0.5;
      const cz = (lSh[2] + rSh[2]) * 0.5;
      const sw = Math.hypot(lSh[0] - rSh[0], lSh[1] - rSh[1], lSh[2] - rSh[2]);
      if (sw > 0.05) {
        const targetBodyScale = 350 / sw;
        const alpha = this.cal.bodyScale === 1000 ? 1.0 : 0.06;
        this.cal.centerX += (cx - this.cal.centerX) * alpha;
        this.cal.centerZ += (cz - this.cal.centerZ) * alpha;
        this.cal.bodyScale += (targetBodyScale - this.cal.bodyScale) * alpha;
      }
    }

    for (const hand of [raw.leftHand, raw.rightHand]) {
      if (hand && hand.length === 21) {
        const mapped = hand.map(toWorldRaw);
        const chain =
          dist3(mapped[0], mapped[9]) +
          dist3(mapped[9], mapped[10]) +
          dist3(mapped[10], mapped[11]) +
          dist3(mapped[11], mapped[12]);
        if (chain > 0.02) {
          const targetHandScale = (95 + 44 + 29 + 20) / chain;
          const alpha = this.cal.handScale === 900 ? 1.0 : 0.04;
          this.cal.handScale += (targetHandScale - this.cal.handScale) * alpha;
        }
      }
    }

    return normalizeSingleFrame(raw, this.cal, mirrored);
  }
}

/**
 * Normalize a single RawLandmarkFrame using an existing calibration (O(1) for live webcam).
 * Uses isotropic width-unit coordinates and rotation-invariant palm-length optical depth
 * so aspect ratio changes and edge-on palm rotations introduce zero depth drift.
 */
export function normalizeSingleFrame(
  f: RawLandmarkFrame,
  cal: NormalizationCalibration,
  mirrored: boolean,
): MotionFrame {
  const { aspect, xSign, centerX, centerZ, bodyScale, handScale } = cal;
  const toWorldRaw = (p: Vec3): Vec3 => [p[0] * xSign, p[2], -p[1] * aspect];
  const distIso2D = (a: Vec3, b: Vec3): number =>
    Math.hypot(a[0] - b[0], (a[1] - b[1]) * aspect);

  let normPose: Vec3[] | null = null;
  if (f.pose && f.pose.length >= 17) {
    const mapped = f.pose.slice(0, 17).map(toWorldRaw);
    const shY = (mapped[11][1] + mapped[12][1]) / 2;
    normPose = mapped.map(([x, y, z]) => [
      round5((x - centerX) * bodyScale),
      round5((y - shY) * 0.65 * bodyScale),
      round5((z - centerZ) * bodyScale + 60),
    ]);
  }

  const shWidthIso =
    f.pose && f.pose.length >= 13
      ? distIso2D(f.pose[11], f.pose[12])
      : 0.30;

  const normalizeHand = (
    hand: Vec3[] | null,
    handWorld: Vec3[] | null | undefined,
    wristPoseIdx: number,
  ): Vec3[] | null => {
    if (!hand || hand.length !== 21) return null;
    const mapped = hand.map(toWorldRaw);
    const w0 = mapped[0];

    // Pitch- and yaw-invariant isotropic optical depth:
    // When metric 3D worldLandmarks are available, compute exact focal scale (d_img / d_world_xy)
    // summed over all 4 rigid palm chords (0->5, 0->9, 0->17, 5->17).
    // Even if the palm pitches 80 deg toward the camera (0->9 end-on), 5->17 stays perpendicular;
    // even if it yaws 80 deg edge-on (5->17 end-on), 0->9 stays perpendicular!
    const palmLenIso = Math.max(
      distIso2D(hand[0], hand[9]),
      distIso2D(hand[0], hand[5]) * 1.02,
    );
    const palmWidthIso = distIso2D(hand[5], hand[17]);
    const shoulderFocalScale = shWidthIso > 1e-3 ? shWidthIso / 0.36 : 0.83;

    let depthScaleRatio = 1.0;
    if (handWorld && handWorld.length === 21) {
      const chords: Array<[number, number]> = [
        [0, 5],
        [0, 9],
        [0, 17],
        [5, 17],
      ];
      let sumImg = 0;
      let sumWorldXY = 0;
      for (const [a, b] of chords) {
        const wXY = Math.hypot(
          handWorld[b][0] - handWorld[a][0],
          handWorld[b][1] - handWorld[a][1],
        );
        // Only include chords with meaningful image-plane projection (> 1.5 cm)
        if (wXY > 0.015) {
          sumImg += distIso2D(hand[a], hand[b]);
          sumWorldXY += wXY;
        }
      }
      if (sumWorldXY > 0.04) {
        const handFocalScale = sumImg / sumWorldXY;
        depthScaleRatio = handFocalScale / Math.max(shoulderFocalScale, 1e-3);
      }
    } else {
      // Fallback when worldLandmarks are absent: take the max of normalized length & width
      // so pitching forward (length shrinks, width stays) OR yawing edge-on (width shrinks, length stays)
      // both stay resilient!
      const lenScale = palmLenIso / 0.088;
      const widScale = palmWidthIso / 0.074;
      depthScaleRatio = Math.max(lenScale, widScale) / Math.max(shoulderFocalScale, 1e-3);
    }

    // depthScaleRatio = Z_shoulders / Z_hand:
    //   1.00 = at shoulder plane (chest/chin) -> opticalY = -240
    //   1.20 = normal signing plane (z ≈ 0.75m) -> opticalY = -310
    //   2.20 = full straight-arm forward reach toward webcam (z ≈ 0.40m) -> opticalY = -660
    const opticalDepth01 = Math.max(-0.15, Math.min(1.25, (depthScaleRatio - 1.0) / 1.2));
    const opticalY = -240 - opticalDepth01 * 420;

    const poseVis = f.poseVisibility?.[wristPoseIdx] ?? 0.85;
    const poseY = normPose && poseVis >= 0.45 ? normPose[wristPoseIdx][1] : opticalY;
    // Trust exact focal-scale optical depth strongly (82%) when worldLandmarks are present
    const optWeight = normPose && poseVis >= 0.45 ? (handWorld ? 0.82 : 0.75) : 1.0;
    const anchorY = opticalY * optWeight + poseY * (1 - optWeight);
    const anchorX = (w0[0] - centerX) * bodyScale;
    const anchorZ = (w0[2] - centerZ) * bodyScale + 60;

    // Prefer MediaPipe metric 3D worldLandmarks (meters -> mm) for perspective-free finger directions
    // when available, anchored to our body-relative wrist position!
    if (handWorld && handWorld.length === 21) {
      const wWorld = handWorld[0];
      return handWorld.map(([wx, wy, wz]) => [
        round5((wx - wWorld[0]) * xSign * 1000 + anchorX),
        round5((wz - wWorld[2]) * 1000 + anchorY),
        round5(-(wy - wWorld[1]) * 1000 + anchorZ),
      ]);
    }

    return mapped.map(([x, y, z]) => [
      round5((x - w0[0]) * handScale + anchorX),
      round5((y - w0[1]) * handScale + anchorY),
      round5((z - w0[2]) * handScale + anchorZ),
    ]);
  };

  const leftWristIdx = mirrored ? 16 : 15;
  const rightWristIdx = mirrored ? 15 : 16;

  return {
    t: round5(f.t),
    pose: normPose,
    ...(f.poseVisibility ? { poseVisibility: f.poseVisibility } : {}),
    leftHand: normalizeHand(f.leftHand, f.leftHandWorld, leftWristIdx),
    rightHand: normalizeHand(f.rightHand, f.rightHandWorld, rightWristIdx),
    face: f.face,
    confidence: f.confidence,
  };
}

/**
 * Normalize raw MediaPipe image-space landmarks into UGN.AI's canonical signing coordinate space
 * (+X = signer's Left, -Y = forward toward camera, +Z = up), using isotropic width-unit geometry.
 */
export function normalizeClip(
  rawFrames: RawLandmarkFrame[],
  meta: NormalizeMeta,
): MotionClip {
  const xSign: 1 | -1 = meta.mirrored ? -1 : 1;
  const firstDims = rawFrames.find((f) => f.videoWidth && f.videoHeight);
  const videoWidth = meta.videoWidth ?? firstDims?.videoWidth;
  const videoHeight = meta.videoHeight ?? firstDims?.videoHeight;
  const aspect = resolveAspectRatio(videoWidth, videoHeight);

  // Map image-space (x right, y down, z depth) -> isotropic signing space (x, y_depth, -y * aspect)
  const toWorldRaw = (p: Vec3): Vec3 => [p[0] * xSign, p[2], -p[1] * aspect];

  // Compute robust shoulder center and shoulder width across all frames with pose
  const shoulderCentersX: number[] = [];
  const shoulderCentersZ: number[] = [];
  const shoulderWidths: number[] = [];
  const handChainLengths: number[] = [];

  for (const f of rawFrames) {
    if (f.pose && f.pose.length >= 17) {
      const lSh = toWorldRaw(f.pose[11]);
      const rSh = toWorldRaw(f.pose[12]);
      shoulderCentersX.push((lSh[0] + rSh[0]) / 2);
      shoulderCentersZ.push((lSh[2] + rSh[2]) / 2);
      const sw = dist3(lSh, rSh);
      if (sw > 1e-4) shoulderWidths.push(sw);
    }
    for (const hand of [f.leftHand, f.rightHand]) {
      if (hand && hand.length === 21) {
        const mapped = hand.map(toWorldRaw);
        const chain =
          dist3(mapped[0], mapped[9]) +
          dist3(mapped[9], mapped[10]) +
          dist3(mapped[10], mapped[11]) +
          dist3(mapped[11], mapped[12]);
        if (chain > 1e-4) handChainLengths.push(chain);
      }
    }
  }

  const centerX = shoulderCentersX.length ? median(shoulderCentersX) : 0.5 * xSign;
  const centerZ = shoulderCentersZ.length ? median(shoulderCentersZ) : -0.45 * aspect;
  const bodyScale = shoulderWidths.length ? 350 / median(shoulderWidths) : 1000;
  const medianHandChain = handChainLengths.length ? median(handChainLengths) : 0.21;
  const handScale = handChainLengths.length
    ? (95 + 44 + 29 + 20) / medianHandChain
    : 900;

  const cal: NormalizationCalibration = {
    aspect,
    xSign,
    centerX,
    centerZ,
    bodyScale,
    handScale,
  };

  const rawPoseTrack: Array<Vec3[] | null> = [];
  const rawLeftTrack: Array<Vec3[] | null> = [];
  const rawRightTrack: Array<Vec3[] | null> = [];

  for (const f of rawFrames) {
    const nf = normalizeSingleFrame(f, cal, meta.mirrored);
    rawPoseTrack.push(nf.pose);
    rawLeftTrack.push(nf.leftHand);
    rawRightTrack.push(nf.rightHand);
  }

  const smoothPose = smoothLandmarkTrack(rawPoseTrack);
  const smoothLeft = smoothLandmarkTrack(rawLeftTrack);
  const smoothRight = smoothLandmarkTrack(rawRightTrack);

  let leftTrackedFrames = 0;
  let rightTrackedFrames = 0;
  let poseTrackedFrames = 0;
  let faceTrackedFrames = 0;

  const frames: MotionFrame[] = rawFrames.map((f, i) => {
    if (smoothPose[i]) poseTrackedFrames++;
    if (smoothLeft[i]) leftTrackedFrames++;
    if (smoothRight[i]) rightTrackedFrames++;
    if (f.face) faceTrackedFrames++;
    return {
      t: round5(f.t),
      pose: smoothPose[i],
      ...(f.poseVisibility ? { poseVisibility: f.poseVisibility } : {}),
      leftHand: smoothLeft[i],
      rightHand: smoothRight[i],
      face: f.face,
      confidence: f.confidence,
    };
  });

  return {
    version: "ugnai-motion-v1",
    fps: meta.fps,
    mirrored: meta.mirrored,
    source: meta.source,
    ...(videoWidth ? { videoWidth } : {}),
    ...(videoHeight ? { videoHeight } : {}),
    frames,
    summary: {
      frameCount: frames.length,
      leftTrackedFrames,
      rightTrackedFrames,
      poseTrackedFrames,
      faceTrackedFrames,
    },
  };
}
