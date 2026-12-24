import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { evaluateClipAgainstHabi } from "../lib/motion/qaBenchmark.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));

function qAngleDeg(a, b) {
  const dot = Math.min(1, Math.max(0, Math.abs(a.dot(b))));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

function makePoseWithLeftWrist(wx, wy, wz) {
  const pose = Array.from({ length: 17 }, () => [0, -100, -100]);
  pose[0] = [0, -120, 220];
  pose[11] = [190, -40, 60];
  pose[12] = [-190, -40, 60];
  pose[13] = [260, -160, -40];
  pose[14] = [-260, -160, -240];
  pose[15] = [wx, wy, wz];
  pose[16] = [-210, -140, -600];
  return pose;
}

function makeOpenHandAt(wx, wy, wz, tiltX = 0, roll = 0) {
  // Synthetic rigid 21-landmark hand rotated slightly in pitch/roll
  const pts = [];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, roll, 0, "XYZ"));
  for (let i = 0; i < 21; i++) {
    let lx = 0;
    let ly = 0;
    let lz = 0;
    if (i > 0) {
      const d = Math.floor((i - 1) / 4);
      const j = ((i - 1) % 4) + 1;
      lx = (d - 2) * 16;
      ly = 0;
      lz = 50 + j * 22;
    }
    const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
    pts.push([wx + v.x, wy + v.y, wz + v.z]);
  }
  return pts;
}

test("SchoolboyRetargeter avoids overhead forearm antipodal twist spikes (COIN pattern)", () => {
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const retargeter = new SchoolboyRetargeter(root);
  const lArm = root.getObjectByName("mixamorig:LeftArm");
  const lFore = root.getObjectByName("mixamorig:LeftForeArm");
  const lRoll = root.getObjectByName("mixamorig:LeftForeArmRoll");
  const lHand = root.getObjectByName("mixamorig:LeftHand");

  // Sweep raised Left wrist smoothly overhead through [-fore.restWorldAxis] region
  let prevArm = null;
  let prevFore = null;
  let maxArmJump = 0;
  let maxForeJump = 0;
  let prevE = null;
  let prevW = null;

  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const wx = -50 - u * 120;
    const wy = -205 - u * 260;
    const wz = 584 - Math.pow(u - 0.35, 2) * 20;
    const pose = makePoseWithLeftWrist(wx, wy, wz);
    pose[13] = [190 - u * 120, -140 - u * 80, 260];
    const vis = Array.from({ length: 17 }, () => 0.9);
    const hand = makeOpenHandAt(wx, wy, wz, 0.25, 0.2);

    retargeter.applyFrame(
      {
        t: i / 24,
        pose,
        poseVisibility: vis,
        leftHand: hand,
        rightHand: null,
        face: null,
        confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
      },
      false,
    );
    root.updateMatrixWorld(true);
    const ePos = new THREE.Vector3();
    const wPos = new THREE.Vector3();
    lFore.getWorldPosition(ePos);
    lHand.getWorldPosition(wPos);
    assert.ok(Number.isFinite(ePos.x) && Number.isFinite(wPos.y) && lRoll);

    if (prevArm && prevFore) {
      maxArmJump = Math.max(maxArmJump, qAngleDeg(lArm.quaternion, prevArm));
      maxForeJump = Math.max(maxForeJump, qAngleDeg(lFore.quaternion, prevFore));
    }
    prevArm = lArm.quaternion.clone();
    prevFore = lFore.quaternion.clone();
    prevE = ePos;
    prevW = wPos;
    assert.ok(prevE && prevW);
  }

  assert.ok(maxArmJump < 25, `Smooth overhead sweep produced LeftArm jump ${maxArmJump.toFixed(1)} deg`);
  assert.ok(maxForeJump < 25, `Smooth overhead sweep produced LeftForeArm jump ${maxForeJump.toFixed(1)} deg`);
});

test("SchoolboyRetargeter avoids forearm twist wraparound snap on pronated raised hand (JULY pattern)", () => {
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const retargeter = new SchoolboyRetargeter(root);
  const rRoll = root.getObjectByName("mixamorig:RightForeArmRoll");
  const rHand = root.getObjectByName("mixamorig:RightHand");

  const clipPath = path.resolve("../../research/experiments/habi-library/fsl-105/36__12.json");
  if (!fs.existsSync(clipPath)) {
    return;
  }
  const clip = JSON.parse(fs.readFileSync(clipPath, "utf8"));

  let prevRoll = null;
  let prevHand = null;
  let maxRollWindow = 0;
  let maxHandWindow = 0;

  for (let i = 0; i < clip.frames.length; i++) {
    retargeter.applyFrame(clip.frames[i], Boolean(clip.mirrored));
    if (i + 1 >= 45 && i + 1 <= 53 && prevRoll && prevHand) {
      maxRollWindow = Math.max(maxRollWindow, qAngleDeg(rRoll.quaternion, prevRoll));
      maxHandWindow = Math.max(maxHandWindow, qAngleDeg(rHand.quaternion, prevHand));
    }
    prevRoll = rRoll.quaternion.clone();
    prevHand = rHand.quaternion.clone();
  }

  assert.ok(maxRollWindow < 30, `JULY f46-52 RightForeArmRoll snapped ${maxRollWindow.toFixed(1)} deg`);
  assert.ok(maxHandWindow < 35, `JULY f46-52 RightHand snapped ${maxHandWindow.toFixed(1)} deg`);
});

test("evaluateClipAgainstHabi reports core6/aux/finger discontinuities and deterministic seek consistency", () => {
  const frames = [];
  for (let i = 0; i < 24; i++) {
    const pose = makePoseWithLeftWrist(220, -320, -20 + i * 6);
    const hand = makeOpenHandAt(220, -320, -20 + i * 6, 0.1 * Math.sin(i * 0.2), 0.15 * Math.cos(i * 0.2));
    frames.push({
      t: i / 24,
      pose,
      poseVisibility: Array.from({ length: 17 }, () => 0.9),
      leftHand: i === 12 ? null : hand,
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: i === 12 ? 0 : 0.95, right: 0, face: 0 },
    });
  }
  const rep = evaluateClipAgainstHabi(
    {
      version: "ugnai-motion-v1",
      fps: 24,
      mirrored: false,
      source: "upload",
      frames,
      summary: { frameCount: 24, leftTrackedFrames: 23, rightTrackedFrames: 0, poseTrackedFrames: 24, faceTrackedFrames: 0 },
    },
    () => buildHabiSkeletonFromGlb(glbBytes),
    (r) => new SchoolboyRetargeter(r),
  );
  assert.equal(rep.nonFiniteMatrixCount, 0);
  assert.ok(typeof rep.core6PeakDeg === "number" && rep.core6PeakDeg < 45);
  assert.ok(typeof rep.auxPeakDeg === "number");
  assert.ok(typeof rep.fingerPeakDeg === "number");
  assert.ok(rep.seekConsistencyMaxDeg < 0.1, `Expected seek consistency < 0.1 deg, got ${rep.seekConsistencyMaxDeg}`);
});

test("a late first finger detection blends from rest without softening an initially visible hand", () => {
  for (const side of ["Left", "Right"]) {
    const root = buildHabiSkeletonFromGlb(glbBytes);
    const solver = new SchoolboyRetargeter(root);
    const finger = root.getObjectByName("mixamorig:" + side + "HandIndex2");
    const rest = finger.quaternion.clone();
    const hand = makeOpenHandAt(210, -190, 60);
    hand[7] = [194, -214, 94];
    if (side === "Right") for (const point of hand) point[0] *= -1;
    const frame = { t: 0, pose: makePoseWithLeftWrist(210, -190, 60), leftHand: null,
      rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 1, face: 0 } };
    const visible = { ...frame, [side.toLowerCase() + "Hand"]: hand };
    solver.applyFrame(visible);
    const target = finger.quaternion.clone();
    const full = qAngleDeg(rest, target);
    assert.ok(full > 70, String(full));
    solver.reset();
    solver.applyFrame(frame);
    solver.applyFrame(visible);
    const step = qAngleDeg(rest, finger.quaternion);
    assert.ok(step > 0 && step < full / 2, String(step));
    for (let i = 0; i < 8; i++) solver.applyFrame(visible);
    assert.ok(qAngleDeg(target, finger.quaternion) < 0.1);
  }
});

test("Habi v2 shares elbow and twist rotation without shifting hand targets", () => {
  const rigs = [glbBytes, fs.readFileSync("public/lab/UGNAI-Habi-v2.glb")].map(bytes => {
    const root = buildHabiSkeletonFromGlb(bytes);
    const solver = new SchoolboyRetargeter(root);
    const bone = name => root.getObjectByName("mixamorig:" + name);
    return {root, solver, bone};
  });
  const v2 = rigs[1];
  const pairs = ["Left", "Right"].flatMap(side =>
    [["ForeArm", "ElbowVolume"], ["ForeArmRoll", "TwistMid"]].map(([src, dst]) => {
      const a = v2.bone(side + src), b = v2.bone(side + dst);
      assert.equal(a.parent, b.parent);
      return { a, b, rest: a.quaternion.clone() };
    }));
  for (const roll of [0, 0.4, 1]) {
    const leftHand = makeOpenHandAt(160, -300, 90, .25, roll);
    const rightHand = leftHand.map(([x,y,z]) => [-x,y,z]);
    for (const {root, solver} of rigs) {
      solver.applyFrame({ t: roll, leftHand, rightHand, pose: makePoseWithLeftWrist(160,-300,90),
        face:null, confidence:{left:1,right:1,pose:1,face:0} });
      root.updateMatrixWorld(true);
    }
    for (const {a,b,rest} of pairs)
      assert.ok(qAngleDeg(rest.clone().slerp(a.quaternion, .5).normalize(), b.quaternion.clone().normalize()) < .01);
    for (const name of ["LeftHand", "RightHand", "LeftHandIndex3", "RightHandIndex3"]) {
      const [a,b] = rigs.map(r => r.bone(name).getWorldPosition(new THREE.Vector3()));
      assert.ok(a.distanceTo(b) < .0001);
    }
  }
});
