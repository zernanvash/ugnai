import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";
import { repairMotionClip } from "../lib/motion/repairMotionClip.ts";

const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));

function qAngleDeg(a, b) {
  const dot = Math.min(1, Math.max(0, Math.abs(a.dot(b))));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

function makePose(p15, p16) {
  const pose = Array.from({ length: 17 }, () => [0, -100, -100]);
  pose[0] = [0, -120, 220];
  pose[11] = [190, -40, 60];
  pose[12] = [-190, -40, 60];
  pose[13] = [260, -180, -100];
  pose[14] = [-260, -180, -100];
  pose[15] = [...p15];
  pose[16] = [...p16];
  return pose;
}

function makeHandAt(wx, wy, wz, roll = 0, curl = 0) {
  const pts = [];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, roll, 0, "XYZ"));
  for (let i = 0; i < 21; i++) {
    let lx = 0;
    let ly = 0;
    let lz = 0;
    if (i > 0) {
      const d = Math.floor((i - 1) / 4);
      const j = ((i - 1) % 4) + 1;
      lx = (d - 2) * 15;
      ly = -j * curl * 14;
      lz = 38 + j * (20 - curl * 8);
    }
    const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
    pts.push([wx + v.x, wy + v.y, wz + v.z]);
  }
  return pts;
}

function measureCore6Peak(clip) {
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const retargeter = new SchoolboyRetargeter(root);
  const bones = ["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"].map((n) =>
    root.getObjectByName(`mixamorig:${n}`),
  );
  let prev = null;
  let peak = 0;
  for (const frame of clip.frames) {
    retargeter.applyFrame(frame, Boolean(clip.mirrored));
    const cur = bones.map((b) => b.quaternion.clone());
    if (prev) {
      for (let i = 0; i < cur.length; i++) {
        peak = Math.max(peak, qAngleDeg(cur[i], prev[i]));
      }
    }
    prev = cur;
  }
  return peak;
}

test("repairMotionClip strips isolated opposite-side phantom hand without harming genuine two-hand contact", () => {
  // 1. Opposite-side phantom on frame 4 (like WHITE / KNOW / TWO)
  const frames = [];
  for (let i = 0; i < 8; i++) {
    const p15 = [290, -160, -410];
    const p16 = [-200, -520, -20 + i * 10];
    const rHand = makeHandAt(-195, -510, -20 + i * 10);
    const lHand = i === 4 ? makeHandAt(-203, -470, -27) : null;
    frames.push({
      t: i / 24,
      pose: makePose(p15, p16),
      poseVisibility: Array.from({ length: 17 }, () => 0.9),
      leftHand: lHand,
      rightHand: rHand,
      face: null,
      confidence: { pose: 0.9, left: lHand ? 0.8 : 0, right: 0.95, face: 0 },
    });
  }
  const input = { version: "ugnai-motion-v1", fps: 24, mirrored: false, source: "upload", frames };
  const snapshotBefore = JSON.stringify(input);
  const { clip, report } = repairMotionClip(input);

  assert.equal(JSON.stringify(input), snapshotBefore, "Input clip must remain immutable");
  assert.equal(clip.frames[4].leftHand, null);
  assert.ok(report.events.some((e) => e.kind === "strip_phantom" && e.side === "Left"));

  // 2. Genuine two-hand sign near chest center must NEVER be stripped
  const genuineFrames = [];
  for (let i = 0; i < 8; i++) {
    const p15 = [95, -550, -90];
    const p16 = [-95, -550, -90];
    genuineFrames.push({
      t: i / 24,
      pose: makePose(p15, p16),
      poseVisibility: Array.from({ length: 17 }, () => 0.95),
      leftHand: i === 4 ? makeHandAt(95, -550, -90) : makeHandAt(98, -550, -90),
      rightHand: makeHandAt(-95, -550, -90),
      face: null,
      confidence: { pose: 0.95, left: 0.9, right: 0.9, face: 0 },
    });
  }
  const genuineOut = repairMotionClip({
    version: "ugnai-motion-v1",
    fps: 24,
    mirrored: false,
    source: "upload",
    frames: genuineFrames,
  });
  assert.ok(genuineOut.clip.frames[4].leftHand !== null, "Genuine two-hand chest pose was wrongly stripped");
});

test("repairMotionClip bridges short bracketed dropout (HOW_MANY pattern) and leaves >10f rest gaps unbridged", () => {
  const frames = [];
  for (let i = 0; i < 30; i++) {
    const p15 = [220 + i * 8, -320, -450 + i * 18];
    const p16 = [-220, -140, -600];
    const isShortGap = i >= 8 && i <= 11; // 4-frame bracketed dropout while poseWrist.z is still < -220!
    const isLongRest = i >= 22; // 8 frames at end / rest
    const lHand = !isShortGap && !isLongRest ? makeHandAt(p15[0], p15[1], p15[2], 0, 0.35) : null;
    frames.push({
      t: i / 24,
      pose: makePose(p15, p16),
      poseVisibility: Array.from({ length: 17 }, () => 0.85),
      leftHand: lHand,
      rightHand: null,
      face: null,
      confidence: { pose: 0.9, left: lHand ? 0.9 : 0, right: 0, face: 0 },
    });
  }
  const input = { version: "ugnai-motion-v1", fps: 24, mirrored: false, source: "upload", frames };
  const rawPeak = measureCore6Peak(input);
  const { clip, report } = repairMotionClip(input);
  const fixedPeak = measureCore6Peak(clip);

  assert.ok(rawPeak > 45, `Synthetic HOW_MANY dropout should trigger raw peak > 45, got ${rawPeak.toFixed(1)}`);
  assert.ok(report.events.some((e) => e.kind === "bridge_gap" && e.side === "Left" && e.startFrame1 === 9 && e.endFrame1 === 12));
  assert.ok(clip.frames[9].leftHand !== null);
  assert.equal(clip.frames[29].leftHand, null, "Trailing >6f rest gap end must remain null");
  assert.ok(fixedPeak < 30 && fixedPeak < rawPeak, `Expected repaired peak < 30 and < raw (${rawPeak.toFixed(1)}), got ${fixedPeak.toFixed(1)}`);
});

test("repairMotionClip smooths raised pre-entry jump (UNCLE pattern) and 1-frame palm roll flip (MEAT pattern)", () => {
  const frames = [];
  for (let i = 0; i < 20; i++) {
    const p15 = [240, -200, -450];
    const p16 = i < 8 ? [-240, -260, -430] : [-220, -400, -430 + (i - 7) * 85];
    let rHand = null;
    if (i >= 11) {
      // At frame 14, inject a 1-frame 110-deg palm roll flip
      const roll = i === 14 ? 1.9 : 0.15;
      rHand = makeHandAt(p16[0], p16[1], p16[2], roll, 0.25);
    }
    frames.push({
      t: i / 24,
      pose: makePose(p15, p16),
      poseVisibility: Array.from({ length: 17 }, () => 0.8),
      leftHand: null,
      rightHand: rHand,
      face: null,
      confidence: { pose: 0.9, left: 0, right: rHand ? 0.9 : 0, face: 0 },
    });
  }
  const input = { version: "ugnai-motion-v1", fps: 24, mirrored: false, source: "upload", frames };
  const rawPeak = measureCore6Peak(input);
  const { clip, report } = repairMotionClip(input);
  const fixedPeak = measureCore6Peak(clip);

  assert.ok(rawPeak > 45, `Synthetic test should reproduce >45deg peak, got ${rawPeak.toFixed(1)}`);
  assert.ok(report.events.some((e) => e.kind === "guide_entry" && e.side === "Right"));
  assert.ok(report.events.some((e) => e.kind === "stabilize_palm" && e.side === "Right" && e.startFrame1 === 15));
  assert.ok(
    fixedPeak < 35 && fixedPeak < rawPeak * 0.75,
    `Expected repaired peak < 35 deg and < 75% of raw (${rawPeak.toFixed(1)}), got ${fixedPeak.toFixed(1)} deg`,
  );
});
