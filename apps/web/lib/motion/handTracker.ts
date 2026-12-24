import type { Vec3 } from "./types";

export type DetectedHandCandidate = {
  pts: Vec3[];
  worldPts?: Vec3[] | null;
  score: number;
  rawLabel: string; // "Left" | "Right" from MediaPipe HandLandmarker
};

export type AssignedHands = {
  leftHand: Vec3[] | null;
  rightHand: Vec3[] | null;
  leftHandWorld: Vec3[] | null;
  rightHandWorld: Vec3[] | null;
  leftConf: number;
  rightConf: number;
  /** True when a phantom duplicate detection on the same hand was suppressed. */
  duplicateSuppressed?: boolean;
};

type TrackState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tSec: number;
};

/**
 * Persistent Left/Right hand identity tracker designed for sign language crossings & occlusions.
 * Combines three signals in isotropic image-width space:
 *  1. Visibility-gated Pose wrist proximity (ignores occluded pose wrists < 0.45 visibility)
 *  2. Velocity-predicted trajectory continuity from recent frames (prevents flips during crossings)
 *  3. MediaPipe handedness classification confidence
 */
export class HandIdentityTracker {
  private prevAnatLeft: TrackState | null = null;
  private prevAnatRight: TrackState | null = null;

  reset(): void {
    this.prevAnatLeft = null;
    this.prevAnatRight = null;
  }

  assign(
    candidates: DetectedHandCandidate[],
    pose: Vec3[] | null,
    poseVisibility: number[] | null | undefined,
    aspect: number,
    tSec: number,
    mirrored: boolean,
  ): AssignedHands {
    if (candidates.length === 0) {
      return {
        leftHand: null,
        rightHand: null,
        leftHandWorld: null,
        rightHandWorld: null,
        leftConf: 0,
        rightConf: 0,
      };
    }

    const distIso = (ax: number, ay: number, bx: number, by: number) =>
      Math.hypot(ax - bx, (ay - by) * aspect);

    const hasPose = Boolean(pose && pose.length >= 17);
    const visL = hasPose ? (poseVisibility?.[15] ?? 0.85) : 0;
    const visR = hasPose ? (poseVisibility?.[16] ?? 0.85) : 0;
    const poseL = hasPose && visL >= 0.45 ? pose![15] : null;
    const poseR = hasPose && visR >= 0.45 ? pose![16] : null;

    // Predict each anatomical hand's expected position from recent trajectory (valid up to 0.35s)
    const predict = (tr: TrackState | null): [number, number] | null => {
      if (!tr) return null;
      const dt = tSec - tr.tSec;
      if (dt < 0 || dt > 0.35) return null;
      return [tr.x + tr.vx * dt * 0.6, tr.y + tr.vy * dt * 0.6];
    };
    const predL = predict(this.prevAnatLeft);
    const predR = predict(this.prevAnatRight);

    // Lower cost = better match for assigning candidate `c` to anatomical side `isAnatLeft`
    const costOf = (c: DetectedHandCandidate, isAnatLeft: boolean): number => {
      const wx = c.pts[0][0];
      const wy = c.pts[0][1];
      let cost = 0;

      // 1. Visibility-gated Pose wrist proximity (strong anchor when wrist is clearly visible;
      //    soft fallback to raw pose wrist when low-visibility so entering hands never snap across torso)
      const pWrist = isAnatLeft ? poseL : poseR;
      const pVis = isAnatLeft ? visL : visR;
      const rawPWrist = hasPose ? pose![isAnatLeft ? 15 : 16] : null;
      if (pWrist) {
        cost += distIso(wx, wy, pWrist[0], pWrist[1]) * (1.1 + 0.5 * pVis);
      } else if (rawPWrist) {
        cost += 0.05 + distIso(wx, wy, rawPWrist[0], rawPWrist[1]) * 0.85;
      } else {
        cost += 0.12;
      }

      // 2. Trajectory continuity (primary anti-swap anchor during mid-air crossings & occlusions)
      const pred = isAnatLeft ? predL : predR;
      if (pred) {
        cost += distIso(wx, wy, pred[0], pred[1]) * 2.2;
      } else {
        cost += 0.32;
      }

      // 3. Handedness classification agreement (helpful tie-breaker, scaled by MediaPipe confidence)
      const labelMatches = isAnatLeft ? c.rawLabel === "Left" : c.rawLabel === "Right";
      const labelPenalty = labelMatches ? 0 : 0.10 * Math.max(0.4, c.score);
      cost += labelPenalty;

      return cost;
    };

    let anatLeft: DetectedHandCandidate | null = null;
    let anatRight: DetectedHandCandidate | null = null;
    let duplicateSuppressed = false;

    const meanLandmarkDistIso = (a: Vec3[], b: Vec3[]): number => {
      const n = Math.min(a.length, b.length);
      if (n === 0) return Infinity;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += distIso(a[i][0], a[i][1], b[i][0], b[i][1]);
      }
      return sum / n;
    };

    const palmLenIso = (pts: Vec3[]): number =>
      Math.max(0.04, distIso(pts[0][0], pts[0][1], pts[9][0], pts[9][1]));

    // Check whether assigning candidate `c` to side `isAnatLeft` is plausibly supported
    // (prevents teleporting a resting arm when its pose wrist is far away and it has no active track).
    const isPlausibleAssignment = (c: DetectedHandCandidate, isAnatLeft: boolean): boolean => {
      const pWrist = isAnatLeft ? poseL : poseR;
      const prevTr = isAnatLeft ? predL : predR;
      if (prevTr) return true;
      if (pWrist) {
        const dPose = distIso(c.pts[0][0], c.pts[0][1], pWrist[0], pWrist[1]);
        return dPose <= 0.42;
      }
      if (hasPose) {
        const rawThis = pose![isAnatLeft ? 15 : 16];
        const rawOther = pose![isAnatLeft ? 16 : 15];
        const dThis = distIso(c.pts[0][0], c.pts[0][1], rawThis[0], rawThis[1]);
        const dOther = distIso(c.pts[0][0], c.pts[0][1], rawOther[0], rawOther[1]);
        if (dOther < 0.18 && dThis > 0.32) return false;
      }
      return true;
    };

    if (candidates.length >= 2) {
      // Take top 2 highest-confidence candidates and evaluate BOTH paired & single-hand (duplicate-suppressed) hypotheses
      const sorted = [...candidates].sort((a, b) => b.score - a.score);
      const c0 = sorted[0];
      const c1 = sorted[1];

      const pLen = Math.max(palmLenIso(c0.pts), palmLenIso(c1.pts));
      const wristGap = distIso(c0.pts[0][0], c0.pts[0][1], c1.pts[0][0], c1.pts[0][1]);
      const meanGap = meanLandmarkDistIso(c0.pts, c1.pts);
      const isNearDuplicate = meanGap / pLen < 0.55 && wristGap / pLen < 0.60;

      const c0LeftCost = costOf(c0, true);
      const c0RightCost = costOf(c0, false);
      const c0PrefersLeft = c0LeftCost <= c0RightCost;
      const otherIsLeft = !c0PrefersLeft;
      const otherPose = otherIsLeft ? poseL : poseR;
      const otherPrev = otherIsLeft ? predL : predR;
      const otherPoseNearby =
        otherPose !== null &&
        distIso(c1.pts[0][0], c1.pts[0][1], otherPose[0], otherPose[1]) < Math.max(0.20, pLen * 2.2);

      // Suppress c1 ONLY when landmark similarity shows a near-duplicate AND the other arm lacks independent evidence
      // (genuine two-hand prayer/clasp contact has both pose wrists nearby -> preserved!).
      if (isNearDuplicate && !otherPoseNearby && (!otherPrev || c0.rawLabel === c1.rawLabel)) {
        duplicateSuppressed = true;
        if (c0PrefersLeft) {
          anatLeft = c0;
        } else {
          anatRight = c0;
        }
      } else {
        const cost0L1R = c0LeftCost + costOf(c1, false);
        const cost0R1L = c0RightCost + costOf(c1, true);
        if (cost0L1R <= cost0R1L) {
          anatLeft = c0;
          if (isPlausibleAssignment(c1, false)) {
            anatRight = c1;
          } else {
            duplicateSuppressed = true;
          }
        } else {
          anatRight = c0;
          if (isPlausibleAssignment(c1, true)) {
            anatLeft = c1;
          } else {
            duplicateSuppressed = true;
          }
        }
      }
    } else {
      const c = candidates[0];
      const cL = costOf(c, true);
      const cR = costOf(c, false);
      if (cL <= cR) {
        if (isPlausibleAssignment(c, true)) anatLeft = c;
      } else {
        if (isPlausibleAssignment(c, false)) anatRight = c;
      }
    }

    const updateTrack = (
      prev: TrackState | null,
      cand: DetectedHandCandidate | null,
    ): TrackState | null => {
      if (!cand) {
        // Keep stale track briefly (up to 0.35s) for smooth occlusion reacquisition
        if (prev && tSec - prev.tSec <= 0.35 && tSec >= prev.tSec) return prev;
        return null;
      }
      const x = cand.pts[0][0];
      const y = cand.pts[0][1];
      if (prev && tSec > prev.tSec && tSec - prev.tSec <= 0.25) {
        const dt = tSec - prev.tSec;
        return {
          x,
          y,
          vx: (x - prev.x) / dt,
          vy: (y - prev.y) / dt,
          tSec,
        };
      }
      return { x, y, vx: 0, vy: 0, tSec };
    };

    this.prevAnatLeft = updateTrack(this.prevAnatLeft, anatLeft);
    this.prevAnatRight = updateTrack(this.prevAnatRight, anatRight);

    // Map anatomical hands to avatar Left/Right (mirror selfie flips viewer Left <-> Right)
    const avatarLeft = mirrored ? anatRight : anatLeft;
    const avatarRight = mirrored ? anatLeft : anatRight;

    return {
      leftHand: avatarLeft ? avatarLeft.pts : null,
      rightHand: avatarRight ? avatarRight.pts : null,
      leftHandWorld: avatarLeft?.worldPts ?? null,
      rightHandWorld: avatarRight?.worldPts ?? null,
      leftConf: avatarLeft ? avatarLeft.score : 0,
      rightConf: avatarRight ? avatarRight.score : 0,
      ...(duplicateSuppressed ? { duplicateSuppressed: true } : {}),
    };
  }
}
