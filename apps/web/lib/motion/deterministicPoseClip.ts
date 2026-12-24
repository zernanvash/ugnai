import * as THREE from "three";
import type { FacialWeights, MotionClip, MotionFrame } from "./types";

export const SOLVER_REVISION = "habi-retarget-v7-torso-pip-guard";

const FACE_KEYS: Array<keyof FacialWeights> = [
  "brow_raise_L",
  "brow_raise_R",
  "brow_furrow_L",
  "brow_furrow_R",
  "eye_blink_L",
  "eye_blink_R",
  "gaze_left",
  "gaze_right",
  "mouth_open",
  "mouth_smile",
  "mouth_flat",
  "mouth_pucker",
  "cheek_puff",
  "eye_wide_L",
  "eye_wide_R",
  "brow_squeeze",
];

export type DeterministicRetargeter = {
  reset(): void;
  applyFrame(frame: MotionFrame, mirrored?: boolean): void;
};

export const REST_TRANSITION_SEC = 0.45;

const REST_FINGER_CURL_DEG: Array<[string, number, number, number]> = [
  ["HandIndex", 8, 14, 8],
  ["HandMiddle", 10, 17, 10],
  ["HandRing", 12, 20, 11],
  ["HandPinky", 14, 22, 12],
];

/**
 * Apply a gentle, natural anatomical finger curl to the neutral hands-down rest pose
 * so Habi's hands relax softly at his sides instead of staying stiffly flat.
 * Uses the rig's bind-pose palm geometry so both Left and Right hands curl strictly inward.
 */
function applyRelaxedRestFingerCurl(solveRoot: THREE.Object3D): void {
  solveRoot.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Bone>();
  solveRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      byName.set(obj.name, obj as THREE.Bone);
    }
  });
  const getB = (suffix: string) =>
    byName.get(`mixamorig:${suffix}`) || byName.get(`mixamorig${suffix}`) || byName.get(suffix);

  for (const [side, sign] of [
    ["Left", 1],
    ["Right", -1],
  ] as const) {
    const hand = getB(`${side}Hand`);
    const mid1 = getB(`${side}HandMiddle1`);
    const idx1 = getB(`${side}HandIndex1`);
    const pnk1 = getB(`${side}HandPinky1`);
    if (!hand || !mid1 || !idx1 || !pnk1) continue;

    const pHand = new THREE.Vector3();
    const pMid = new THREE.Vector3();
    const pIdx = new THREE.Vector3();
    const pPnk = new THREE.Vector3();
    hand.getWorldPosition(pHand);
    mid1.getWorldPosition(pMid);
    idx1.getWorldPosition(pIdx);
    pnk1.getWorldPosition(pPnk);

    const palmFwd = pMid.sub(pHand).normalize();
    const across = pPnk.sub(pIdx).normalize();
    const palmIn = new THREE.Vector3().crossVectors(palmFwd, across).normalize();
    if (palmIn.dot(new THREE.Vector3(-sign, 0, 0)) < 0) palmIn.negate();
    const worldFlexAxis = new THREE.Vector3().crossVectors(palmFwd, palmIn).normalize();

    for (const [digit, mcpDeg, pipDeg, dipDeg] of REST_FINGER_CURL_DEG) {
      const degs = [mcpDeg, pipDeg, dipDeg];
      for (let j = 0; j < 3; j++) {
        const bone = getB(`${side}${digit}${j + 1}`);
        if (!bone || !bone.parent) continue;
        solveRoot.updateMatrixWorld(true);
        const parentWorldQ = new THREE.Quaternion();
        bone.parent.getWorldQuaternion(parentWorldQ);
        const localAxis = worldFlexAxis.clone().applyQuaternion(parentWorldQ.invert()).normalize();
        const qCurl = new THREE.Quaternion().setFromAxisAngle(
          localAxis,
          (degs[j] * Math.PI) / 180,
        );
        bone.quaternion.premultiply(qCurl).normalize();
      }
    }
  }
}

/**
 * Deterministic, rest-only subtle eye blink during the post-sign exit transition.
 * - Strictly 0 during all source signing frames [REST_TRANSITION_SEC, end - REST_TRANSITION_SEC].
 * - Strictly 0 at t = 0 and t = end so loop wrap poses remain 100% identical.
 * - Peaks smoothly (~0.72) over a natural 0.18s blink window inside the exit rest phase.
 */
export function computeRestIdleBlink(
  t: number,
  playbackDurationSec: number,
  restWeight: number,
): number {
  if (restWeight <= 0 || playbackDurationSec <= 2 * REST_TRANSITION_SEC) return 0;
  const signEnd = playbackDurationSec - REST_TRANSITION_SEC;
  if (t <= signEnd + 0.08 || t >= playbackDurationSec - 0.04) return 0;
  const blinkStart = signEnd + 0.12;
  const blinkEnd = Math.min(playbackDurationSec - 0.06, blinkStart + 0.22);
  if (t <= blinkStart || t >= blinkEnd) return 0;
  const u = (t - blinkStart) / (blinkEnd - blinkStart);
  const bell = Math.sin(u * Math.PI);
  return Number((0.72 * bell * bell * restWeight).toFixed(4));
}

export type PrecomputedPoseClip = {
  playbackDurationSec: number;
  restQuaternions: Float32Array;
  cacheKey: string;
  solverRevision: string;
  frameCount: number;
  fps: number;
  isUniform: boolean;
  durationSec: number;
  frameStarts: Float64Array;
  boneNames: string[];
  /** Compact local quaternions [x, y, z, w] stored as frameCount * boneCount * 4 floats. */
  quaternions: Float32Array;
  /** Compact facial morph weights stored as frameCount * FACE_KEYS.length floats (NaN when frame.face is null). */
  faceWeights: Float32Array;
  hasFaceData: boolean;
  buildMs: number;
};

export type TimelineSample = {
  frameIndex: number;
  nextFrameIndex: number;
  alpha: number;
  clampedTimeSec: number;
  finished: boolean;
};

/**
 * Clone ONLY the bone hierarchy of a loaded Three.js Habi scene so sequential
 * pose solving runs off-screen without mutating the displayed avatar mesh.
 */
export function cloneSkeletonHierarchy(sourceRoot: THREE.Object3D): THREE.Group {
  const scratchRoot = new THREE.Group();
  const cloneMap = new Map<THREE.Object3D, THREE.Object3D>();

  const cloneNode = (src: THREE.Object3D): THREE.Object3D | null => {
    const hasBoneDescendant = (node: THREE.Object3D): boolean => {
      if ((node as THREE.Bone).isBone) return true;
      return node.children.some(hasBoneDescendant);
    };
    if (!hasBoneDescendant(src)) return null;

    const copy = (src as THREE.Bone).isBone ? new THREE.Bone() : new THREE.Object3D();
    copy.name = src.name;
    copy.position.copy(src.position);
    copy.quaternion.copy(src.quaternion);
    copy.scale.copy(src.scale);
    cloneMap.set(src, copy);

    for (const child of src.children) {
      const clonedChild = cloneNode(child);
      if (clonedChild) copy.add(clonedChild);
    }
    return copy;
  };

  for (const child of sourceRoot.children) {
    const clonedChild = cloneNode(child);
    if (clonedChild) scratchRoot.add(clonedChild);
  }
  scratchRoot.updateMatrixWorld(true);
  return scratchRoot;
}

// Capture before displaying the first frame. Neither the viewer nor a previous
// solve may supply the bind transforms of a subsequent clip.
export function createRestSkeletonFactory(model: THREE.Object3D) {
  const rest = cloneSkeletonHierarchy(model);
  return () => cloneSkeletonHierarchy(rest);
}

function computeTimeline(frames: MotionFrame[], fps: number): {
  frameStarts: Float64Array;
  durationSec: number;
  isUniform: boolean;
} {
  const n = frames.length;
  const safeFps = fps > 0 && Number.isFinite(fps) ? fps : 24;
  if (n === 0) {
    return { frameStarts: new Float64Array(0), durationSec: 0, isUniform: true };
  }
  if (n === 1) {
    return {
      frameStarts: new Float64Array([0]),
      durationSec: 1 / safeFps,
      isUniform: true,
    };
  }

  const expectedDt = 1 / safeFps;
  let uniform = true;
  const t0 = Number.isFinite(frames[0].t) ? frames[0].t : 0;
  for (let i = 1; i < n; i++) {
    const ti = frames[i].t;
    const prev = frames[i - 1].t;
    if (!Number.isFinite(ti) || !Number.isFinite(prev) || Math.abs(ti - prev - expectedDt) > 0.0025) {
      uniform = false;
      break;
    }
  }

  const frameStarts = new Float64Array(n);
  if (uniform) {
    for (let i = 0; i < n; i++) {
      frameStarts[i] = i / safeFps;
    }
    return { frameStarts, durationSec: n / safeFps, isUniform: true };
  }

  const positiveDts: number[] = [];
  frameStarts[0] = 0;
  for (let i = 1; i < n; i++) {
    const rawDt = Number.isFinite(frames[i].t) ? frames[i].t - t0 : i / safeFps;
    const clamped = Math.max(frameStarts[i - 1] + 1e-4, rawDt);
    frameStarts[i] = clamped;
    const step = clamped - frameStarts[i - 1];
    if (step > 1e-4) positiveDts.push(step);
  }
  positiveDts.sort((a, b) => a - b);
  const finalInterval =
    positiveDts.length > 0 ? positiveDts[Math.floor(positiveDts.length / 2)] : expectedDt;
  return {
    frameStarts,
    durationSec: frameStarts[n - 1] + finalInterval,
    isUniform: false,
  };
}

/**
 * Solve every source frame sequentially once from a clean rest rig and pack
 * normalized local bone quaternions + facial morph weights into compact typed arrays.
 */
export function buildPrecomputedPoseClip(
  clip: MotionClip,
  solveRoot: THREE.Object3D,
  options: {
    cacheKey: string;
    createRetargeter: (root: THREE.Object3D) => DeterministicRetargeter;
    solverRevision?: string;
  },
): PrecomputedPoseClip {
  const tStart = typeof performance !== "undefined" ? performance.now() : Date.now();
  const frames = Array.isArray(clip?.frames) ? clip.frames : [];
  const fps = clip?.fps || 24;
  const mirrored = Boolean(clip?.mirrored);

  const bones: THREE.Bone[] = [];
  const boneNames: string[] = [];
  solveRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      bones.push(obj as THREE.Bone);
      boneNames.push(obj.name);
    }
  });

  const retargeter = options.createRetargeter(solveRoot);
  retargeter.reset();

  // A no-input solve lowers the arms, unlike the model's bind A-pose.
  // Add gentle anatomical finger relaxation to the rest pose only (never affects source frames).
  retargeter.applyFrame({
    t: 0, pose: null, leftHand: null, rightHand: null, face: null,
    confidence: { pose: 0, left: 0, right: 0, face: 0 },
  });
  applyRelaxedRestFingerCurl(solveRoot);
  const restQuaternions = new Float32Array(bones.length * 4);
  bones.forEach((bone, i) => bone.quaternion.toArray(restQuaternions, i * 4));
  retargeter.reset();

  const frameCount = frames.length;
  const boneCount = bones.length;
  const quaternions = new Float32Array(frameCount * boneCount * 4);
  const faceWeights = new Float32Array(frameCount * FACE_KEYS.length);
  faceWeights.fill(Number.NaN);
  let hasFaceData = false;

  for (let i = 0; i < frameCount; i++) {
    const f = frames[i];
    retargeter.applyFrame(f, mirrored);

    const qBase = i * boneCount * 4;
    for (let b = 0; b < boneCount; b++) {
      const q = bones[b].quaternion;
      const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
      const off = qBase + b * 4;
      quaternions[off] = q.x / len;
      quaternions[off + 1] = q.y / len;
      quaternions[off + 2] = q.z / len;
      quaternions[off + 3] = q.w / len;
    }

    if (f.face) {
      hasFaceData = true;
      const fBase = i * FACE_KEYS.length;
      for (let k = 0; k < FACE_KEYS.length; k++) {
        const val = f.face[FACE_KEYS[k]];
        faceWeights[fBase + k] = typeof val === "number" && Number.isFinite(val) ? val : 0;
      }
    }
  }

  const { frameStarts, durationSec, isUniform } = computeTimeline(frames, fps);
  const tEnd = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    restQuaternions,
    playbackDurationSec: durationSec + 2 * REST_TRANSITION_SEC,
    cacheKey: options.cacheKey,
    solverRevision: options.solverRevision ?? SOLVER_REVISION,
    frameCount,
    fps,
    isUniform,
    durationSec,
    frameStarts,
    boneNames,
    quaternions,
    faceWeights,
    hasFaceData,
    buildMs: Number((tEnd - tStart).toFixed(2)),
  };
}

/**
 * Sample timeline index and interpolation weight deterministically.
 * - Uniform clips run [0, N / fps), holding frame N-1 over [(N-1)/fps, N/fps).
 * - Loop wraps cleanly back to 0 at durationSec without blending N-1 -> 0.
 * - Non-loop clamps at N-1 on completion so the final frame stays visible.
 */
export function sampleTimelineAt(
  baked: Pick<PrecomputedPoseClip, "frameCount" | "durationSec" | "frameStarts">,
  timeSec: number,
  loop: boolean,
): TimelineSample {
  const n = baked.frameCount;
  if (n <= 0 || baked.durationSec <= 0) {
    return { frameIndex: 0, nextFrameIndex: 0, alpha: 0, clampedTimeSec: 0, finished: true };
  }

  const dur = baked.durationSec;
  let t: number;
  let finished = false;

  if (loop) {
    t = ((timeSec % dur) + dur) % dur;
  } else if (timeSec >= dur) {
    return {
      frameIndex: n - 1,
      nextFrameIndex: n - 1,
      alpha: 0,
      clampedTimeSec: dur,
      finished: true,
    };
  } else {
    t = Math.max(0, timeSec);
  }

  // Binary search for largest idx with frameStarts[idx] <= t
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (baked.frameStarts[mid] <= t + 1e-9) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const frameIndex = lo;
  const nextFrameIndex = Math.min(n - 1, frameIndex + 1);
  if (frameIndex >= n - 1) {
    return { frameIndex, nextFrameIndex: frameIndex, alpha: 0, clampedTimeSec: t, finished };
  }

  const span = baked.frameStarts[nextFrameIndex] - baked.frameStarts[frameIndex];
  const rawAlpha = span > 1e-6 ? (t - baked.frameStarts[frameIndex]) / span : 0;
  const alpha = rawAlpha < 1e-5 ? 0 : Math.min(1, rawAlpha);
  return { frameIndex, nextFrameIndex, alpha, clampedTimeSec: t, finished };
}

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

/**
 * Apply a precomputed pose directly to a live Three.js Habi rig (and optional cached bone/morph lookup).
 */
export function applyPrecomputedPoseAtTime(
  baked: PrecomputedPoseClip,
  targetRoot: THREE.Object3D,
  timeSec: number,
  options: {
    loop?: boolean;
    interpolate?: boolean;
    restWeight?: number;
    idleBlinkWeight?: number;
    boneLookup?: Map<string, THREE.Bone>;
    morphMeshes?: THREE.Mesh[];
  } = {},
): TimelineSample {
  const loop = Boolean(options.loop);
  const interpolate = options.interpolate ?? true;
  const sample = sampleTimelineAt(baked, timeSec, loop);
  if (baked.frameCount === 0) return sample;

  let boneLookup = options.boneLookup;
  let morphMeshes = options.morphMeshes;
  if (!boneLookup || !morphMeshes) {
    boneLookup = new Map<string, THREE.Bone>();
    morphMeshes = [];
    targetRoot.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && obj.name) {
        boneLookup!.set(obj.name, obj as THREE.Bone);
      }
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.morphTargetDictionary && m.morphTargetInfluences) {
          morphMeshes!.push(m);
        }
      }
    });
  }

  const boneCount = baked.boneNames.length;
  const aBase = sample.frameIndex * boneCount * 4;
  const bBase = sample.nextFrameIndex * boneCount * 4;
  const alpha = interpolate && sample.nextFrameIndex !== sample.frameIndex ? sample.alpha : 0;

  for (let b = 0; b < boneCount; b++) {
    const bone = boneLookup.get(baked.boneNames[b]);
    if (!bone) continue;
    const offA = aBase + b * 4;
    _qA.set(
      baked.quaternions[offA],
      baked.quaternions[offA + 1],
      baked.quaternions[offA + 2],
      baked.quaternions[offA + 3],
    );
    if (alpha > 0) {
      const offB = bBase + b * 4;
      _qB.set(
        baked.quaternions[offB],
        baked.quaternions[offB + 1],
        baked.quaternions[offB + 2],
        baked.quaternions[offB + 3],
      );
      if (_qA.dot(_qB) < 0) {
        _qB.set(-_qB.x, -_qB.y, -_qB.z, -_qB.w);
      }
      _qA.slerp(_qB, alpha).normalize();
    }
    if (options.restWeight) {
      _qB.fromArray(baked.restQuaternions, b * 4).normalize();
      _qA.slerp(_qB, options.restWeight).normalize();
    }
    bone.quaternion.copy(_qA);
  }

  if (morphMeshes.length > 0) {
    const fA = sample.frameIndex * FACE_KEYS.length;
    const fB = sample.nextFrameIndex * FACE_KEYS.length;
    const idleBlink = options.idleBlinkWeight && options.idleBlinkWeight > 0 ? options.idleBlinkWeight : 0;
    for (const m of morphMeshes) {
      const dict = m.morphTargetDictionary!;
      const infl = m.morphTargetInfluences!;
      if (!baked.hasFaceData) {
        infl.fill(0);
      } else {
        for (let k = 0; k < FACE_KEYS.length; k++) {
          const key = FACE_KEYS[k];
          if (!(key in dict)) continue;
          const vA = baked.faceWeights[fA + k];
          if (!Number.isFinite(vA)) {
            infl[dict[key]] = 0;
            continue;
          }
          if (alpha > 0) {
            const vB = baked.faceWeights[fB + k];
            infl[dict[key]] = Number.isFinite(vB) ? vA + (vB - vA) * alpha : vA;
          } else {
            infl[dict[key]] = vA;
          }
          if (options.restWeight) infl[dict[key]] *= 1 - options.restWeight;
        }
      }
      if (idleBlink > 0) {
        if ("eye_blink_L" in dict) infl[dict["eye_blink_L"]] = Math.max(infl[dict["eye_blink_L"]] || 0, idleBlink);
        if ("eye_blink_R" in dict) infl[dict["eye_blink_R"]] = Math.max(infl[dict["eye_blink_R"]] || 0, idleBlink);
      }
    }
  }

  return sample;
}

// Keep transitions outside the source timeline used by diagnostics and frame stepping.
export function applyPlaybackPose(
  baked: PrecomputedPoseClip,
  root: THREE.Object3D,
  seconds: number,
  options: Parameters<typeof applyPrecomputedPoseAtTime>[3] & { idleBlink?: boolean } = {},
): TimelineSample {
  const end = baked.playbackDurationSec;
  const t = options.loop ? ((seconds % end) + end) % end : Math.max(0, Math.min(seconds, end));
  const u = Math.min(1, Math.max(0, Math.min(t, end - t) / REST_TRANSITION_SEC));
  const restWeight = 1 - u * u * (3 - 2 * u);
  const idleBlinkWeight = options.idleBlink ? computeRestIdleBlink(t, end, restWeight) : 0;
  const sample = applyPrecomputedPoseAtTime(baked, root, t - REST_TRANSITION_SEC, {
    ...options,
    loop: false,
    restWeight,
    idleBlinkWeight,
  });
  return { ...sample, finished: !options.loop && t >= end };
}
