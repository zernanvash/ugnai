/**
 * Dropout & temporal continuity benchmark (Log 25 reproduction + full edge-case suite).
 * Measures worst single-frame wrist displacement (cm), worst elbow flexion jump (deg),
 * and final settled pose across:
 *  - 1, 2, and 3 consecutive dropped frames (both Left and Right hands)
 *  - Stationary full forward reach (Codex Log 25 24.2 cm repro)
 *  - Moving hand with 2-frame dropout & smooth reacquisition
 *  - Intentional hand lowering below chest
 *  - Prolonged tracking loss (>28 frames -> graceful expiration to rest, not frozen)
 *  - Dropout with missing Pose (pose === null)
 *  - Deliberate index curl control through 1-frame dropout
 */

import fs from "node:fs";
import * as THREE from "three";
import { LiveNormalizer } from "../lib/motion/normalize.ts";
import { OneEuroMotionFilter } from "../lib/motion/oneEuro.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

function loadHabiSkeleton() {
  const buf = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const root = new THREE.Group();
  const objs = gltf.nodes.map((n) => {
    const isBone = n.name && n.name.startsWith("mixamorig:");
    const o = isBone ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name || "";
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  const hasParent = new Set();
  gltf.nodes.forEach((n, i) => {
    (n.children || []).forEach((c) => {
      objs[i].add(objs[c]);
      hasParent.add(c);
    });
  });
  objs.forEach((o, i) => {
    if (!hasParent.has(i)) root.add(o);
  });
  root.updateMatrixWorld(true);
  return root;
}

function measureSide(root, side) {
  root.updateMatrixWorld(true);
  const pos = (suffix) => {
    const b = root.getObjectByName(`mixamorig:${side}${suffix}`);
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    return v;
  };
  const sh = pos("Arm");
  const el = pos("ForeArm");
  const wr = pos("Hand");
  const u = el.clone().sub(sh).normalize();
  const f = wr.clone().sub(el).normalize();
  const flexDeg = (Math.acos(Math.max(-1, Math.min(1, u.dot(f)))) * 180) / Math.PI;
  return { wr, flexDeg };
}

function synthFrame({
  t = 0,
  side = "Left",
  wristCamM = [0.18, -0.06, 0.38],
  pitchRad = (70 * Math.PI) / 180,
  indexCurlRad = 0,
  dropHand = false,
  dropPose = false,
  elbowVis = 0.18,
  wristVis = 0.9,
}) {
  const sign = side === "Left" ? 1 : -1;
  const f = 1.15;
  const aspect = 720 / 1280;
  const shoulderZ = 0.90;
  const proj = ([x, y, z]) => [0.5 + (f * x) / z, 0.5 + (f * y) / (z * aspect), z - shoulderZ];

  const rot = new THREE.Euler(pitchRad, 0, 0, "YXZ");
  const q = new THREE.Quaternion().setFromEuler(rot);
  const localPts = Array.from({ length: 21 }, () => new THREE.Vector3());
  localPts[0].set(0, 0, 0);
  localPts[1].set(-sign * 0.030, -0.025, 0.005);
  localPts[2].set(-sign * 0.045, -0.050, 0.005);
  localPts[3].set(-sign * 0.052, -0.072, 0.005);
  localPts[4].set(-sign * 0.055, -0.090, 0.005);
  localPts[5].set(-sign * 0.032, -0.082, 0);
  localPts[9].set(0, -0.088, 0);
  localPts[13].set(sign * 0.026, -0.084, 0);
  localPts[17].set(sign * 0.045, -0.074, 0);

  const addFinger = (mcpIdx, lens, curl) => {
    let cur = localPts[mcpIdx].clone();
    let ang = 0;
    for (let j = 0; j < 3; j++) {
      ang += j === 0 ? curl * 0.45 : curl * 0.65;
      const dir = new THREE.Vector3(0, -Math.cos(ang), -Math.sin(ang));
      cur = cur.clone().addScaledVector(dir, lens[j]);
      localPts[mcpIdx + j + 1].copy(cur);
    }
  };
  addFinger(5, [0.036, 0.024, 0.018], indexCurlRad);
  addFinger(9, [0.040, 0.027, 0.019], 1.25);
  addFinger(13, [0.037, 0.025, 0.018], 1.30);
  addFinger(17, [0.030, 0.020, 0.016], 1.30);

  const worldPts = localPts.map((p) => {
    const r = p.clone().applyQuaternion(q);
    return [r.x, r.y, r.z];
  });
  const imgPts = worldPts.map(([dx, dy, dz]) =>
    proj([wristCamM[0] + dx, wristCamM[1] + dy, wristCamM[2] + dz]),
  );

  let pose = null;
  let poseVisibility = null;
  if (!dropPose) {
    pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    pose[0] = proj([0, -0.22, shoulderZ - 0.04]);
    pose[7] = proj([0.08, -0.22, shoulderZ]);
    pose[8] = proj([-0.08, -0.22, shoulderZ]);
    pose[11] = proj([0.18, 0.0, shoulderZ]);
    pose[12] = proj([-0.18, 0.0, shoulderZ]);
    pose[13] = proj([0.22, 0.16, side === "Left" ? (shoulderZ + wristCamM[2]) * 0.5 : shoulderZ]);
    pose[14] = proj([-0.22, 0.16, side === "Right" ? (shoulderZ + wristCamM[2]) * 0.5 : shoulderZ]);
    pose[15] = side === "Left" ? proj(wristCamM) : proj([0.22, 0.35, shoulderZ]);
    pose[16] = side === "Right" ? proj(wristCamM) : proj([-0.22, 0.35, shoulderZ]);
    poseVisibility = Array.from({ length: 17 }, () => 0.92);
    poseVisibility[side === "Left" ? 13 : 14] = elbowVis;
    poseVisibility[side === "Left" ? 15 : 16] = wristVis;
  }

  return {
    t,
    videoWidth: 1280,
    videoHeight: 720,
    pose,
    poseVisibility,
    leftHand: side === "Left" && !dropHand ? imgPts : null,
    rightHand: side === "Right" && !dropHand ? imgPts : null,
    leftHandWorld: side === "Left" && !dropHand ? worldPts : null,
    rightHandWorld: side === "Right" && !dropHand ? worldPts : null,
    face: null,
    confidence: {
      pose: dropPose ? 0 : 0.9,
      left: side === "Left" && !dropHand ? 0.92 : 0,
      right: side === "Right" && !dropHand ? 0.92 : 0,
      face: 0,
    },
  };
}

function runDropoutCase(label, { side = "Left", dropFrames = [15], totalFrames = 20, moving = false, lowerAt = null, dropPoseOnDrop = false, indexCurlRad = 0 }) {
  const root = loadHabiSkeleton();
  const rig = new SchoolboyRetargeter(root);
  const norm = new LiveNormalizer();
  const filter = new OneEuroMotionFilter();
  const sign = side === "Left" ? 1 : -1;

  let prev = null;
  let maxDispCm = 0;
  let maxFlexJumpDeg = 0;
  let lastM = null;
  const dropSet = new Set(dropFrames);

  for (let i = 0; i < totalFrames; i++) {
    const isDropped = dropSet.has(i);
    let x = sign * 0.18;
    let y = -0.06;
    let z = 0.38;
    if (moving) {
      x = sign * (0.14 + (i / totalFrames) * 0.14);
      y = -0.06 + Math.sin(i * 0.25) * 0.04;
    }
    if (lowerAt !== null && i >= lowerAt) {
      y = 0.42; // lowered well below chest
      z = 0.85;
    }
    const raw = synthFrame({
      t: i / 30,
      side,
      wristCamM: [x, y, z],
      pitchRad: (70 * Math.PI) / 180,
      indexCurlRad,
      dropHand: isDropped || (lowerAt !== null && i >= lowerAt),
      dropPose: dropPoseOnDrop && isDropped,
    });
    rig.applyFrame(filter.filter(norm.normalize(raw, false)), false);
    const cur = measureSide(root, side);
    if (prev && i >= 12) {
      const dispCm = cur.wr.distanceTo(prev.wr) * 100;
      const flexJump = Math.abs(cur.flexDeg - prev.flexDeg);
      if (dispCm > maxDispCm) maxDispCm = dispCm;
      if (flexJump > maxFlexJumpDeg) maxFlexJumpDeg = flexJump;
    }
    prev = cur;
    lastM = cur;
  }

  return {
    label,
    maxSingleFrameDispCm: Number(maxDispCm.toFixed(2)),
    maxFlexJumpDeg: Number(maxFlexJumpDeg.toFixed(1)),
    finalWristZ_m: Number(lastM.wr.z.toFixed(3)),
    finalWristY_m: Number(lastM.wr.y.toFixed(3)),
    finalFlexDeg: Number(lastM.flexDeg.toFixed(1)),
  };
}

console.log("=== DROPOUT & TEMPORAL CONTINUITY BENCHMARK ===");
const cases = [
  runDropoutCase("1. Left 1-frame dropout at full reach (Log 25 repro)", { side: "Left", dropFrames: [15] }),
  runDropoutCase("2. Left 3-frame dropout at full reach", { side: "Left", dropFrames: [15, 16, 17], totalFrames: 22 }),
  runDropoutCase("3. Right 1-frame dropout at full reach", { side: "Right", dropFrames: [15] }),
  runDropoutCase("4. Right 3-frame dropout at full reach", { side: "Right", dropFrames: [15, 16, 17], totalFrames: 22 }),
  runDropoutCase("5. Moving Left hand + 2-frame dropout & reacquisition", { side: "Left", dropFrames: [15, 16], totalFrames: 24, moving: true }),
  runDropoutCase("6. No-Pose 2-frame dropout", { side: "Left", dropFrames: [15, 16], totalFrames: 22, dropPoseOnDrop: true }),
  runDropoutCase("7. Intentional hand lowering (frame 15+)", { side: "Left", dropFrames: [], lowerAt: 15, totalFrames: 30 }),
  runDropoutCase("8. Prolonged tracking loss (frames 15..45 -> expires to rest)", { side: "Left", dropFrames: Array.from({ length: 30 }, (_, k) => 15 + k), totalFrames: 45 }),
  runDropoutCase("9. Deliberate curl + 1-frame dropout", { side: "Left", dropFrames: [15], indexCurlRad: 1.25 }),
];
for (const c of cases) console.log(JSON.stringify(c));
