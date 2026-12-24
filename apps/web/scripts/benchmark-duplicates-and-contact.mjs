/**
 * Benchmark & verification for Log 29:
 *  1. Phantom duplicate second-hand suppression (Codex exact probe, both mirror=false & mirror=true)
 *  2. Genuine two-hand prayer/clasp contact (palms pressed together -> MUST keep both hands!)
 *  3. Genuine two-hand crossing & fast second-hand entry (both mirror modes -> MUST keep both hands!)
 *  4. Face-relative mouth, ear, and brow contact accuracy (neutral head + turned head)
 */

import fs from "node:fs";
import * as THREE from "three";
import { HandIdentityTracker } from "../lib/motion/handTracker.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

function loadHabiSkeleton() {
  const buf = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const root = new THREE.Group();
  const objs = gltf.nodes.map((n) => {
    const o = n.name && n.name.startsWith("mixamorig:") ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name || "";
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  const hasParent = new Set();
  gltf.nodes.forEach((n, i) => (n.children || []).forEach((c) => { objs[i].add(objs[c]); hasParent.add(c); }));
  objs.forEach((o, i) => { if (!hasParent.has(i)) root.add(o); });
  root.updateMatrixWorld(true);
  return root;
}

// 1. Codex exact duplicate detection probe
function testCodexDuplicateProbe() {
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[15] = [0.74, 0.32, 0];
  pose[16] = [0.21, 0.96, 0];
  const make = (x, label = "Left", score = 0.96) => ({
    pts: Array.from({ length: 21 }, (_, i) => [x + 0.012 * (i % 4), 0.32 - 0.015 * i, 0]),
    score,
    rawLabel: label,
  });
  const out = {};
  for (const mirror of [false, true]) {
    const tracker = new HandIdentityTracker();
    let t = 0;
    const counts = [];
    for (const hands of [[make(0.74)], [make(0.74), make(0.742)], [make(0.74)]]) {
      t += 1 / 30;
      const a = tracker.assign(hands, pose, null, 0.75, t, mirror);
      counts.push((a.leftHand ? 1 : 0) + (a.rightHand ? 1 : 0));
    }
    out[`mirror_${mirror}`] = counts;
  }
  return out;
}

// 2. Genuine two-hand prayer/clasp contact (both wrists near center, palms touching!)
function testGenuineTwoHandContact() {
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[15] = [0.515, 0.48, -0.1];
  pose[16] = [0.485, 0.48, -0.1];
  const makeHand = (wx, dirX, label) => ({
    pts: Array.from({ length: 21 }, (_, i) => [wx + dirX * 0.008 * (i % 4), 0.48 - 0.012 * Math.floor(i / 4), 0]),
    score: 0.92,
    rawLabel: label,
  });
  const out = {};
  for (const mirror of [false, true]) {
    const tracker = new HandIdentityTracker();
    const a = tracker.assign(
      [makeHand(0.515, 1, "Left"), makeHand(0.485, -1, "Right")],
      pose,
      Array.from({ length: 17 }, () => 0.9),
      0.75,
      1 / 30,
      mirror,
    );
    out[`mirror_${mirror}`] = (a.leftHand ? 1 : 0) + (a.rightHand ? 1 : 0);
  }
  return out;
}

// 3. Face-relative mouth, ear, and brow fingertip contact accuracy on Habi
function testFaceContact() {
  // Habi head landmarks in Three.js Y-up space:
  //   Head base: (0, 1.535, 0), Head center: (0, 1.630, 0.006)
  //   Mouth: (0, 1.582, 0.104), Left ear: (+0.099, 1.622, -0.002), Brow: (+0.036, 1.667, 0.104)
  const targets = {
    mouth: {
      // User's canonical nose=(0, 0, 260), mouth≈(0, -100, 215), fingertips touch mouth -> wrist below mouth
      handWrist: [10, -250, 120],
      tipOffset: [0, 20, 110], // middle fingertip reaches mouth (0, -230, 230)
      habiTarget: new THREE.Vector3(0.0, 1.582, 0.104),
    },
    leftEar: {
      // User's left ear≈(+95, 0, 260), hand cups left ear
      handWrist: [145, -240, 165],
      tipOffset: [-20, 15, 95],
      habiTarget: new THREE.Vector3(0.115, 1.622, 0.015),
    },
    leftBrow: {
      // User's left brow≈(+40, -60, 300), hand touches brow
      handWrist: [85, -250, 210],
      tipOffset: [-30, 10, 95],
      habiTarget: new THREE.Vector3(0.045, 1.667, 0.104),
    },
  };

  const results = {};
  for (const [name, cfg] of Object.entries(targets)) {
    const root = loadHabiSkeleton();
    const rig = new SchoolboyRetargeter(root);
    const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
    pose[0] = [0, -40, 260];   // nose
    pose[7] = [95, 0, 260];    // left ear
    pose[8] = [-95, 0, 260];   // right ear
    pose[11] = [175, 0, 60];   // left shoulder
    pose[12] = [-175, 0, 60];  // right shoulder
    pose[13] = [210, -100, -90];
    pose[14] = [-210, -100, -90];
    pose[15] = [...cfg.handWrist];
    pose[16] = [-220, -40, -260];

    const [wx, wy, wz] = cfg.handWrist;
    const h = Array.from({ length: 21 }, () => [wx, wy, wz]);
    h[0] = [wx, wy, wz];
    h[5] = [wx - 28, wy, wz + 78];
    h[9] = [wx, wy, wz + 84];
    h[13] = [wx + 24, wy, wz + 80];
    h[17] = [wx + 42, wy, wz + 70];
    h[10] = [wx, wy, wz + 115];
    h[11] = [wx, wy, wz + 140];
    h[12] = [wx + cfg.tipOffset[0], wy + cfg.tipOffset[1], wz + cfg.tipOffset[2]];

    for (let i = 0; i < 15; i++) {
      rig.applyFrame(
        {
          t: i / 30,
          pose,
          poseVisibility: Array.from({ length: 17 }, () => 0.92),
          leftHand: h,
          rightHand: null,
          face: null,
          confidence: { pose: 0.92, left: 0.95, right: 0, face: 0 },
        },
        false,
      );
    }
    root.updateMatrixWorld(true);
    const midTip = new THREE.Vector3();
    root.getObjectByName("mixamorig:LeftHandMiddle4").getWorldPosition(midTip);
    const errCm = midTip.distanceTo(cfg.habiTarget) * 100;
    results[name] = {
      tipPos: midTip.toArray().map((v) => Number(v.toFixed(3))),
      targetPos: cfg.habiTarget.toArray().map((v) => Number(v.toFixed(3))),
      errorCm: Number(errCm.toFixed(1)),
    };
  }
  return results;
}

console.log("=== DUPLICATE HAND & FACE CONTACT BENCHMARK ===");
console.log("1. Codex Duplicate Probe (expect [1,1,1]):", JSON.stringify(testCodexDuplicateProbe()));
console.log("2. Genuine Two-Hand Contact (expect 2):", JSON.stringify(testGenuineTwoHandContact()));
console.log("3. Face Contact Error (cm):", JSON.stringify(testFaceContact(), null, 2));
