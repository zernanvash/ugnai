import * as THREE from "three";
import type { MotionFrame, Vec3 } from "./types";

const DIGITS = ["HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky"] as const;

export type ConstraintReport = {
  /** True whenever tracking was dropped, low-confidence, non-finite, or heavily clamped -> flag for human FSL review. */
  uncertain: boolean;
  reasons: string[];
  clampedJoints: number;
  maxClampDeg: number;
};

type HandAnatomicalBasis = {
  /** Forward along palm from wrist to middle knuckle (unit vector in rest world space). */
  palmFwd: THREE.Vector3;
  /** Inward palm normal pointing toward palm surface (unit vector in rest world space). */
  palmIn: THREE.Vector3;
  /** Flexion hinge axis = cross(palmFwd, palmIn); +angle ALWAYS curls inward toward palm! */
  flexAxis: THREE.Vector3;
};

function isValidHandLandmarks(pts: Vec3[] | null): pts is Vec3[] {
  if (!pts || pts.length !== 21) return false;
  for (let i = 0; i < 21; i++) {
    const p = pts[i];
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      return false;
    }
  }
  const palmLen = Math.hypot(
    pts[9][0] - pts[0][0],
    pts[9][1] - pts[0][1],
    pts[9][2] - pts[0][2],
  );
  return palmLen >= 15; // reject collapsed/degenerate palms (< 15 mm)
}

/** Extract signed twist angle (radians in [-PI, PI]) of quaternion `q` around unit `axis`. */
function signedTwistAroundAxis(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const proj = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  const twist = new THREE.Quaternion(axis.x * proj, axis.y * proj, axis.z * proj, q.w);
  if (twist.lengthSq() < 1e-10) return 0;
  twist.normalize();
  const sinHalf = Math.hypot(twist.x, twist.y, twist.z);
  const angle = 2 * Math.atan2(sinHalf, Math.abs(twist.w));
  const sign = (twist.x * axis.x + twist.y * axis.y + twist.z * axis.z) * (twist.w < 0 ? -1 : 1);
  return sign >= 0 ? angle : -angle;
}

type BoneRest = {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restWorldHead: THREE.Vector3;
  restWorldAxis: THREE.Vector3;
  length: number;
};

/** Convert UGN.AI Blender Z-up signing vector (x, y_depth, z_up) -> Three.js Y-up (x, z_up, -y_depth). */
function signToThree(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[2], -v[1]);
}

function basisQuat(forward: THREE.Vector3, across: THREE.Vector3): THREE.Quaternion {
  const f = forward.clone().normalize();
  const n = new THREE.Vector3().crossVectors(f, across).normalize();
  const u = new THREE.Vector3().crossVectors(n, f).normalize();
  const m = new THREE.Matrix4().makeBasis(f, u, n);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

function rotDiff(from: THREE.Vector3, to: THREE.Vector3): THREE.Quaternion {
  const f = from.clone().normalize();
  const t = to.clone().normalize();
  if (f.dot(t) < -0.9999) {
    const ortho = Math.abs(f.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const axis = new THREE.Vector3().crossVectors(f, ortho).normalize();
    return new THREE.Quaternion().setFromAxisAngle(axis, Math.PI);
  }
  return new THREE.Quaternion().setFromUnitVectors(f, t);
}

const SHOULDER_FRONT_POLE = new THREE.Vector3(0, 0, 1);

/**
 * Align `restAxis -> dir` through the forward chest axis (+Z) so the hairy-ball
 * twist singularity stays behind the torso (-Z) instead of overhead (-restAxis).
 */
function armRotViaFront(restAxis: THREE.Vector3, dir: THREE.Vector3): THREE.Quaternion {
  return rotDiff(SHOULDER_FRONT_POLE, dir).multiply(rotDiff(restAxis, SHOULDER_FRONT_POLE));
}

/**
 * Pure-TypeScript Three.js retargeter for UGNAI-Schoolboy.glb (65 Mixamo bones + 11 facial morphs).
 * Zero Blender required at runtime!
 */
export class SchoolboyRetargeter {
  private rests = new Map<string, BoneRest>();
  private morphMeshes: THREE.Mesh[] = [];
  private readonly halfRotations: { source: BoneRest; helper: BoneRest }[] = [];
  private prevQuats = new Map<string, THREE.Quaternion>();
  private lastHand: Record<"Left" | "Right", Vec3[] | null> = { Left: null, Right: null };
  private lastPoseWrist: Record<"Left" | "Right", Vec3 | null> = { Left: null, Right: null };
  private missedFrames: Record<"Left" | "Right", number> = { Left: 0, Right: 0 };
  private reacquireFrames: Record<"Left" | "Right", number> = { Left: 0, Right: 0 };
  private lastReliablePole: Record<"Left" | "Right", THREE.Vector3 | null> = { Left: null, Right: null };
  private lastRawTwist: Record<"Left" | "Right", number | null> = { Left: null, Right: null };
  private handBases: Record<"Left" | "Right", HandAnatomicalBasis | null> = { Left: null, Right: null };
  private lastReport: ConstraintReport = { uncertain: false, reasons: [], clampedJoints: 0, maxClampDeg: 0 };

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const bonesByName = new Map<string, THREE.Bone>();

    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const b = obj as THREE.Bone;
        bonesByName.set(b.name, b);
      }
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.morphTargetDictionary && m.morphTargetInfluences) {
          this.morphMeshes.push(m);
        }
      }
    });

    // Capture exact rest-pose world heads, child-derived axes, and rest quaternions
    for (const [name, bone] of bonesByName.entries()) {
      const head = new THREE.Vector3();
      bone.getWorldPosition(head);
      const restWorldQuat = new THREE.Quaternion();
      bone.getWorldQuaternion(restWorldQuat);

      // Find primary child bone to determine exact segment axis & length
      const childBone = bone.children.find((c) => (c as THREE.Bone).isBone) as
        | THREE.Bone
        | undefined;
      const tail = new THREE.Vector3();
      let length = 0.05;
      let axis = new THREE.Vector3(0, 1, 0).applyQuaternion(restWorldQuat).normalize();
      if (childBone) {
        childBone.getWorldPosition(tail);
        const diff = tail.clone().sub(head);
        if (diff.length() > 1e-4) {
          length = diff.length();
          axis = diff.normalize();
        }
      }

      this.rests.set(name, {
        bone,
        restLocalQuat: bone.quaternion.clone(),
        restWorldQuat,
        restWorldHead: head,
        restWorldAxis: axis,
        length,
      });
    }

    // Derive bind-pose anatomical hand axes automatically for both Left and Right sides
    for (const [side, sign] of [
      ["Left", 1],
      ["Right", -1],
    ] as const) {
      for (const [driver, follower] of [["ForeArm", "ElbowVolume"], ["ForeArmRoll", "TwistMid"]]) {
        const source = this.getBone(side + driver);
        const helper = this.getBone(side + follower);
        if (source && helper) this.halfRotations.push({ source, helper });
      }
      const hand = this.getBone(`${side}Hand`);
      const mid1 = this.getBone(`${side}HandMiddle1`);
      const idx1 = this.getBone(`${side}HandIndex1`);
      const pnk1 = this.getBone(`${side}HandPinky1`);
      if (hand && mid1 && idx1 && pnk1) {
        const palmFwd = mid1.restWorldHead.clone().sub(hand.restWorldHead).normalize();
        const across = pnk1.restWorldHead.clone().sub(idx1.restWorldHead).normalize();
        const palmIn = new THREE.Vector3().crossVectors(palmFwd, across).normalize();
        // Rest palms face inward toward body (-sign * X); orient palmIn consistently for both sides
        if (palmIn.dot(new THREE.Vector3(-sign, 0, 0)) < 0) {
          palmIn.negate();
        }
        const flexAxis = new THREE.Vector3().crossVectors(palmFwd, palmIn).normalize();
        const orthoPalmIn = new THREE.Vector3().crossVectors(flexAxis, palmFwd).normalize();
        this.handBases[side] = { palmFwd, palmIn: orthoPalmIn, flexAxis };
      }
    }
  }

  getLastConstraintReport(): ConstraintReport {
    return this.lastReport;
  }

  private getBone(mixamoSuffix: string): BoneRest | undefined {
    // glTF exporter may strip ':' -> 'mixamorigLeftArm' or keep 'mixamorig:LeftArm'
    return (
      this.rests.get(`mixamorig:${mixamoSuffix}`) ||
      this.rests.get(`mixamorig${mixamoSuffix}`) ||
      this.rests.get(mixamoSuffix)
    );
  }

  reset(): void {
    for (const r of this.rests.values()) {
      r.bone.quaternion.copy(r.restLocalQuat);
    }
    for (const m of this.morphMeshes) {
      if (m.morphTargetInfluences) {
        m.morphTargetInfluences.fill(0);
      }
    }
    this.prevQuats.clear();
    this.lastHand.Left = null;
    this.lastHand.Right = null;
    this.lastPoseWrist.Left = null;
    this.lastPoseWrist.Right = null;
    this.missedFrames.Left = 0;
    this.missedFrames.Right = 0;
    this.reacquireFrames.Left = 0;
    this.reacquireFrames.Right = 0;
    this.lastReliablePole.Left = null;
    this.lastReliablePole.Right = null;
    this.lastRawTwist.Left = null;
    this.lastRawTwist.Right = null;
    this.lastReport = { uncertain: false, reasons: [], clampedJoints: 0, maxClampDeg: 0 };
  }

  /** Apply a single normalized MotionFrame directly to the live 3D signing rig with anatomical constraints. */
  applyFrame(frame: MotionFrame, mirrored = false): void {
    const worldDeltas = new Map<string, THREE.Quaternion>();
    const report: ConstraintReport = { uncertain: false, reasons: [], clampedJoints: 0, maxClampDeg: 0 };

    // Gentle torso lean (Spine1 + Spine2) from shoulder slope & center shift
    const spineRest = this.getBone("Spine1");
    const spine2Rest = this.getBone("Spine2");
    if (spineRest && frame.pose && frame.pose.length >= 13) {
      const shL = frame.pose[11];
      const shR = frame.pose[12];
      const dx = shL[0] - shR[0];
      const dz = shL[2] - shR[2];
      const signedDz = dx >= 0 ? dz : -dz;
      const shoulderRoll = Math.max(-0.26, Math.min(0.26, Math.atan2(signedDz, Math.max(Math.abs(dx), 1e-4))));
      const qSpine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.35 * shoulderRoll);
      worldDeltas.set(spineRest.bone.name, qSpine);
      if (spine2Rest) {
        worldDeltas.set(
          spine2Rest.bone.name,
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.55 * shoulderRoll),
        );
      }
    }

    // Head tilt (roll) + head yaw (left/right turn) + head pitch (nod up/down)
    const headRest = this.getBone("Head");
    const neckRest = this.getBone("Neck");
    if (headRest && frame.pose && frame.pose.length >= 9) {
      const nose = frame.pose[0];
      const eL = frame.pose[7];
      const eR = frame.pose[8];
      const dx = eL[0] - eR[0];
      const dz = eL[2] - eR[2];
      const signedDz = dx >= 0 ? dz : -dz;
      const absDx = Math.max(Math.abs(dx), 1e-4);
      const tilt = Math.max(-0.42, Math.min(0.42, Math.atan2(signedDz, absDx)));
      const earMidX = (eL[0] + eR[0]) * 0.5;
      const earMidZ = (eL[2] + eR[2]) * 0.5;
      const yawRaw = ((nose[0] - earMidX) / absDx) * 0.9;
      const yaw = Math.max(-0.55, Math.min(0.55, yawRaw));
      // Subtle pitch (nod up/down) relative to neutral nose-ear offset
      const pitchRaw = ((nose[2] - earMidZ) / absDx + 0.08) * 0.85;
      const pitch = Math.max(-0.32, Math.min(0.32, pitchRaw));

      const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.55 * tilt);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pitch);
      const headQ = qYaw.multiply(qPitch).multiply(qRoll);
      if (neckRest) {
        worldDeltas.set(neckRest.bone.name, new THREE.Quaternion().slerp(headQ, 0.35));
      }
      worldDeltas.set(headRest.bone.name, headQ);
    }

    // Solve both arms & 5-finger hands in Three.js Y-up world space.
    // Note: in mirror mode, X-reflection + Left<->Right swap preserves exact hand chirality.
    // When mirrored=true, avatar Left corresponds to pose[16]/pose[14] and avatar Right to pose[15]/pose[13].
    const hasPose = Boolean(frame.pose && frame.pose.length >= 17);
    const leftWristIdx = mirrored ? 16 : 15;
    const rightWristIdx = mirrored ? 15 : 16;
    const leftElbowIdx = mirrored ? 14 : 13;
    const rightElbowIdx = mirrored ? 13 : 14;
    const leftPoseWrist = hasPose ? frame.pose![leftWristIdx] : null;
    const rightPoseWrist = hasPose ? frame.pose![rightWristIdx] : null;
    const leftPoseElbow = hasPose ? frame.pose![leftElbowIdx] : null;
    const rightPoseElbow = hasPose ? frame.pose![rightElbowIdx] : null;
    const leftElbowVis = frame.poseVisibility?.[leftElbowIdx] ?? 0.85;
    const rightElbowVis = frame.poseVisibility?.[rightElbowIdx] ?? 0.85;
    const leftWristVis = frame.poseVisibility?.[leftWristIdx] ?? 0.85;
    const rightWristVis = frame.poseVisibility?.[rightWristIdx] ?? 0.85;
    const poseNose = hasPose ? frame.pose![0] : null;
    const headWorldDelta = headRest ? worldDeltas.get(headRest.bone.name) ?? null : null;
    this.solveSide(
      "Left",
      1,
      frame.leftHand,
      frame.confidence.left,
      leftPoseWrist,
      leftWristVis,
      leftPoseElbow,
      leftElbowVis,
      poseNose,
      headWorldDelta,
      frame.derivedGuideWrist?.left ?? null,
      worldDeltas,
      report,
    );
    this.solveSide(
      "Right",
      -1,
      frame.rightHand,
      frame.confidence.right,
      rightPoseWrist,
      rightWristVis,
      rightPoseElbow,
      rightElbowVis,
      poseNose,
      headWorldDelta,
      frame.derivedGuideWrist?.right ?? null,
      worldDeltas,
      report,
    );
    this.lastReport = report;

    // Convert world-space delta rotations into local bone quaternions with continuity & smoothing
    const hasPriorPose = this.prevQuats.size > 0;
    for (const [name, deltaW] of worldDeltas.entries()) {
      const r = this.rests.get(name);
      if (!r) continue;
      const parentName = r.bone.parent?.name || "";
      const parentDeltaW = worldDeltas.get(parentName) || new THREE.Quaternion();

      // q_local = restLocal * (restWorld^-1 * parentDeltaW^-1 * deltaW * restWorld)
      const localDelta = r.restWorldQuat
        .clone()
        .invert()
        .multiply(parentDeltaW.clone().invert())
        .multiply(deltaW)
        .multiply(r.restWorldQuat);

      const q = r.restLocalQuat.clone().multiply(localDelta);
      // Untracked digits have no solver history. Blend from the displayed rest
      // pose on late detection, but keep frame zero exact on load or reset.
      const prev = this.prevQuats.get(name) ?? (hasPriorPose ? r.bone.quaternion : undefined);
      if (prev) {
        if (prev.dot(q) < 0) {
          q.set(-q.x, -q.y, -q.z, -q.w);
        }
        // Responsive slerp (One Euro handles landmark jitter; gently blend 2 frames on post-dropout reacquisition)
        const isFinger =
          name.includes("Thumb") ||
          name.includes("Index") ||
          name.includes("Middle") ||
          name.includes("Ring") ||
          name.includes("Pinky");
        const isReacquiring =
          (name.includes("Left") && this.reacquireFrames.Left > 0) ||
          (name.includes("Right") && this.reacquireFrames.Right > 0);
        const alpha = isReacquiring ? 0.42 : isFinger ? 0.78 : 0.68;
        q.copy(prev.clone().slerp(q, alpha));
      }
      this.prevQuats.set(name, q.clone());
      r.bone.quaternion.copy(q);
    }

    // glTF omits Blender constraints. These siblings share the driver's rest axes.
    for (const { source, helper } of this.halfRotations) {
      helper.bone.quaternion.copy(source.restLocalQuat).slerp(source.bone.quaternion, 0.5);
    }

    if (this.reacquireFrames.Left > 0) this.reacquireFrames.Left--;
    if (this.reacquireFrames.Right > 0) this.reacquireFrames.Right--;

    // Apply 11 facial shape keys if present
    if (frame.face) {
      for (const m of this.morphMeshes) {
        const dict = m.morphTargetDictionary!;
        const infl = m.morphTargetInfluences!;
        for (const [k, v] of Object.entries(frame.face)) {
          if (k in dict) infl[dict[k]] = v;
        }
      }
    }
  }

  private solveSide(
    side: "Left" | "Right",
    sign: 1 | -1,
    handPts: Vec3[] | null,
    handConf: number,
    poseWrist: Vec3 | null,
    wristVis: number,
    poseElbow: Vec3 | null,
    elbowVis: number,
    poseNose: Vec3 | null,
    headWorldDelta: THREE.Quaternion | null,
    guideWrist: Vec3 | null,
    worldDeltas: Map<string, THREE.Quaternion>,
    report: ConstraintReport,
  ): void {
    const clav = this.getBone(`${side}Shoulder`);
    const upper = this.getBone(`${side}Arm`);
    const fore = this.getBone(`${side}ForeArm`);
    const foreRoll = this.getBone(`${side}ForeArmRoll`);
    const hand = this.getBone(`${side}Hand`);
    if (!upper || !fore || !hand) return;

    const flagReason = (reason: string) => {
      report.uncertain = true;
      if (!report.reasons.includes(reason)) report.reasons.push(reason);
    };

    // Validate incoming hand landmarks BEFORE caching (reject NaN, Infinity, collapsed palms, or teleport spikes)
    let validHand: Vec3[] | null = null;
    if (handPts !== null) {
      if (!isValidHandLandmarks(handPts)) {
        flagReason(`${side.toLowerCase()}_invalid_landmarks`);
      } else {
        const prevH = this.lastHand[side];
        const isTeleport =
          prevH !== null &&
          this.missedFrames[side] === 0 &&
          Math.hypot(
            handPts[0][0] - prevH[0][0],
            handPts[0][1] - prevH[0][1],
            handPts[0][2] - prevH[0][2],
          ) > 480;
        if (isTeleport) {
          flagReason(`${side.toLowerCase()}_teleport_rejected`);
        } else {
          validHand = handPts;
          if (handConf > 0 && handConf < 0.45) {
            flagReason(`${side.toLowerCase()}_low_confidence`);
          }
        }
      }
    }

    // Temporal continuity across brief dropouts (1-8 frames):
    //  - Preserves cached fused wrist depth Y (NEVER replaces fused depth with raw poseWrist[1]!).
    //  - Applies only visibility-gated RELATIVE pose displacement (poseWrist - lastPoseWrist).
    //  - Smoothly expires prolonged tracking loss (frames 9..24) down to relaxed rest instead of freezing.
    //  - Releases immediately on intentional hand lowering below chest (poseWrist[2] < -220).
    let activeHand = validHand;
    let expireBlend01 = 0;
    const reliablePoseWrist = poseWrist && wristVis >= 0.45 ? poseWrist : null;

    if (validHand) {
      if (this.missedFrames[side] > 0 || !this.lastHand[side]) {
        this.reacquireFrames[side] = 2;
      }
      this.missedFrames[side] = 0;
      this.lastHand[side] = validHand;
      this.lastPoseWrist[side] = reliablePoseWrist ? [...reliablePoseWrist] : null;
    } else if (reliablePoseWrist && reliablePoseWrist[2] < -220) {
      // Intentional hand lowering below chest -> relax cleanly to rest
      this.missedFrames[side] = 0;
      this.lastHand[side] = null;
      this.lastPoseWrist[side] = null;
      activeHand = null;
    } else if (this.lastHand[side]) {
      this.missedFrames[side]++;
      flagReason(`${side.toLowerCase()}_dropout_bridged`);
      if (this.missedFrames[side] > 24) {
        // Prolonged tracking loss expired -> release cleanly to rest
        this.lastHand[side] = null;
        this.lastPoseWrist[side] = null;
        activeHand = null;
      } else {
        const held = this.lastHand[side]!;
        const prevPW = this.lastPoseWrist[side];
        if (reliablePoseWrist && prevPW) {
          // Relative pose displacement preserves cached fused optical+pose depth Y!
          const dx = Math.max(-120, Math.min(120, reliablePoseWrist[0] - prevPW[0]));
          const dy = Math.max(-40, Math.min(40, (reliablePoseWrist[1] - prevPW[1]) * 0.25));
          const dz = Math.max(-120, Math.min(120, reliablePoseWrist[2] - prevPW[2]));
          activeHand = held.map(([x, y, z]) => [x + dx, y + dy, z + dz] as Vec3);
        } else {
          activeHand = held;
        }
        if (this.missedFrames[side] > 8) {
          expireBlend01 = (this.missedFrames[side] - 8) / 16;
        }
      }
    }

    const restShoulder = upper.restWorldHead;
    const a = upper.length;
    // If rig has a dedicated ForeArmRoll bone (e.g. Habi), total forearm span is fore + foreRoll!
    const b = foreRoll ? fore.length + foreRoll.length : fore.length;

    const restTarget = signToThree([sign * 0.24, -0.04, restShoulder.y - 0.48]);
    let target: THREE.Vector3;
    if (activeHand && activeHand.length === 21) {
      const [x, y, z] = activeHand[0];
      // Project wrist target into anatomically feasible torso-relative signing envelope.
      // Note: in normalize.ts, shoulders sit at z = +60, so (z - 60) aligns directly with restShoulder.y!
      const baseDepth = 0.11 + (-y - 240) * 0.00118;
      let feasibleX = Math.max(-0.58, Math.min(0.58, x * 0.00105));
      let feasibleZ = Math.max(
        restShoulder.y - 0.56,
        Math.min(restShoulder.y + 0.54, restShoulder.y + (z - 60) * 0.00092),
      );
      // Allow hands beside the head (ear/temple zone) to reach back cleanly to z=0.015m instead of floating 9cm forward!
      const isEarZone = Math.abs(feasibleX) > 0.095 && feasibleZ > restShoulder.y + 0.06 && y > -275;
      const raise01Pre = Math.max(0, Math.min(1, ((z - 60) * 0.00092 + 0.48) / 0.22));
      const minBaseDepth = isEarZone ? 0.015 : 0.04 + raise01Pre * 0.045;
      let depthForward = Math.max(minBaseDepth, Math.min(0.565, baseDepth));
      if (isEarZone) {
        depthForward = Math.max(0.015, Math.min(depthForward, 0.045));
      }

      // Face-relative contact refinement: when hand approaches the face (mouth, ear, brow),
      // align wrist relative to the user's actual nose (pose[0]) -> Habi's rotated Head frame!
      const headRest = this.getBone("Head");
      if (headRest && poseNose) {
        const tipMid = activeHand[12];
        const distToNose = Math.hypot(tipMid[0] - poseNose[0], tipMid[2] - poseNose[2]);
        if (distToNose < 260 && y > -300) {
          const faceProx01 = Math.max(0, Math.min(1, (260 - distToNose) / 120));
          // Habi's nose sits ~0.085m above Head base (1.535 + 0.085 = 1.620m)
          const habiNoseLocal = new THREE.Vector3(
            (x - poseNose[0]) * 0.00096,
            (z - poseNose[2]) * 0.00086,
            0,
          );
          if (headWorldDelta) {
            habiNoseLocal.applyQuaternion(headWorldDelta);
          }
          const faceAlignedX = headRest.restWorldHead.x + habiNoseLocal.x;
          const faceAlignedZ = headRest.restWorldHead.y + 0.085 + habiNoseLocal.y;
          feasibleX = feasibleX * (1 - faceProx01 * 0.7) + faceAlignedX * (faceProx01 * 0.7);
          feasibleZ = feasibleZ * (1 - faceProx01 * 0.7) + faceAlignedZ * (faceProx01 * 0.7);
        }
      }

      const targetBlender: Vec3 = [feasibleX, -depthForward, feasibleZ];
      target = signToThree(targetBlender);
      if (expireBlend01 > 0) {
        target.lerp(restTarget, expireBlend01);
      }
      // Soft head-contact clearance: preserve chin/cheek/ear touch while preventing skull clipping
      if (headRest) {
        const headCenter = headRest.restWorldHead.clone().add(new THREE.Vector3(0, 0.09, 0));
        const fromHead = target.clone().sub(headCenter);
        const minHeadDist = 0.112;
        if (fromHead.length() > 1e-4 && fromHead.length() < minHeadDist) {
          target.copy(headCenter).add(fromHead.normalize().multiplyScalar(minHeadDist));
        }
      }
      // Soft torso-surface clearance: preserve natural chest contact while preventing deep shirt/rib penetration
      const spine1Rest = this.getBone("Spine1");
      const spine2Rest = this.getBone("Spine2");
      if (spine1Rest && spine2Rest) {
        const torsoCenterY = spine1Rest.restWorldHead.y * 0.7 + spine2Rest.restWorldHead.y * 0.3;
        const nx = target.x / 0.165;
        const ny = (target.y - torsoCenterY) / 0.25;
        const radial2 = nx * nx + ny * ny;
        if (radial2 < 1 && target.z < 0.145) {
          const minTorsoZ = 0.085 + 0.06 * Math.sqrt(1 - radial2);
          if (target.z < minTorsoZ) {
            target.z = minTorsoZ;
          }
        }
      }
    } else if (guideWrist) {
      // Derived arm-only wrist transition when hand landmarks haven't locked yet (keeps hand/fingers unfabricated)
      const gx = Math.max(-0.58, Math.min(0.58, guideWrist[0] * 0.00105));
      const gRaise01 = Math.max(0, Math.min(1, ((guideWrist[2] - 60) * 0.00092 + 0.48) / 0.22));
      const gMinDepth = 0.04 + gRaise01 * 0.045;
      const gd = Math.max(gMinDepth, Math.min(0.565, 0.11 + (-guideWrist[1] - 240) * 0.00118));
      const gz = Math.max(
        restShoulder.y - 0.56,
        Math.min(restShoulder.y + 0.54, restShoulder.y + (guideWrist[2] - 60) * 0.00092),
      );
      target = signToThree([gx, -gd, gz]);
    } else {
      // Relaxed resting arm when hand is lowered out of frame or expired
      target = restTarget;
    }

    // Automatic fluid clavicle lift & forward protraction for high/cross-body/forward reaches
    const hasArmTarget = Boolean(activeHand || guideWrist);
    let shoulder = restShoulder.clone();
    if (clav && hasArmTarget) {
      const lift = Math.max(-0.05, Math.min(0.22, (target.y - (restShoulder.y - 0.08)) * 0.48));
      const protract = Math.max(0, Math.min(0.18, (target.z - 0.22) * 0.42));
      const qLift = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sign * lift);
      const qPro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -sign * protract);
      const clavQ = qPro.multiply(qLift);
      worldDeltas.set(clav.bone.name, clavQ);
      const clavVec = restShoulder.clone().sub(clav.restWorldHead).applyQuaternion(clavQ);
      shoulder = clav.restWorldHead.clone().add(clavVec);
    } else if (clav) {
      worldDeltas.set(clav.bone.name, new THREE.Quaternion());
    }

    const ray = target.clone().sub(shoulder);
    // Allow up to 99.6% of (a + b) for true straight-arm forward pointing (~10 deg min flexion vs 32.5 deg at 96%)
    const d = Math.max(0.05, Math.min(ray.length(), (a + b) * 0.996));
    const fDir = ray.clone().normalize();
    // Visibility-gated, axial-safe IK elbow pole:
    //  - Never trust an occluded elbow (elbowVis < 0.55) when the hand hides the arm during forward pointing!
    //  - Never normalize a nearly axial pole (perpLen < 0.07) when arm extends straight at the camera!
    //  - Fall back smoothly to lastReliablePole + soft anatomical downward bias.
    // Continuous elevation-blended default elbow pole so low active hands match rest elbow smoothly
    const restPole = signToThree([sign * 0.35, 0.9, -0.45]).normalize();
    const activePole = signToThree([sign * 0.48, 0.22, -1.0]).normalize();
    const raise01 = hasArmTarget ? Math.max(0, Math.min(1, (target.y - restTarget.y) / 0.22)) : 0;
    const defaultPole = restPole.clone().lerp(activePole, raise01).normalize();
    let pole = this.lastReliablePole[side]
      ? this.lastReliablePole[side]!.clone().multiplyScalar(0.65).add(defaultPole.clone().multiplyScalar(0.35))
      : defaultPole.clone();
    if (activeHand && poseElbow && elbowVis >= 0.55) {
      const elDepth = Math.max(0.05, Math.min(0.42, 0.08 + (-poseElbow[1] - 200) * 0.00075));
      const elTarget = signToThree([
        poseElbow[0] * 0.00105,
        -elDepth,
        restShoulder.y + 0.03 + poseElbow[2] * 0.00092,
      ]);
      const midSW = shoulder.clone().add(target).multiplyScalar(0.5);
      const rawPosePole = elTarget.sub(midSW);
      const perpPosePole = rawPosePole.clone().addScaledVector(fDir, -rawPosePole.dot(fDir));
      // Only update reliable pole if perpendicular component is strong (not collinear/axial!)
      if (perpPosePole.length() > 0.07) {
        const cleanPole = perpPosePole
          .normalize()
          .multiplyScalar(0.72)
          .add(defaultPole.clone().multiplyScalar(0.28))
          .normalize();
        const blendedPole = restPole.clone().lerp(cleanPole, Math.min(1, 0.15 + raise01 * 1.15)).normalize();
        this.lastReliablePole[side] = blendedPole.clone();
        pole = blendedPole;
      }
    }
    const bendPerp = pole.clone().addScaledVector(fDir, -pole.dot(fDir));
    const bend =
      bendPerp.lengthSq() > 1e-6
        ? bendPerp.normalize()
        : defaultPole.clone().addScaledVector(fDir, -defaultPole.dot(fDir)).normalize();
    const u = (a * a - b * b + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, a * a - u * u));
    const elbow = shoulder.clone().addScaledVector(fDir, u).addScaledVector(bend, h);
    const wrist = shoulder.clone().addScaledVector(fDir, d);

    const upperDir = elbow.clone().sub(shoulder).normalize();
    const upperRot = armRotViaFront(upper.restWorldAxis, upperDir);
    worldDeltas.set(upper.bone.name, upperRot);
    const foreDir = wrist.clone().sub(elbow).normalize();
    // Forward-pole baseline eliminates both -restAxis overhead singularity and 90-deg elbow-plane swing spikes
    const foreBase = armRotViaFront(fore.restWorldAxis, foreDir);

    if (!activeHand || activeHand.length !== 21) {
      this.lastRawTwist[side] = null;
      worldDeltas.set(fore.bone.name, foreBase);
      if (foreRoll) worldDeltas.set(foreRoll.bone.name, foreBase.clone());
      worldDeltas.set(hand.bone.name, foreBase.clone());
      return;
    }

    const mid1 = this.getBone(`${side}HandMiddle1`);
    const idx1 = this.getBone(`${side}HandIndex1`);
    const pnk1 = this.getBone(`${side}HandPinky1`);
    if (!mid1 || !idx1 || !pnk1) return;

    const restPalm = basisQuat(
      mid1.restWorldHead.clone().sub(hand.restWorldHead),
      pnk1.restWorldHead.clone().sub(idx1.restWorldHead),
    );
    const pts3 = activeHand.map(signToThree);
    // Pinky MCP (17) minus Index MCP (5) matches rest pnk1 - idx1 for BOTH normal and mirrored modes
    // (X-reflection + Left<->Right swap preserves hand chirality).
    const acrossVec = pts3[17].clone().sub(pts3[5]);
    const palm = basisQuat(
      pts3[9].clone().sub(pts3[0]),
      acrossVec,
    ).multiply(restPalm.clone().invert());

    const foreFullTwist = rotDiff(fore.restWorldAxis.clone().applyQuaternion(palm), foreDir).multiply(
      palm,
    );
    const basis = this.handBases[side];

    // 1. Decompose forearm pronation/supination twist around foreDir with 2pi continuity (prevents ±180 wrap flips)
    const relTwistQ = foreFullTwist.clone().multiply(foreBase.clone().invert());
    let rawTwistRad = signedTwistAroundAxis(relTwistQ, foreDir);
    const prevTwist = this.lastRawTwist[side];
    if (prevTwist !== null) {
      while (rawTwistRad - prevTwist > Math.PI) rawTwistRad -= 2 * Math.PI;
      while (rawTwistRad - prevTwist < -Math.PI) rawTwistRad += 2 * Math.PI;
    }
    this.lastRawTwist[side] = rawTwistRad;
    const clampedTwistRad = Math.max(-1.57, Math.min(1.57, rawTwistRad));
    const qTwistFull = new THREE.Quaternion().setFromAxisAngle(foreDir, clampedTwistRad);
    const foreWithTwist = qTwistFull.clone().multiply(foreBase);

    if (foreRoll) {
      // Dedicated ForeArmRoll absorbs 65% of bounded pronation/supination -> zero elbow pinching!
      worldDeltas.set(fore.bone.name, foreBase);
      const qTwistRoll = new THREE.Quaternion().setFromAxisAngle(foreDir, clampedTwistRad * 0.65);
      worldDeltas.set(foreRoll.bone.name, qTwistRoll.multiply(foreBase));
    } else {
      const qTwistFallback = new THREE.Quaternion().setFromAxisAngle(foreDir, clampedTwistRad * 0.4);
      worldDeltas.set(fore.bone.name, qTwistFallback.multiply(foreBase));
    }

    // 2. Decompose wrist bend into independent Flexion/Extension (±75 deg) and Radial/Ulnar Deviation (-26/+33 deg)
    let clampedPalm = palm;
    if (basis) {
      const qWristLocal = foreWithTwist.clone().invert().multiply(palm);
      const handFwdInFore = basis.palmFwd.clone().applyQuaternion(qWristLocal).normalize();
      const rawWFlex = Math.atan2(
        handFwdInFore.dot(basis.palmIn),
        handFwdInFore.dot(basis.palmFwd),
      );
      const rawWDev = Math.atan2(
        handFwdInFore.dot(basis.flexAxis),
        Math.hypot(handFwdInFore.dot(basis.palmFwd), handFwdInFore.dot(basis.palmIn)),
      );
      const wFlex = Math.max(-1.31, Math.min(1.36, rawWFlex));
      // Signed radial/ulnar limit: flexAxis points toward pinky on Right (+33 deg ulnar) or index on Left (-26 deg radial)
      const devMin = side === "Right" ? -0.45 : -0.58;
      const devMax = side === "Right" ? 0.58 : 0.45;
      const wDev = Math.max(devMin, Math.min(devMax, rawWDev));
      const wristClampDeg =
        (Math.max(Math.abs(rawWFlex - wFlex), Math.abs(rawWDev - wDev)) * 180) / Math.PI;
      if (wristClampDeg > 15) {
        report.clampedJoints++;
        report.maxClampDeg = Math.max(report.maxClampDeg, Math.round(wristClampDeg));
        flagReason(`${side.toLowerCase()}_wrist_clamped`);
      }
      const qFlex = new THREE.Quaternion().setFromAxisAngle(basis.flexAxis, wFlex);
      const qDev = new THREE.Quaternion().setFromAxisAngle(basis.palmIn, -wDev);
      clampedPalm = foreWithTwist.clone().multiply(qDev).multiply(qFlex);
    }
    worldDeltas.set(hand.bone.name, clampedPalm);

    // 3. Signed Anatomical Finger Constraints (in true unclamped palm frame so wrist clamping never injects curl!)
    const truePalmInv = palm.clone().invert();
    for (let i = 0; i < DIGITS.length; i++) {
      const digit = DIGITS[i];
      const isThumb = digit === "HandThumb";
      const br0 = this.getBone(`${side}${digit}1`);
      if (!br0) continue;

      if (!isThumb && basis) {
        // Finger-specific rest basis: f0 = rest finger axis, flexAxis curls strictly inward toward palmIn!
        const f0 = br0.restWorldAxis.clone().normalize();
        const fFlexAxis = new THREE.Vector3().crossVectors(f0, basis.palmIn).normalize();
        const fPalmIn = new THREE.Vector3().crossVectors(fFlexAxis, f0).normalize();

        let parentRel = new THREE.Quaternion();
        let parentFlexRad = 0;
        let mcpFlexClampExcess = 0;
        for (let j = 0; j < 3; j++) {
          const k = 1 + 4 * i + j;
          const br = this.getBone(`${side}${digit}${j + 1}`);
          if (!br) continue;
          const rawSeg = pts3[k + 1].clone().sub(pts3[k]);
          if (rawSeg.lengthSq() < 1e-6) continue;
          // A clamped parent joint must not transfer excess curl to a straight child joint.
          // Measure the true segment bend before transforming into palm space.
          let tipLimit = Math.PI;
          if (j === 2) {
            const incoming = pts3[k].clone().sub(pts3[k - 1]);
            if (incoming.lengthSq() >= 1e-6) tipLimit = incoming.angleTo(rawSeg);
          } else if (j === 1 && mcpFlexClampExcess > 0) {
            const incoming = pts3[k].clone().sub(pts3[k - 1]);
            if (incoming.lengthSq() >= 1e-6) {
              const segAngle = incoming.angleTo(rawSeg);
              const blend = Math.min(1, mcpFlexClampExcess / 0.25);
              tipLimit = 1.92 * (1 - blend) + segAngle * blend;
            }
          }
          const localWant = rawSeg.normalize().applyQuaternion(truePalmInv);
          // Express target segment in parent phalanx's constrained rest frame
          const wantInParent = localWant.clone().applyQuaternion(parentRel.clone().invert()).normalize();

          const fwdC = wantInParent.dot(f0);
          const flexC = wantInParent.dot(fPalmIn);
          const latC = wantInParent.dot(fFlexAxis);
          let rawFlex = Math.atan2(flexC, fwdC);
          // Unwrap +180/-180 wraparound on tightly curled fingers (prevents -178 deg from clamping to -5 deg)
          if (j > 0 && rawFlex < -2.1) {
            // A nearly folded joint can cross -pi even with a straight knuckle.
            // Use prior bend only at the middle hinge (PIP). The fingertip can straighten independently.
            const prior = this.prevQuats.get(br.bone.name);
            if (parentFlexRad > 1.0 || (j === 1 && prior && prior.angleTo(br.restLocalQuat) > 1.0)) {
              rawFlex += 2 * Math.PI;
            }
          }
          const rawLat = Math.atan2(latC, Math.hypot(fwdC, flexC));

          let qLocal: THREE.Quaternion;
          let appliedFlex = 0;
          if (j === 0) {
            // MCP: 2-DOF universal joint (signed flexion [-15°, +95°] + independent knuckle spread [±24°])
            const cFlex = Math.max(-0.26, Math.min(1.66, rawFlex));
            const cLat = Math.max(-0.42, Math.min(0.42, rawLat));
            mcpFlexClampExcess = Math.max(0, rawFlex - cFlex);
            const clampDeg = (Math.max(Math.abs(rawFlex - cFlex), Math.abs(rawLat - cLat)) * 180) / Math.PI;
            if (clampDeg > 35) {
              report.clampedJoints++;
              report.maxClampDeg = Math.max(report.maxClampDeg, Math.round(clampDeg));
              flagReason(`${side.toLowerCase()}_finger_clamped`);
            }
            appliedFlex = cFlex;
            const qF = new THREE.Quaternion().setFromAxisAngle(fFlexAxis, cFlex);
            const qS = new THREE.Quaternion().setFromAxisAngle(fPalmIn, -cLat);
            qLocal = qS.multiply(qF);
          } else {
            // PIP (j=1) & DIP (j=2): STRICT 1-DOF SIGNED HINGE (ZERO sideways bend = 0.0 deg lateral!)
            // Rejects impossible 90° sideways bends AND reverse backward hyperextension!
            const minFlex = -0.087; // -5 deg max natural extension
            const maxFlex = j === 1 ? 1.92 : 1.57; // PIP +110 deg, DIP +90 deg
            // If a sideways tracking spike pushes target nearly perpendicular to flexion plane, hold straight (0)
            const inPlaneMag = Math.hypot(fwdC, flexC);
            const effectiveRawFlex = inPlaneMag < 0.25 ? 0 : rawFlex;
            const cFlex = Math.max(minFlex, Math.min(maxFlex, tipLimit, effectiveRawFlex));
            const latDeg = (Math.abs(rawLat) * 180) / Math.PI;
            const flexErrDeg = (Math.abs(effectiveRawFlex - cFlex) * 180) / Math.PI;
            const clampDeg = Math.max(latDeg, flexErrDeg);
            if (clampDeg > 35) {
              report.clampedJoints++;
              report.maxClampDeg = Math.max(report.maxClampDeg, Math.round(clampDeg));
              flagReason(`${side.toLowerCase()}_finger_clamped`);
            }
            appliedFlex = cFlex;
            qLocal = new THREE.Quaternion().setFromAxisAngle(fFlexAxis, cFlex);
          }

          parentFlexRad += appliedFlex;
          parentRel = parentRel.clone().multiply(qLocal);
          worldDeltas.set(br.bone.name, clampedPalm.clone().multiply(parentRel));
        }
      } else {
        // Thumb (separate 3-joint opposition model: wide CMC saddle cone + signed MCP/IP hinges)
        let parentRel = new THREE.Quaternion();
        for (let j = 0; j < 3; j++) {
          const k = 1 + 4 * i + j;
          const br = this.getBone(`${side}${digit}${j + 1}`);
          if (!br) continue;
          const rawSeg = pts3[k + 1].clone().sub(pts3[k]);
          if (rawSeg.lengthSq() < 1e-6) continue;
          const localWant = rawSeg.normalize().applyQuaternion(truePalmInv);
          if (j === 0 || !basis) {
            // Thumb CMC saddle joint: preserve full opposition cone (<= 1.25 rad)
            const segRot = rotDiff(br.restWorldAxis, localWant);
            const ang = segRot.angleTo(new THREE.Quaternion());
            const clampedSeg = ang > 1.25 ? new THREE.Quaternion().slerp(segRot, 1.25 / ang) : segRot;
            parentRel = clampedSeg;
            worldDeltas.set(br.bone.name, clampedPalm.clone().multiply(clampedSeg));
          } else {
            // Thumb MCP & IP: signed hinge bending inward toward palmIn
            const t0 = br.restWorldAxis.clone().normalize();
            const tFlexAxis = new THREE.Vector3().crossVectors(t0, basis.palmIn).normalize();
            const tPalmIn = new THREE.Vector3().crossVectors(tFlexAxis, t0).normalize();
            const wantInParent = localWant.clone().applyQuaternion(parentRel.clone().invert()).normalize();
            const fwdC = wantInParent.dot(t0);
            const flexC = wantInParent.dot(tPalmIn);
            const rawFlex = Math.atan2(flexC, fwdC);
            const cFlex = Math.max(-0.22, Math.min(j === 1 ? 1.25 : 1.48, rawFlex));
            const qLocal = new THREE.Quaternion().setFromAxisAngle(tFlexAxis, cFlex);
            parentRel = parentRel.clone().multiply(qLocal);
            worldDeltas.set(br.bone.name, clampedPalm.clone().multiply(parentRel));
          }
        }
      }
    }
  }
}
