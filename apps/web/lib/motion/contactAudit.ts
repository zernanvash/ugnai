import * as THREE from "three";
import type { PrecomputedPoseClip } from "./deterministicPoseClip";

export type ContactZone = "head" | "torso" | "hand_to_hand" | "finger_crossing";

export type ContactEvent = {
  zone: ContactZone;
  severity: "clear_penetration" | "uncertain_contact";
  side: "Left" | "Right" | "Both";
  joint: string;
  startFrame1: number;
  endFrame1: number;
  durationFrames: number;
  maxDepthMm: number;
  peakFrame1: number;
  detail: string;
};

export type ClipContactAudit = {
  clearPenetrationCount: number;
  uncertainContactCount: number;
  maxHeadDepthMm: number;
  maxTorsoDepthMm: number;
  maxHandOverlapMm: number;
  fingerCrossingFrames: number;
  events: ContactEvent[];
};

// Lightweight body proxies calibrated directly from UGNAI-Habi.glb mesh vertex bounds:
// Habi_Head_Mesh: x in [-0.113, 0.113], y in [1.510, 1.784], z in [-0.113, 0.129]
// (Head bone is at y=1.535, so center is ~0.105m above Head bone and +0.008m forward).
const HEAD_OFFSET_Y = 0.105;
const HEAD_OFFSET_Z = 0.008;
const HEAD_RX = 0.113;
const HEAD_RY = 0.130;
const HEAD_RZ = 0.121;

// Habi_Body_Mesh torso/shirt: chest |x|<=0.145, y in [0.95, 1.46], z in [-0.115, 0.120].
const TORSO_RX = 0.145;
const TORSO_RY = 0.24;
const TORSO_RZ = 0.118;

// Hand half-thickness / fingertip radius (12mm)
const HAND_PROBE_RADIUS_M = 0.012;

// Minimum palm-center distance before two palms are clearly interpenetrating (34mm).
// Intentional clapping / touching palms sit around 40-65mm center-to-center.
const PALM_CLEAR_OVERLAP_M = 0.034;
const PALM_UNCERTAIN_CONTACT_M = 0.060;

function findBone(map: Map<string, THREE.Bone>, suffix: string): THREE.Bone | undefined {
  return map.get(`mixamorig:${suffix}`) || map.get(`mixamorig${suffix}`) || map.get(suffix);
}

/**
 * Signed penetration depth (meters, > 0 means inside) into an axis-aligned ellipsoid
 * in a bone's local frame (approximate normal distance).
 */
function ellipsoidPenetrationM(
  point: THREE.Vector3,
  center: THREE.Vector3,
  rx: number,
  ry: number,
  rz: number,
): number {
  const dx = (point.x - center.x) / rx;
  const dy = (point.y - center.y) / ry;
  const dz = (point.z - center.z) / rz;
  const norm = Math.hypot(dx, dy, dz);
  if (norm >= 1) return 0;
  // Approximate Euclidean depth to surface along radial direction
  const rApprox = Math.cbrt(rx * ry * rz);
  return (1 - norm) * rApprox;
}

type RawHit = {
  frame1: number;
  zone: ContactZone;
  severity: "clear_penetration" | "uncertain_contact";
  side: "Left" | "Right" | "Both";
  joint: string;
  depthMm: number;
  detail: string;
};

/**
 * Audit a baked Habi clip for head/torso/hand-to-hand mesh penetrations and adjacent
 * finger crossings using lightweight body proxies matching UGNAI-Habi.glb.
 */
export function auditClipContacts(
  baked: PrecomputedPoseClip,
  solveRoot: THREE.Object3D,
): ClipContactAudit {
  const boneLookup = new Map<string, THREE.Bone>();
  solveRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      boneLookup.set(obj.name, obj as THREE.Bone);
    }
  });
  const orderedBones = baked.boneNames.map((n) => boneLookup.get(n) || null);

  const headBone = findBone(boneLookup, "Head");
  const spine1Bone = findBone(boneLookup, "Spine1");
  const spine2Bone = findBone(boneLookup, "Spine2");

  const sideBones = (side: "Left" | "Right") => ({
    hand: findBone(boneLookup, `${side}Hand`),
    index1: findBone(boneLookup, `${side}HandIndex1`),
    index3: findBone(boneLookup, `${side}HandIndex3`),
    middle1: findBone(boneLookup, `${side}HandMiddle1`),
    middle3: findBone(boneLookup, `${side}HandMiddle3`),
    ring1: findBone(boneLookup, `${side}HandRing1`),
    ring3: findBone(boneLookup, `${side}HandRing3`),
    pinky1: findBone(boneLookup, `${side}HandPinky1`),
    pinky3: findBone(boneLookup, `${side}HandPinky3`),
    thumb3: findBone(boneLookup, `${side}HandThumb3`),
  });

  const leftB = sideBones("Left");
  const rightB = sideBones("Right");

  const rawHits: RawHit[] = [];
  let maxHeadDepthMm = 0;
  let maxTorsoDepthMm = 0;
  let maxHandOverlapMm = 0;
  let fingerCrossingFrames = 0;

  const vHead = new THREE.Vector3();
  const vHeadQ = new THREE.Quaternion();
  const vTorso = new THREE.Vector3();
  const vSpine1 = new THREE.Vector3();
  const vSpine2 = new THREE.Vector3();
  const vPt = new THREE.Vector3();
  const vLocal = new THREE.Vector3();
  const vPalmL = new THREE.Vector3();
  const vPalmR = new THREE.Vector3();
  const vTmp = new THREE.Vector3();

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
    solveRoot.updateMatrixWorld(true);
    const frame1 = i + 1;

    // Update body proxy centers
    let hasHead = false;
    if (headBone) {
      headBone.getWorldPosition(vHead);
      headBone.getWorldQuaternion(vHeadQ);
      vTmp.set(0, HEAD_OFFSET_Y, HEAD_OFFSET_Z).applyQuaternion(vHeadQ);
      vHead.add(vTmp);
      hasHead = true;
    }

    let hasTorso = false;
    if (spine1Bone && spine2Bone) {
      spine1Bone.getWorldPosition(vSpine1);
      spine2Bone.getWorldPosition(vSpine2);
      vTorso.copy(vSpine1).lerp(vSpine2, 0.3);
      hasTorso = true;
    }

    let hasPalmL = false;
    let hasPalmR = false;
    let frameHasCrossing = false;

    for (const [side, sb] of [
      ["Left", leftB],
      ["Right", rightB],
    ] as const) {
      if (!sb.hand || !sb.middle1) continue;
      sb.hand.getWorldPosition(vPt);
      sb.middle1.getWorldPosition(vTmp);
      const palmCenter = vPt.clone().lerp(vTmp, 0.5);
      if (side === "Left") {
        vPalmL.copy(palmCenter);
        hasPalmL = true;
      } else {
        vPalmR.copy(palmCenter);
        hasPalmR = true;
      }

      const probes: Array<{ joint: string; pos: THREE.Vector3 }> = [
        { joint: `${side}Palm`, pos: palmCenter },
      ];
      if (sb.index3) {
        const p = new THREE.Vector3();
        sb.index3.getWorldPosition(p);
        probes.push({ joint: `${side}HandIndex3`, pos: p });
      }
      if (sb.middle3) {
        const p = new THREE.Vector3();
        sb.middle3.getWorldPosition(p);
        probes.push({ joint: `${side}HandMiddle3`, pos: p });
      }
      if (sb.thumb3) {
        const p = new THREE.Vector3();
        sb.thumb3.getWorldPosition(p);
        probes.push({ joint: `${side}HandThumb3`, pos: p });
      }

      // Check head & torso proxy collisions for this hand
      let worstHeadMm = 0;
      let worstHeadJoint = "";
      let worstTorsoMm = 0;
      let worstTorsoJoint = "";

      for (const pr of probes) {
        if (hasHead) {
          // Transform point into head-aligned local coordinates
          vLocal.copy(pr.pos).sub(vHead).applyQuaternion(vHeadQ.clone().invert());
          const dMm =
            ellipsoidPenetrationM(
              vLocal,
              new THREE.Vector3(0, 0, 0),
              HEAD_RX + HAND_PROBE_RADIUS_M,
              HEAD_RY + HAND_PROBE_RADIUS_M,
              HEAD_RZ + HAND_PROBE_RADIUS_M,
            ) * 1000;
          if (dMm > worstHeadMm) {
            worstHeadMm = dMm;
            worstHeadJoint = pr.joint;
          }
        }
        if (hasTorso) {
          const dMm =
            ellipsoidPenetrationM(
              pr.pos,
              vTorso,
              TORSO_RX + HAND_PROBE_RADIUS_M,
              TORSO_RY + HAND_PROBE_RADIUS_M,
              TORSO_RZ + HAND_PROBE_RADIUS_M,
            ) * 1000;
          if (dMm > worstTorsoMm) {
            worstTorsoMm = dMm;
            worstTorsoJoint = pr.joint;
          }
        }
      }

      if (worstHeadMm > maxHeadDepthMm) maxHeadDepthMm = worstHeadMm;
      if (worstTorsoMm > maxTorsoDepthMm) maxTorsoDepthMm = worstTorsoMm;

      if (worstHeadMm >= 22) {
        rawHits.push({
          frame1,
          zone: "head",
          severity: "clear_penetration",
          side,
          joint: worstHeadJoint,
          depthMm: worstHeadMm,
          detail: `head penetration ${worstHeadMm.toFixed(1)}mm`,
        });
      } else if (worstHeadMm >= 6) {
        rawHits.push({
          frame1,
          zone: "head",
          severity: "uncertain_contact",
          side,
          joint: worstHeadJoint,
          depthMm: worstHeadMm,
          detail: `face contact/near-penetration ${worstHeadMm.toFixed(1)}mm`,
        });
      }

      if (worstTorsoMm >= 28) {
        rawHits.push({
          frame1,
          zone: "torso",
          severity: "clear_penetration",
          side,
          joint: worstTorsoJoint,
          depthMm: worstTorsoMm,
          detail: `torso penetration ${worstTorsoMm.toFixed(1)}mm`,
        });
      } else if (worstTorsoMm >= 8) {
        rawHits.push({
          frame1,
          zone: "torso",
          severity: "uncertain_contact",
          side,
          joint: worstTorsoJoint,
          depthMm: worstTorsoMm,
          detail: `chest contact/near-penetration ${worstTorsoMm.toFixed(1)}mm`,
        });
      }

      // Check adjacent finger crossing along palm across-axis (Index -> Middle -> Ring -> Pinky)
      if (sb.index1 && sb.pinky1 && sb.index3 && sb.middle3 && sb.ring3 && sb.pinky3) {
        const pIdx1 = new THREE.Vector3();
        const pPnk1 = new THREE.Vector3();
        sb.index1.getWorldPosition(pIdx1);
        sb.pinky1.getWorldPosition(pPnk1);
        const across = pPnk1.sub(pIdx1);
        if (across.length() > 0.02) {
          across.normalize();
          const tips = [sb.index3, sb.middle3, sb.ring3, sb.pinky3].map((b) => {
            const p = new THREE.Vector3();
            b.getWorldPosition(p);
            return p;
          });
          const projs = tips.map((p) => p.dot(across));
          const pairs: Array<[number, number, string]> = [
            [0, 1, "Index-Middle"],
            [1, 2, "Middle-Ring"],
            [2, 3, "Ring-Pinky"],
          ];
          for (const [a, b, label] of pairs) {
            const overlapM = projs[a] - projs[b];
            const tipDist = tips[a].distanceTo(tips[b]);
            // Flag only when tips are close in 3D AND inverted past 8mm along across axis
            if (overlapM > 0.008 && tipDist < 0.035) {
              frameHasCrossing = true;
              rawHits.push({
                frame1,
                zone: "finger_crossing",
                severity: overlapM > 0.015 ? "clear_penetration" : "uncertain_contact",
                side,
                joint: `${side}:${label}`,
                depthMm: overlapM * 1000,
                detail: `${label} tip inversion ${(overlapM * 1000).toFixed(1)}mm`,
              });
            }
          }
        }
      }
    }

    if (frameHasCrossing) fingerCrossingFrames++;

    // Check two-hand palm interpenetration
    if (hasPalmL && hasPalmR) {
      const distM = vPalmL.distanceTo(vPalmR);
      if (distM < PALM_UNCERTAIN_CONTACT_M) {
        const overlapMm = Math.max(0, (PALM_UNCERTAIN_CONTACT_M - distM) * 1000);
        if (overlapMm > maxHandOverlapMm) maxHandOverlapMm = overlapMm;
        rawHits.push({
          frame1,
          zone: "hand_to_hand",
          severity: distM < PALM_CLEAR_OVERLAP_M ? "clear_penetration" : "uncertain_contact",
          side: "Both",
          joint: "LeftPalm-RightPalm",
          depthMm: overlapMm,
          detail: `palm centers ${(distM * 1000).toFixed(1)}mm apart`,
        });
      }
    }
  }

  // Merge contiguous frame hits with the same (zone, severity, side) into intervals
  const events: ContactEvent[] = [];
  const active = new Map<string, ContactEvent>();

  for (const h of rawHits) {
    const key = `${h.zone}:${h.severity}:${h.side}`;
    const existing = active.get(key);
    if (existing && h.frame1 <= existing.endFrame1 + 1) {
      existing.endFrame1 = h.frame1;
      existing.durationFrames = existing.endFrame1 - existing.startFrame1 + 1;
      if (h.depthMm > existing.maxDepthMm) {
        existing.maxDepthMm = Number(h.depthMm.toFixed(1));
        existing.peakFrame1 = h.frame1;
        existing.joint = h.joint;
        existing.detail = h.detail;
      }
    } else {
      if (existing) events.push(existing);
      active.set(key, {
        zone: h.zone,
        severity: h.severity,
        side: h.side,
        joint: h.joint,
        startFrame1: h.frame1,
        endFrame1: h.frame1,
        durationFrames: 1,
        maxDepthMm: Number(h.depthMm.toFixed(1)),
        peakFrame1: h.frame1,
        detail: h.detail,
      });
    }
  }
  for (const ev of active.values()) events.push(ev);
  events.sort((a, b) => a.startFrame1 - b.startFrame1 || b.maxDepthMm - a.maxDepthMm);

  return {
    clearPenetrationCount: events.filter((e) => e.severity === "clear_penetration").length,
    uncertainContactCount: events.filter((e) => e.severity === "uncertain_contact").length,
    maxHeadDepthMm: Number(maxHeadDepthMm.toFixed(1)),
    maxTorsoDepthMm: Number(maxTorsoDepthMm.toFixed(1)),
    maxHandOverlapMm: Number(maxHandOverlapMm.toFixed(1)),
    fingerCrossingFrames,
    events,
  };
}
