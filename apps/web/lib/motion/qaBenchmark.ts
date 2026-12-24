import * as THREE from "three";
import type { ConstraintReport } from "./retargetThree";
import type { MotionClip, MotionFrame, Vec3 } from "./types";

const CORE_6_BONES = [
  "mixamorig:LeftArm",
  "mixamorig:LeftForeArm",
  "mixamorig:LeftHand",
  "mixamorig:RightArm",
  "mixamorig:RightForeArm",
  "mixamorig:RightHand",
];

const AUX_BONES = [
  "mixamorig:Spine1",
  "mixamorig:Spine2",
  "mixamorig:Neck",
  "mixamorig:Head",
  "mixamorig:LeftShoulder",
  "mixamorig:LeftForeArmRoll",
  "mixamorig:RightShoulder",
  "mixamorig:RightForeArmRoll",
];

const FINGER_BONES: string[] = [];
for (const side of ["Left", "Right"]) {
  for (const digit of ["HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky"]) {
    for (let j = 1; j <= 3; j++) {
      FINGER_BONES.push(`mixamorig:${side}${digit}${j}`);
    }
  }
}

function quatAngleDeg(a: THREE.Quaternion, b: THREE.Quaternion): number {
  const dot = Math.min(1, Math.max(0, Math.abs(a.dot(b))));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

export type RetargeterLike = {
  reset?(): void;
  applyFrame(frame: MotionFrame, mirrored?: boolean): void;
  getLastConstraintReport(): ConstraintReport;
};

export type QaClassification =
  | "Ready for visual review"
  | "Needs adjustment"
  | "Tracking failed"
  | "Insufficient source information"
  | "Blocked";

export type QaBenchmarkReport = {
  classification: QaClassification;
  score: number;
  retargetSuccess: boolean;
  nonFiniteLandmarkCount: number;
  nonFiniteMatrixCount: number;
  frameCount: number;
  fps: number;
  durationSec: number;
  timingErrorRatio: number;
  nonMonotonicFrames: number;
  duplicateTimestampFrames: number;
  poseTrackedRatio: number;
  leftTrackedRatio: number;
  rightTrackedRatio: number;
  faceTrackedRatio: number;
  activeHandFrames: number;
  longestLeftGapFrames: number;
  longestRightGapFrames: number;
  maxGapFrames: number;
  leftRightSwapFrames: number;
  maxWristJumpCm: number;
  wristJumpEvents: number;
  maxTipJumpCm: number;
  wristJitterRmsCm: number;
  tipJitterRmsCm: number;
  wristPathLengthCm: number;
  fingerCurlRangeDeg: number;
  hasMovement: boolean;
  clampedFrames: number;
  heavyClampFrames: number;
  wristClampFrames: number;
  fingerClampFrames: number;
  maxClampDeg: number;
  p95ClampDeg: number;
  maxWristClampDeg: number;
  maxFingerClampDeg: number;
  maxArmExtensionPct: number;
  overextendedFrames: number;
  core6PeakDeg: number;
  core6PeakBone: string;
  core6PeakFrame1: number;
  core6StepsOver45Count: number;
  auxPeakDeg: number;
  fingerPeakDeg: number;
  seekConsistencyMaxDeg: number;
  constraintReasons: string[];
  issues: string[];
};

function isFiniteVec3List(pts: Vec3[] | null | undefined, expectedLen: number): number {
  if (!pts) return 0;
  let bad = 0;
  if (pts.length !== expectedLen) bad++;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      bad++;
    }
  }
  return bad;
}

function longestNullGap(flags: boolean[]): number {
  let maxGap = 0;
  let cur = 0;
  let sawTrue = false;
  for (const ok of flags) {
    if (ok) {
      sawTrue = true;
      if (cur > maxGap) maxGap = cur;
      cur = 0;
    } else if (sawTrue) {
      cur++;
    }
  }
  return maxGap;
}

function computeJitterRmsCm(points: Array<THREE.Vector3 | null>): number {
  const accels: number[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    if (!p0 || !p1 || !p2) continue;
    const ddx = (p2.x - 2 * p1.x + p0.x) * 100;
    const ddy = (p2.y - 2 * p1.y + p0.y) * 100;
    const ddz = (p2.z - 2 * p1.z + p0.z) * 100;
    accels.push(ddx * ddx + ddy * ddy + ddz * ddz);
  }
  if (accels.length === 0) return 0;
  const meanSq = accels.reduce((a, b) => a + b, 0) / accels.length;
  return Number(Math.sqrt(meanSq).toFixed(3));
}

function boneWorldPos(root: THREE.Object3D, name: string): THREE.Vector3 | null {
  const obj = root.getObjectByName(name);
  if (!obj) return null;
  const v = new THREE.Vector3();
  obj.getWorldPosition(v);
  return v;
}

/**
 * Evaluate a normalized MotionClip directly through the real SchoolboyRetargeter
 * against the actual Habi 3D bone hierarchy.
 */
export function evaluateClipAgainstHabi(
  clip: MotionClip,
  buildSkeleton: () => THREE.Group,
  createRetargeter: (root: THREE.Object3D) => RetargeterLike,
): QaBenchmarkReport {
  const frames = Array.isArray(clip?.frames) ? clip.frames : [];
  const frameCount = frames.length;
  const fps = clip?.fps || 24;

  if (frameCount === 0) {
    return {
      classification: "Insufficient source information",
      score: 0,
      retargetSuccess: false,
      nonFiniteLandmarkCount: 0,
      nonFiniteMatrixCount: 0,
      frameCount: 0,
      fps,
      durationSec: 0,
      timingErrorRatio: 1,
      nonMonotonicFrames: 0,
      duplicateTimestampFrames: 0,
      poseTrackedRatio: 0,
      leftTrackedRatio: 0,
      rightTrackedRatio: 0,
      faceTrackedRatio: 0,
      activeHandFrames: 0,
      longestLeftGapFrames: 0,
      longestRightGapFrames: 0,
      maxGapFrames: 0,
      leftRightSwapFrames: 0,
      maxWristJumpCm: 0,
      wristJumpEvents: 0,
      maxTipJumpCm: 0,
      wristJitterRmsCm: 0,
      tipJitterRmsCm: 0,
      wristPathLengthCm: 0,
      fingerCurlRangeDeg: 0,
      hasMovement: false,
      clampedFrames: 0,
      heavyClampFrames: 0,
      wristClampFrames: 0,
      fingerClampFrames: 0,
      maxClampDeg: 0,
      p95ClampDeg: 0,
      maxWristClampDeg: 0,
      maxFingerClampDeg: 0,
      maxArmExtensionPct: 0,
      overextendedFrames: 0,
      core6PeakDeg: 0,
      core6PeakBone: "",
      core6PeakFrame1: 0,
      core6StepsOver45Count: 0,
      auxPeakDeg: 0,
      fingerPeakDeg: 0,
      seekConsistencyMaxDeg: 0,
      constraintReasons: [],
      issues: ["Empty motion clip (0 frames)."],
    };
  }

  const root = buildSkeleton();
  const retargeter = createRetargeter(root);

  let nonFiniteLandmarkCount = 0;
  let nonFiniteMatrixCount = 0;
  let retargetSuccess = true;
  let nonMonotonicFrames = 0;
  let duplicateTimestampFrames = 0;
  let poseTracked = 0;
  let leftTracked = 0;
  let rightTracked = 0;
  let faceTracked = 0;
  let activeHandFrames = 0;
  let leftRightSwapFrames = 0;

  let clampedFrames = 0;
  let heavyClampFrames = 0;
  let wristClampFrames = 0;
  let fingerClampFrames = 0;
  let maxClampDeg = 0;
  const activeClampDegs: number[] = [];
  let maxWristClampDeg = 0;
  let maxFingerClampDeg = 0;
  let maxArmExtensionPct = 0;
  let overextendedFrames = 0;
  const constraintReasons = new Set<string>();

  const leftPresent: boolean[] = [];
  const rightPresent: boolean[] = [];
  const leftWristWorld: Array<THREE.Vector3 | null> = [];
  const rightWristWorld: Array<THREE.Vector3 | null> = [];
  const leftTipWorld: Array<THREE.Vector3 | null> = [];
  const rightTipWorld: Array<THREE.Vector3 | null> = [];
  const curlAngles: number[] = [];

  const seqQuats: Array<THREE.Quaternion[]> = [];
  let core6PeakDeg = 0;
  let core6PeakBone = "";
  let core6PeakFrame1 = 0;
  let core6StepsOver45Count = 0;
  let auxPeakDeg = 0;
  let fingerPeakDeg = 0;
  let prevCore: THREE.Quaternion[] | null = null;
  let prevAux: THREE.Quaternion[] | null = null;
  let prevFinger: THREE.Quaternion[] | null = null;

  for (let i = 0; i < frameCount; i++) {
    const f: MotionFrame = frames[i];
    if (i > 0) {
      if (f.t < frames[i - 1].t) nonMonotonicFrames++;
      else if (f.t === frames[i - 1].t) duplicateTimestampFrames++;
    }

    nonFiniteLandmarkCount += isFiniteVec3List(f.pose, 17);
    nonFiniteLandmarkCount += isFiniteVec3List(f.leftHand, 21);
    nonFiniteLandmarkCount += isFiniteVec3List(f.rightHand, 21);

    const hasPose = Boolean(f.pose && f.pose.length >= 17);
    const hasL = Boolean(f.leftHand && f.leftHand.length === 21);
    const hasR = Boolean(f.rightHand && f.rightHand.length === 21);
    if (hasPose) poseTracked++;
    if (hasL) leftTracked++;
    if (hasR) rightTracked++;
    if (hasL || hasR) activeHandFrames++;
    if (f.face) faceTracked++;
    leftPresent.push(hasL);
    rightPresent.push(hasR);

    // Check left/right hand-to-pose-wrist swap consistency when pose is present
    if (hasPose && hasL && hasR && f.pose && f.leftHand && f.rightHand) {
      const pL = f.pose[15];
      const pR = f.pose[16];
      const wL = f.leftHand[0];
      const wR = f.rightHand[0];
      const dLL = Math.hypot(wL[0] - pL[0], wL[2] - pL[2]);
      const dLR = Math.hypot(wL[0] - pR[0], wL[2] - pR[2]);
      const dRR = Math.hypot(wR[0] - pR[0], wR[2] - pR[2]);
      const dRL = Math.hypot(wR[0] - pL[0], wR[2] - pL[2]);
      if (dLR + 60 < dLL && dRL + 60 < dRR) {
        leftRightSwapFrames++;
      }
    }

    try {
      retargeter.applyFrame(f, Boolean(clip.mirrored));
      root.updateMatrixWorld(true);
    } catch {
      retargetSuccess = false;
    }

    root.traverse((obj) => {
      const elems = obj.matrixWorld.elements;
      for (let k = 0; k < 16; k++) {
        if (!Number.isFinite(elems[k])) nonFiniteMatrixCount++;
      }
    });

    const rep = retargeter.getLastConstraintReport();
    if (rep.uncertain) {
      clampedFrames++;
      rep.reasons.forEach((r) => constraintReasons.add(r));
    }
    if (hasL || hasR) {
      activeClampDegs.push(rep.maxClampDeg);
      if (rep.maxClampDeg > 55) heavyClampFrames++;
    }
    if (rep.maxClampDeg > maxClampDeg) maxClampDeg = rep.maxClampDeg;
    const hasWristClamp = rep.reasons.some((r) => r.includes("wrist_clamped"));
    const hasFingerClamp = rep.reasons.some((r) => r.includes("finger_clamped"));
    if (hasWristClamp && (hasL || hasR)) {
      wristClampFrames++;
      if (rep.maxClampDeg > maxWristClampDeg) maxWristClampDeg = rep.maxClampDeg;
    }
    if (hasFingerClamp && (hasL || hasR)) {
      fingerClampFrames++;
      if (rep.maxClampDeg > maxFingerClampDeg) maxFingerClampDeg = rep.maxClampDeg;
    }

    for (const side of ["Left", "Right"] as const) {
      const sh = boneWorldPos(root, `mixamorig:${side}Arm`);
      const el = boneWorldPos(root, `mixamorig:${side}ForeArm`);
      const wr = boneWorldPos(root, `mixamorig:${side}Hand`);
      const idx1 = boneWorldPos(root, `mixamorig:${side}HandIndex1`);
      const idx2 = boneWorldPos(root, `mixamorig:${side}HandIndex2`);
      const idx3 = boneWorldPos(root, `mixamorig:${side}HandIndex3`);
      if (sh && el && wr) {
        const armLen = el.distanceTo(sh) + wr.distanceTo(el);
        const reach = wr.distanceTo(sh);
        if (armLen > 1e-4) {
          const extPct = (reach / armLen) * 100;
          if (extPct > maxArmExtensionPct) maxArmExtensionPct = extPct;
          if (extPct > 99.85) overextendedFrames++;
        }
      }
      if (side === "Left") {
        leftWristWorld.push(hasL ? wr : null);
        leftTipWorld.push(hasL ? idx3 : null);
      } else {
        rightWristWorld.push(hasR ? wr : null);
        rightTipWorld.push(hasR ? idx3 : null);
      }
      if (((side === "Left" && hasL) || (side === "Right" && hasR)) && idx1 && idx2 && idx3) {
        const s1 = idx2.clone().sub(idx1).normalize();
        const s2 = idx3.clone().sub(idx2).normalize();
        const dot = Math.max(-1, Math.min(1, s1.dot(s2)));
        curlAngles.push((Math.acos(dot) * 180) / Math.PI);
      }
    }

    const curCore = CORE_6_BONES.map((name) => root.getObjectByName(name)?.quaternion.clone() ?? new THREE.Quaternion());
    const curAux = AUX_BONES.map((name) => root.getObjectByName(name)?.quaternion.clone() ?? new THREE.Quaternion());
    const curFinger = FINGER_BONES.map((name) => root.getObjectByName(name)?.quaternion.clone() ?? new THREE.Quaternion());
    seqQuats.push([...curCore, ...curAux, ...curFinger]);
    if (prevCore && prevAux && prevFinger) {
      let frameCorePeak = 0;
      for (let bIdx = 0; bIdx < CORE_6_BONES.length; bIdx++) {
        const d = quatAngleDeg(curCore[bIdx], prevCore[bIdx]);
        if (d > frameCorePeak) frameCorePeak = d;
        if (d > core6PeakDeg) {
          core6PeakDeg = d;
          core6PeakBone = CORE_6_BONES[bIdx].replace("mixamorig:", "");
          core6PeakFrame1 = i + 1;
        }
      }
      if (frameCorePeak >= 45) core6StepsOver45Count++;
      for (let bIdx = 0; bIdx < AUX_BONES.length; bIdx++) {
        const d = quatAngleDeg(curAux[bIdx], prevAux[bIdx]);
        if (d > auxPeakDeg) auxPeakDeg = d;
      }
      for (let bIdx = 0; bIdx < FINGER_BONES.length; bIdx++) {
        const d = quatAngleDeg(curFinger[bIdx], prevFinger[bIdx]);
        if (d > fingerPeakDeg) fingerPeakDeg = d;
      }
    }
    prevCore = curCore;
    prevAux = curAux;
    prevFinger = curFinger;
  }

  const replayBones = [...CORE_6_BONES, ...AUX_BONES, ...FINGER_BONES];
  let seekConsistencyMaxDeg = 0;
  if (seqQuats.length === frameCount) {
    // Verify deterministic repeatability: fresh skeleton + fresh retargeter produces identical poses
    try {
      const replayRoot = buildSkeleton();
      const replayRet = createRetargeter(replayRoot);
      replayRet.reset?.();
      for (let i = 0; i < frameCount; i++) {
        replayRet.applyFrame(frames[i], Boolean(clip.mirrored));
        for (let bIdx = 0; bIdx < replayBones.length; bIdx++) {
          const qRep = replayRoot.getObjectByName(replayBones[bIdx])?.quaternion;
          if (qRep) {
            const d = quatAngleDeg(seqQuats[i][bIdx], qRep);
            if (d > seekConsistencyMaxDeg) seekConsistencyMaxDeg = d;
          }
        }
      }
    } catch {
      // Non-fatal if caller mock retargeter omits reset
    }
  }

  const durationSec = frameCount > 1 ? Math.max(0, frames[frameCount - 1].t - frames[0].t) : 0;
  const expectedDurationSec = (frameCount - 1) / fps;
  const timingErrorRatio =
    expectedDurationSec > 0.05
      ? Math.abs(durationSec - expectedDurationSec) / expectedDurationSec
      : 0;

  // Measure jumps and path length on tracked hand frames
  let maxWristJumpCm = 0;
  let wristJumpEvents = 0;
  let maxTipJumpCm = 0;
  let wristPathLengthCm = 0;
  for (const track of [leftWristWorld, rightWristWorld]) {
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1];
      const b = track[i];
      if (!a || !b) continue;
      const dCm = a.distanceTo(b) * 100;
      wristPathLengthCm += dCm;
      if (dCm > maxWristJumpCm) maxWristJumpCm = dCm;
      if (dCm > 16) wristJumpEvents++;
    }
  }
  for (const track of [leftTipWorld, rightTipWorld]) {
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1];
      const b = track[i];
      if (!a || !b) continue;
      const dCm = a.distanceTo(b) * 100;
      if (dCm > maxTipJumpCm) maxTipJumpCm = dCm;
    }
  }

  const wristJitterRmsCm = Math.max(
    computeJitterRmsCm(leftWristWorld),
    computeJitterRmsCm(rightWristWorld),
  );
  const tipJitterRmsCm = Math.max(
    computeJitterRmsCm(leftTipWorld),
    computeJitterRmsCm(rightTipWorld),
  );

  const longestLeftGapFrames = longestNullGap(leftPresent);
  const longestRightGapFrames = longestNullGap(rightPresent);
  const maxGapFrames = Math.max(longestLeftGapFrames, longestRightGapFrames);

  const fingerCurlRangeDeg =
    curlAngles.length > 1
      ? Math.max(...curlAngles) - Math.min(...curlAngles)
      : 0;
  const hasMovement = wristPathLengthCm >= 6.0 || fingerCurlRangeDeg >= 12.0;

  const poseTrackedRatio = poseTracked / frameCount;
  const leftTrackedRatio = leftTracked / frameCount;
  const rightTrackedRatio = rightTracked / frameCount;
  const faceTrackedRatio = faceTracked / frameCount;

  const sortedClamps = [...activeClampDegs].sort((a, b) => a - b);
  const p95ClampDeg =
    sortedClamps.length > 0
      ? sortedClamps[Math.min(sortedClamps.length - 1, Math.floor(sortedClamps.length * 0.95))]
      : 0;
  const heavyClampRatio = heavyClampFrames / Math.max(1, activeHandFrames);
  const needsClampAdjustment =
    p95ClampDeg > 55 || heavyClampFrames >= 3 || (maxClampDeg > 135 && heavyClampFrames >= 2);

  const issues: string[] = [];
  if (nonFiniteLandmarkCount > 0) issues.push(`Non-finite landmarks: ${nonFiniteLandmarkCount}`);
  if (nonFiniteMatrixCount > 0) issues.push(`Non-finite Habi matrices: ${nonFiniteMatrixCount}`);
  if (!retargetSuccess) issues.push("Retargeter threw during frame playback.");
  if (nonMonotonicFrames > 0) issues.push(`Non-monotonic timestamps: ${nonMonotonicFrames}`);
  if (leftRightSwapFrames > 0) issues.push(`Possible L/R hand swap frames: ${leftRightSwapFrames}`);
  if (activeHandFrames < 18) issues.push(`Low tracked hand coverage (${activeHandFrames}/${frameCount} frames).`);
  if (poseTrackedRatio < 0.5) issues.push(`Low pose coverage (${Math.round(poseTrackedRatio * 100)}%).`);
  if (!hasMovement) issues.push("Minimal or missing hand/finger movement.");
  if (maxGapFrames > 8) issues.push(`Long hand dropout gap (${maxGapFrames} frames).`);
  if (maxWristJumpCm > 18) issues.push(`Wrist position jump (${maxWristJumpCm.toFixed(1)} cm/frame).`);
  if (wristJitterRmsCm > 2.8) issues.push(`Elevated wrist jitter (${wristJitterRmsCm.toFixed(2)} cm RMS).`);
  if (needsClampAdjustment) {
    issues.push(`Heavy anatomical clamp (${maxClampDeg}° max, ${heavyClampFrames}/${activeHandFrames} frames >55°).`);
  }
  if (wristClampFrames / Math.max(1, activeHandFrames) > 0.25) {
    issues.push(`Frequent wrist clamping (${wristClampFrames}/${activeHandFrames} active frames).`);
  }
  if (fingerClampFrames / Math.max(1, activeHandFrames) > 0.45) {
    issues.push(`Frequent finger clamping (${fingerClampFrames}/${activeHandFrames} active frames).`);
  }
  if (timingErrorRatio > 0.15) {
    issues.push(`Timing distortion (${(timingErrorRatio * 100).toFixed(0)}% duration mismatch).`);
  }
  if (core6PeakDeg >= 60) {
    issues.push(
      `Core arm/hand bone discontinuity (${core6PeakDeg.toFixed(1)}° on ${core6PeakBone} at frame ${core6PeakFrame1}).`,
    );
  }
  if (seekConsistencyMaxDeg >= 0.5) {
    issues.push(`Seek/scrub mismatch (${seekConsistencyMaxDeg.toFixed(2)}°).`);
  }

  let classification: QaClassification = "Ready for visual review";
  if (
    !retargetSuccess ||
    nonFiniteLandmarkCount > 0 ||
    nonFiniteMatrixCount > 0 ||
    nonMonotonicFrames > 0 ||
    leftRightSwapFrames > 4 ||
    wristJumpEvents > 6 ||
    maxWristJumpCm > 45
  ) {
    classification = "Tracking failed";
  } else if (activeHandFrames < 18 || poseTrackedRatio < 0.5 || !hasMovement) {
    classification = "Insufficient source information";
  } else if (
    needsClampAdjustment ||
    core6PeakDeg >= 60 ||
    seekConsistencyMaxDeg >= 0.5 ||
    wristClampFrames / Math.max(1, activeHandFrames) > 0.25 ||
    fingerClampFrames / Math.max(1, activeHandFrames) > 0.45 ||
    maxWristJumpCm > 18 ||
    wristJitterRmsCm > 2.8 ||
    maxGapFrames > 8 ||
    timingErrorRatio > 0.15
  ) {
    classification = "Needs adjustment";
  }

  // Quality score (0..100) for ranking multiple candidate samples of the same sign
  let score = 100;
  score -= Math.min(40, nonFiniteLandmarkCount * 20 + nonFiniteMatrixCount * 20);
  score -= Math.min(30, leftRightSwapFrames * 5);
  score -= Math.min(25, Math.max(0, maxWristJumpCm - 10) * 1.0);
  score -= Math.min(15, wristJitterRmsCm * 3.5);
  score -= Math.min(20, heavyClampRatio * 35 + Math.max(0, p95ClampDeg - 30) * 0.25);
  score -= Math.min(15, (fingerClampFrames / Math.max(1, activeHandFrames)) * 15);
  score -= Math.min(15, (wristClampFrames / Math.max(1, activeHandFrames)) * 20);
  score -= Math.min(15, maxGapFrames * 1.2);
  score += Math.min(10, (activeHandFrames / frameCount) * 10);
  score = Math.max(0, Math.min(100, Number(score.toFixed(1))));

  return {
    classification,
    score,
    retargetSuccess,
    nonFiniteLandmarkCount,
    nonFiniteMatrixCount,
    frameCount,
    fps,
    durationSec: Number(durationSec.toFixed(3)),
    timingErrorRatio: Number(timingErrorRatio.toFixed(3)),
    nonMonotonicFrames,
    duplicateTimestampFrames,
    poseTrackedRatio: Number(poseTrackedRatio.toFixed(3)),
    leftTrackedRatio: Number(leftTrackedRatio.toFixed(3)),
    rightTrackedRatio: Number(rightTrackedRatio.toFixed(3)),
    faceTrackedRatio: Number(faceTrackedRatio.toFixed(3)),
    activeHandFrames,
    longestLeftGapFrames,
    longestRightGapFrames,
    maxGapFrames,
    leftRightSwapFrames,
    maxWristJumpCm: Number(maxWristJumpCm.toFixed(2)),
    wristJumpEvents,
    maxTipJumpCm: Number(maxTipJumpCm.toFixed(2)),
    wristJitterRmsCm,
    tipJitterRmsCm,
    wristPathLengthCm: Number(wristPathLengthCm.toFixed(1)),
    fingerCurlRangeDeg: Number(fingerCurlRangeDeg.toFixed(1)),
    hasMovement,
    clampedFrames,
    heavyClampFrames,
    wristClampFrames,
    fingerClampFrames,
    maxClampDeg,
    p95ClampDeg,
    maxWristClampDeg,
    maxFingerClampDeg,
    maxArmExtensionPct: Number(maxArmExtensionPct.toFixed(1)),
    overextendedFrames,
    core6PeakDeg: Number(core6PeakDeg.toFixed(2)),
    core6PeakBone,
    core6PeakFrame1,
    core6StepsOver45Count,
    auxPeakDeg: Number(auxPeakDeg.toFixed(2)),
    fingerPeakDeg: Number(fingerPeakDeg.toFixed(2)),
    seekConsistencyMaxDeg: Number(seekConsistencyMaxDeg.toFixed(3)),
    constraintReasons: [...constraintReasons].sort(),
    issues,
  };
}
