import * as THREE from "three";
import type { PrecomputedPoseClip } from "./deterministicPoseClip";

export type FrameAABB = {
  frame1: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};

export type ClipFramingBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Approximate rest torso+head vertical span in world meters (for legibility checks). */
  bodyHeightM: number;
  frames: FrameAABB[];
};

export type FittedCameraPose = {
  pos: [number, number, number];
  target: [number, number, number];
  distance: number;
};

export type CroppedFrameInfo = {
  frame1: number;
  maxAbsNdcX: number;
  maxAbsNdcY: number;
  clippedSides: Array<"left" | "right" | "top" | "bottom">;
};

export type FramingAuditResult = {
  croppedFrames: CroppedFrameInfo[];
  worstAbsNdcX: number;
  worstAbsNdcY: number;
  bodyHeightFraction: number;
};

type SampledBoneSpec = {
  suffix: string;
  padX: number;
  padYPos: number;
  padYNeg: number;
  padZ: number;
};

const FRAMING_BONES: SampledBoneSpec[] = [
  { suffix: "Head", padX: 0.115, padYPos: 0.19, padYNeg: 0.08, padZ: 0.115 },
  { suffix: "Neck", padX: 0.07, padYPos: 0.04, padYNeg: 0.04, padZ: 0.07 },
  { suffix: "Spine2", padX: 0.15, padYPos: 0.08, padYNeg: 0.08, padZ: 0.1 },
  { suffix: "Spine1", padX: 0.14, padYPos: 0.06, padYNeg: 0.1, padZ: 0.1 },
  { suffix: "LeftArm", padX: 0.065, padYPos: 0.065, padYNeg: 0.065, padZ: 0.065 },
  { suffix: "RightArm", padX: 0.065, padYPos: 0.065, padYNeg: 0.065, padZ: 0.065 },
  { suffix: "LeftForeArm", padX: 0.055, padYPos: 0.055, padYNeg: 0.055, padZ: 0.055 },
  { suffix: "RightForeArm", padX: 0.055, padYPos: 0.055, padYNeg: 0.055, padZ: 0.055 },
  { suffix: "LeftHand", padX: 0.06, padYPos: 0.06, padYNeg: 0.06, padZ: 0.06 },
  { suffix: "RightHand", padX: 0.06, padYPos: 0.06, padYNeg: 0.06, padZ: 0.06 },
  { suffix: "LeftHandThumb3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "LeftHandIndex3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "LeftHandMiddle3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "LeftHandRing3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "LeftHandPinky3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "RightHandThumb3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "RightHandIndex3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "RightHandMiddle3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "RightHandRing3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
  { suffix: "RightHandPinky3", padX: 0.04, padYPos: 0.04, padYNeg: 0.04, padZ: 0.04 },
];

function findBone(boneLookup: Map<string, THREE.Bone>, suffix: string): THREE.Bone | undefined {
  return (
    boneLookup.get(`mixamorig:${suffix}`) ||
    boneLookup.get(`mixamorig${suffix}`) ||
    boneLookup.get(suffix)
  );
}

/**
 * Measure exact 3D world-space signing bounds across every frame (plus neutral rest)
 * of a baked PrecomputedPoseClip using an isolated scratch skeleton hierarchy.
 */
export function measureBakedClipFramingBounds(
  baked: PrecomputedPoseClip,
  solveRoot: THREE.Object3D,
): ClipFramingBounds {
  const boneLookup = new Map<string, THREE.Bone>();
  solveRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      boneLookup.set(obj.name, obj as THREE.Bone);
    }
  });

  const orderedBones = baked.boneNames.map((n) => boneLookup.get(n) || null);
  const tracked: Array<{ bone: THREE.Bone; spec: SampledBoneSpec }> = [];
  for (const spec of FRAMING_BONES) {
    const b = findBone(boneLookup, spec.suffix);
    if (b) tracked.push({ bone: b, spec });
  }

  const headBone = findBone(boneLookup, "Head");
  const spine1Bone = findBone(boneLookup, "Spine1");

  const pos = new THREE.Vector3();
  const samplePoseBounds = (frame1: number): FrameAABB => {
    solveRoot.updateMatrixWorld(true);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const { bone, spec } of tracked) {
      bone.getWorldPosition(pos);
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) continue;
      if (pos.x - spec.padX < minX) minX = pos.x - spec.padX;
      if (pos.x + spec.padX > maxX) maxX = pos.x + spec.padX;
      if (pos.y - spec.padYNeg < minY) minY = pos.y - spec.padYNeg;
      if (pos.y + spec.padYPos > maxY) maxY = pos.y + spec.padYPos;
      if (pos.z - spec.padZ < minZ) minZ = pos.z - spec.padZ;
      if (pos.z + spec.padZ > maxZ) maxZ = pos.z + spec.padZ;
    }
    if (!Number.isFinite(minX)) {
      return { frame1, minX: -0.35, maxX: 0.35, minY: 0.9, maxY: 1.75, minZ: -0.2, maxZ: 0.35 };
    }
    return { frame1, minX, maxX, minY, maxY, minZ, maxZ };
  };

  let overallMinX = Infinity;
  let overallMaxX = -Infinity;
  let overallMinY = Infinity;
  let overallMaxY = -Infinity;
  let overallMinZ = Infinity;
  let overallMaxZ = -Infinity;

  const mergeBounds = (b: FrameAABB) => {
    if (b.minX < overallMinX) overallMinX = b.minX;
    if (b.maxX > overallMaxX) overallMaxX = b.maxX;
    if (b.minY < overallMinY) overallMinY = b.minY;
    if (b.maxY > overallMaxY) overallMaxY = b.maxY;
    if (b.minZ < overallMinZ) overallMinZ = b.minZ;
    if (b.maxZ > overallMaxZ) overallMaxZ = b.maxZ;
  };

  // Measure neutral rest pose first
  for (let b = 0; b < orderedBones.length; b++) {
    const bone = orderedBones[b];
    if (!bone) continue;
    const off = b * 4;
    bone.quaternion.set(
      baked.restQuaternions[off],
      baked.restQuaternions[off + 1],
      baked.restQuaternions[off + 2],
      baked.restQuaternions[off + 3],
    );
  }
  const restBounds = samplePoseBounds(0);
  mergeBounds(restBounds);

  let bodyHeightM = 0.72;
  if (headBone && spine1Bone) {
    const pHead = new THREE.Vector3();
    const pSpine = new THREE.Vector3();
    headBone.getWorldPosition(pHead);
    spine1Bone.getWorldPosition(pSpine);
    const span = pHead.y + 0.19 - (pSpine.y - 0.1);
    if (Number.isFinite(span) && span > 0.25) bodyHeightM = span;
  }

  const frames: FrameAABB[] = [];
  const boneCount = orderedBones.length;
  for (let i = 0; i < baked.frameCount; i++) {
    const base = i * boneCount * 4;
    for (let b = 0; b < boneCount; b++) {
      const bone = orderedBones[b];
      if (!bone) continue;
      const off = base + b * 4;
      bone.quaternion.set(
        baked.quaternions[off],
        baked.quaternions[off + 1],
        baked.quaternions[off + 2],
        baked.quaternions[off + 3],
      );
    }
    const fb = samplePoseBounds(i + 1);
    frames.push(fb);
    mergeBounds(fb);
  }

  return {
    minX: Number.isFinite(overallMinX) ? overallMinX : -0.35,
    maxX: Number.isFinite(overallMaxX) ? overallMaxX : 0.35,
    minY: Number.isFinite(overallMinY) ? overallMinY : 0.9,
    maxY: Number.isFinite(overallMaxY) ? overallMaxY : 1.75,
    minZ: Number.isFinite(overallMinZ) ? overallMinZ : -0.2,
    maxZ: Number.isFinite(overallMaxZ) ? overallMaxZ : 0.35,
    bodyHeightM,
    frames,
  };
}

/**
 * Compute a single stable default front camera for the entire clip and viewport.
 * Never pumps during playback; refits cleanly on clip change or viewport resize.
 */
export function computeAutoFrontCamera(
  bounds: ClipFramingBounds,
  viewportWidth: number,
  viewportHeight: number,
  options: {
    fovDeg?: number;
    margin?: number;
    topHudReserve?: number;
    minDistance?: number;
    maxDistance?: number;
  } = {},
): FittedCameraPose {
  const fovDeg = options.fovDeg ?? 34;
  const margin = options.margin ?? 0.08;
  const topHudReserve = options.topHudReserve ?? 0.08;
  const minDistance = options.minDistance ?? 1.85;
  const maxDistance = options.maxDistance ?? 4.2;

  const safeW = Math.max(120, viewportWidth || 560);
  const safeH = Math.max(120, viewportHeight || 380);
  const aspect = safeW / safeH;

  const tanHalfV = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const tanHalfH = tanHalfV * aspect;

  const targetX = Math.max(-0.22, Math.min(0.22, (bounds.minX + bounds.maxX) * 0.5));
  const rawCenterY = (bounds.minY + bounds.maxY) * 0.5;
  const targetZ = Math.max(-0.1, Math.min(0.2, (bounds.minZ + bounds.maxZ) * 0.5));

  const allowX = Math.max(0.5, 1 - margin);
  const allowYTop = Math.max(0.45, 1 - margin - topHudReserve);
  const allowYBot = Math.max(0.5, 1 - margin);

  // Shift targetY slightly upward so the asymmetric top HUD reserve centers the visual content cleanly
  const verticalSpan = Math.max(0.4, bounds.maxY - bounds.minY);
  const hudShiftY = verticalSpan * (topHudReserve * 0.25);
  const targetY = rawCenterY + hudShiftY;

  let requiredPosZ = targetZ + minDistance;

  const inspectBox = (b: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }) => {
    const frontZ = b.maxZ;
    const dxMax = Math.max(Math.abs(b.minX - targetX), Math.abs(b.maxX - targetX));
    const dyTop = Math.max(0, b.maxY - targetY);
    const dyBot = Math.max(0, targetY - b.minY);

    const zForX = frontZ + dxMax / (tanHalfH * allowX);
    const zForTop = frontZ + dyTop / (tanHalfV * allowYTop);
    const zForBot = frontZ + dyBot / (tanHalfV * allowYBot);
    const needed = Math.max(zForX, zForTop, zForBot);
    if (needed > requiredPosZ) requiredPosZ = needed;
  };

  if (bounds.frames.length > 0) {
    for (const f of bounds.frames) inspectBox(f);
  } else {
    inspectBox(bounds);
  }

  const distance = Math.max(minDistance, Math.min(maxDistance, requiredPosZ - targetZ));
  const posZ = targetZ + distance;

  return {
    pos: [
      Number(targetX.toFixed(4)),
      Number(targetY.toFixed(4)),
      Number(posZ.toFixed(4)),
    ],
    target: [
      Number(targetX.toFixed(4)),
      Number(targetY.toFixed(4)),
      Number(targetZ.toFixed(4)),
    ],
    distance: Number(distance.toFixed(4)),
  };
}

/**
 * Audit every frame's projected NDC bounds for a given camera pose and viewport.
 * Reports any cropped frame (|ndcX| > 1 or |ndcY| > 1) and upper-body screen height fraction.
 */
export function auditCameraFraming(
  bounds: ClipFramingBounds,
  camPose: { pos: [number, number, number]; target: [number, number, number] },
  viewportWidth: number,
  viewportHeight: number,
  fovDeg = 34,
): FramingAuditResult {
  const safeW = Math.max(120, viewportWidth || 560);
  const safeH = Math.max(120, viewportHeight || 380);
  const cam = new THREE.PerspectiveCamera(fovDeg, safeW / safeH, 0.05, 50);
  cam.position.set(...camPose.pos);
  cam.lookAt(...camPose.target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const croppedFrames: CroppedFrameInfo[] = [];
  let worstAbsNdcX = 0;
  let worstAbsNdcY = 0;
  const corner = new THREE.Vector3();

  for (const f of bounds.frames) {
    let minNdcX = Infinity;
    let maxNdcX = -Infinity;
    let minNdcY = Infinity;
    let maxNdcY = -Infinity;

    const xs = [f.minX, f.maxX];
    const ys = [f.minY, f.maxY];
    const zs = [f.minZ, f.maxZ];
    for (const x of xs) {
      for (const y of ys) {
        for (const z of zs) {
          corner.set(x, y, z).project(cam);
          if (corner.x < minNdcX) minNdcX = corner.x;
          if (corner.x > maxNdcX) maxNdcX = corner.x;
          if (corner.y < minNdcY) minNdcY = corner.y;
          if (corner.y > maxNdcY) maxNdcY = corner.y;
        }
      }
    }

    const absX = Math.max(Math.abs(minNdcX), Math.abs(maxNdcX));
    const absY = Math.max(Math.abs(minNdcY), Math.abs(maxNdcY));
    if (absX > worstAbsNdcX) worstAbsNdcX = absX;
    if (absY > worstAbsNdcY) worstAbsNdcY = absY;

    const clippedSides: Array<"left" | "right" | "top" | "bottom"> = [];
    if (minNdcX < -1) clippedSides.push("left");
    if (maxNdcX > 1) clippedSides.push("right");
    if (maxNdcY > 1) clippedSides.push("top");
    if (minNdcY < -1) clippedSides.push("bottom");

    if (clippedSides.length > 0) {
      croppedFrames.push({
        frame1: f.frame1,
        maxAbsNdcX: Number(absX.toFixed(4)),
        maxAbsNdcY: Number(absY.toFixed(4)),
        clippedSides,
      });
    }
  }

  const dist = Math.hypot(
    camPose.pos[0] - camPose.target[0],
    camPose.pos[1] - camPose.target[1],
    camPose.pos[2] - camPose.target[2],
  );
  const visHeightAtTarget = 2 * dist * Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const bodyHeightFraction = visHeightAtTarget > 0 ? bounds.bodyHeightM / visHeightAtTarget : 0;

  return {
    croppedFrames,
    worstAbsNdcX: Number(worstAbsNdcX.toFixed(4)),
    worstAbsNdcY: Number(worstAbsNdcY.toFixed(4)),
    bodyHeightFraction: Number(bodyHeightFraction.toFixed(4)),
  };
}
