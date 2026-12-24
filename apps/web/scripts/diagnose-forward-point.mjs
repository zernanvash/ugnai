/**
 * Stage-by-stage diagnostic for forward reach, palm tilt vs depth, elbow occlusion,
 * and raw vs filtered vs rendered index finger angles (logs 22 & 23).
 *
 * Loads UGNAI-Habi.glb directly in Node using Three.js math to measure exact rendered
 * bone angles (elbow flexion, arm extension %, index MCP/PIP/DIP bend) without a browser.
 */

import fs from "node:fs";
import * as THREE from "three";
import { normalizeClip, LiveNormalizer } from "../lib/motion/normalize.ts";
import { OneEuroMotionFilter } from "../lib/motion/oneEuro.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

// Build minimal Three.js bone hierarchy directly from UGNAI-Habi.glb JSON chunk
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

function angleDeg(v1, v2) {
  const a = v1.clone().normalize();
  const b = v2.clone().normalize();
  return Number(((Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) * 180) / Math.PI).toFixed(1));
}

function measureIndexAnglesFromPts(pts) {
  const v = (i) => new THREE.Vector3(pts[i][0], pts[i][2], -pts[i][1]);
  const palm = v(5).sub(v(0));
  const seg1 = v(6).sub(v(5));
  const seg2 = v(7).sub(v(6));
  const seg3 = v(8).sub(v(7));
  return {
    mcp: angleDeg(palm, seg1),
    pip: angleDeg(seg1, seg2),
    dip: angleDeg(seg2, seg3),
  };
}

function measureRenderedRig(root, side = "Left") {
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
  const i1 = pos("HandIndex1");
  const i2 = pos("HandIndex2");
  const i3 = pos("HandIndex3");
  const i4 = pos("HandIndex4");

  const upperV = el.clone().sub(sh);
  const foreV = wr.clone().sub(el);
  const armLen = upperV.length() + foreV.length();
  const reachDist = wr.distanceTo(sh);
  const elbowFlexDeg = angleDeg(upperV, foreV);

  const palmV = i1.clone().sub(wr);
  const s1 = i2.clone().sub(i1);
  const s2 = i3.clone().sub(i2);
  const s3 = i4.clone().sub(i3);
  return {
    wristZ_m: Number(wr.z.toFixed(3)),
    elbowY_m: Number(el.y.toFixed(3)),
    extensionPct: Number(((reachDist / armLen) * 100).toFixed(1)),
    elbowFlexDeg,
    indexAngles: {
      mcp: angleDeg(palmV, s1),
      pip: angleDeg(s1, s2),
      dip: angleDeg(s2, s3),
    },
  };
}

// Construct a physically consistent 3D hand in camera space (meters), then project to 1280x720 image + worldLandmarks
function synthHandScenario({
  wristCamM = [0.22, -0.05, 0.72], // x right, y down, z away from camera (meters); shoulders at z=0.90m
  shoulderZ_m = 0.90,
  pitchRad = 0, // 0 = upright palm, +PI/2 = fingers pointing straight at camera (-z)
  yawRad = 0,   // 0 = palm facing camera, +PI/2 = edge-on
  indexCurlRad = 0, // 0 = straight pointing, 1.3 = intentionally curled
  elbowVis = 0.9,
  elbowOccludedJump = false,
}) {
  const f = 1.15; // focal length in image-width units (~55 deg horiz FOV)
  const aspect = 720 / 1280;
  const proj = ([x, y, z]) => [0.5 + (f * x) / z, 0.5 + (f * y) / (z * aspect), z - shoulderZ_m];

  // Build local hand in meters (wrist at 0, +Y up -> -y in camera, +X right, -Z toward camera)
  const rot = new THREE.Euler(pitchRad, yawRad, 0, "YXZ");
  const q = new THREE.Quaternion().setFromEuler(rot);
  const localPts = Array.from({ length: 21 }, () => new THREE.Vector3());
  localPts[0].set(0, 0, 0);
  // Palm MCPs (meters)
  localPts[1].set(-0.030, -0.025, 0.005);
  localPts[2].set(-0.045, -0.050, 0.005);
  localPts[3].set(-0.052, -0.072, 0.005);
  localPts[4].set(-0.055, -0.090, 0.005);
  localPts[5].set(-0.032, -0.082, 0);
  localPts[9].set(0.0, -0.088, 0);
  localPts[13].set(0.026, -0.084, 0);
  localPts[17].set(0.045, -0.074, 0);

  // Index finger with controllable curl (pitching forward into palm along -z in local space)
  const addFinger = (mcpIdx, lens, curl) => {
    let cur = localPts[mcpIdx].clone();
    let ang = 0;
    for (let j = 0; j < 3; j++) {
      ang += j === 0 ? curl * 0.45 : curl * 0.65;
      // Local rest points up (-y); curling bends toward camera (-z)
      const dir = new THREE.Vector3(0, -Math.cos(ang), -Math.sin(ang));
      cur = cur.clone().addScaledVector(dir, lens[j]);
      localPts[mcpIdx + j + 1].copy(cur);
    }
  };
  addFinger(5, [0.036, 0.024, 0.018], indexCurlRad);
  addFinger(9, [0.040, 0.027, 0.019], 1.25); // curled middle
  addFinger(13, [0.037, 0.025, 0.018], 1.30); // curled ring
  addFinger(17, [0.030, 0.020, 0.016], 1.30); // curled pinky

  const worldPts = localPts.map((p) => {
    const r = p.clone().applyQuaternion(q);
    return [r.x, r.y, r.z];
  });
  const imgPts = worldPts.map(([dx, dy, dz]) =>
    proj([wristCamM[0] + dx, wristCamM[1] + dy, wristCamM[2] + dz]),
  );

  // Pose landmarks (shoulders at ±0.18m, z=shoulderZ_m)
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[0] = proj([0, -0.22, shoulderZ_m - 0.04]);
  pose[7] = proj([0.08, -0.22, shoulderZ_m]);
  pose[8] = proj([-0.08, -0.22, shoulderZ_m]);
  pose[11] = proj([0.18, 0.0, shoulderZ_m]);
  pose[12] = proj([-0.18, 0.0, shoulderZ_m]);
  const elPos = elbowOccludedJump
    ? [wristCamM[0] + 0.03, wristCamM[1] - 0.06, wristCamM[2] + 0.08] // Pose hallucinates elbow UP behind hand!
    : [0.22, 0.16, (shoulderZ_m + wristCamM[2]) * 0.5];
  pose[13] = proj(elPos);
  pose[14] = proj([-0.22, 0.22, shoulderZ_m]);
  pose[15] = proj(wristCamM);
  pose[16] = proj([-0.22, 0.35, shoulderZ_m]);

  const poseVisibility = Array.from({ length: 17 }, () => 0.92);
  poseVisibility[13] = elbowVis;

  return {
    t: 0,
    videoWidth: 1280,
    videoHeight: 720,
    pose,
    poseVisibility,
    leftHand: imgPts,
    rightHand: null,
    leftHandWorld: worldPts,
    rightHandWorld: null,
    face: null,
    confidence: { pose: 0.9, left: 0.92, right: 0, face: 0 },
  };
}

function runScenario(label, cfg) {
  const root = loadHabiSkeleton();
  const retargeter = new SchoolboyRetargeter(root);
  const norm = new LiveNormalizer();
  const oneEuro = new OneEuroMotionFilter();

  let rawFrame, normFrame, filtFrame;
  // Run 15 frames so One Euro & retargeter settle cleanly
  for (let i = 0; i < 15; i++) {
    rawFrame = synthHandScenario(cfg);
    rawFrame.t = i / 30;
    normFrame = norm.normalize(rawFrame, false);
    filtFrame = oneEuro.filter(normFrame);
    retargeter.applyFrame(filtFrame, false);
  }
  const rawWorldCanon = rawFrame.leftHandWorld.map(([x, y, z]) => [x * 1000, z * 1000, -y * 1000]);
  return {
    label,
    normWristY: Number(normFrame.leftHand[0][1].toFixed(1)),
    rawWorldIdxDeg: measureIndexAnglesFromPts(rawWorldCanon),
    filtIdxDeg: measureIndexAnglesFromPts(filtFrame.leftHand),
    rendered: measureRenderedRig(root, "Left"),
  };
}

console.log("=== STAGE-BY-STAGE FORWARD REACH & POINTING DIAGNOSTIC ===");
const scenarios = [
  ["1. Stationary Tilt 0deg (control, z=0.75m)", { wristCamM: [0.22, -0.05, 0.75], pitchRad: 0, yawRad: 0, indexCurlRad: 0 }],
  ["2. Stationary Pitch 60deg (same z=0.75m!)", { wristCamM: [0.22, -0.05, 0.75], pitchRad: Math.PI / 3, yawRad: 0, indexCurlRad: 0 }],
  ["3. Stationary Yaw 75deg (same z=0.75m!)", { wristCamM: [0.22, -0.05, 0.75], pitchRad: 0, yawRad: (75 * Math.PI) / 180, indexCurlRad: 0 }],
  ["4. Forward Point Full Reach (z=0.38m, pitch 70deg, elbow occluded)", { wristCamM: [0.18, -0.06, 0.38], pitchRad: (70 * Math.PI) / 180, yawRad: 0, indexCurlRad: 0, elbowVis: 0.18, elbowOccludedJump: true }],
  ["5. Deliberate Index Curl (control, z=0.70m, curl=75deg)", { wristCamM: [0.22, -0.05, 0.70], pitchRad: 0.2, yawRad: 0, indexCurlRad: 1.25 }],
  ["6. Retracted Chest Sign (z=0.84m)", { wristCamM: [0.14, 0.02, 0.84], pitchRad: 0, yawRad: 0, indexCurlRad: 0 }],
];
for (const [label, cfg] of scenarios) {
  console.log(JSON.stringify(runScenario(label, cfg)));
}
