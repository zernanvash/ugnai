import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const glbBytes = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));

function quatAngleDeg(a, b) {
  const dot = Math.min(1, Math.max(0, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

test("reproduces KNOW frame-50 direct seek mismatch vs sequential solve", () => {
  const clipPath = new URL("../../../research/experiments/habi-library/fsl-105/12__0.json", import.meta.url);
  if (!fs.existsSync(clipPath)) {
    return;
  }
  const clip = JSON.parse(fs.readFileSync(clipPath, "utf8"));
  const seqRoot = buildHabiSkeletonFromGlb(glbBytes);
  const seqRet = new SchoolboyRetargeter(seqRoot);
  seqRet.reset();
  for (let i = 0; i < 50; i++) {
    seqRet.applyFrame(clip.frames[i], Boolean(clip.mirrored));
  }
  const seqLeftHand = seqRoot.getObjectByName("mixamorig:LeftHand").quaternion.clone();

  const seekRoot = buildHabiSkeletonFromGlb(glbBytes);
  const seekRet = new SchoolboyRetargeter(seekRoot);
  seekRet.reset();
  seekRet.applyFrame(clip.frames[49], Boolean(clip.mirrored));
  const seekLeftHand = seekRoot.getObjectByName("mixamorig:LeftHand").quaternion.clone();

  const diffDeg = quatAngleDeg(seqLeftHand, seekLeftHand);
  assert.ok(diffDeg > 45, `Expected KNOW f50 direct seek divergence > 45 deg, got ${diffDeg.toFixed(2)}`);
});

test("deterministic pose sampler contract (will pass once deterministicPoseClip.ts is implemented)", async () => {
  const mod = await import("../lib/motion/deterministicPoseClip.ts");
  assert.equal(typeof mod.buildPrecomputedPoseClip, "function");
  assert.equal(typeof mod.sampleTimelineAt, "function");
  assert.equal(typeof mod.applyPrecomputedPoseAtTime, "function");

  const clipPath = new URL("../../../research/experiments/habi-library/fsl-105/12__0.json", import.meta.url);
  const clip = fs.existsSync(clipPath)
    ? JSON.parse(fs.readFileSync(clipPath, "utf8"))
    : {
        version: "ugnai-motion-v1",
        fps: 24,
        mirrored: false,
        source: "upload",
        frames: Array.from({ length: 75 }, (_, i) => ({
          t: Number((i / 24).toFixed(5)),
          pose: Array.from({ length: 17 }, () => [0, -100, 0]),
          leftHand: i >= 45 && i <= 50 ? null : Array.from({ length: 21 }, (_, k) => [180, -300, 80 + k * 4 + i]),
          rightHand: null,
          face: null,
          confidence: { pose: 0.95, left: i >= 45 && i <= 50 ? 0 : 0.95, right: 0, face: 0 },
        })),
      };

  const seqRoot = buildHabiSkeletonFromGlb(glbBytes);
  const seqRet = new SchoolboyRetargeter(seqRoot);
  const baked = mod.buildPrecomputedPoseClip(clip, buildHabiSkeletonFromGlb(glbBytes), {
    cacheKey: "test:know",
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });

  // Verify uniform 75-frame clip duration = N / fps (3.125s for 75 @ 24fps)
  if (clip.frames.length === 75) {
    assert.ok(Math.abs(baked.durationSec - 75 / 24) < 1e-6);
  }

  // Every exact frame sample must match sequential solve within < 0.1 deg (expected ~0.000 deg)
  const playbackRoot = buildHabiSkeletonFromGlb(glbBytes);
  seqRet.reset();
  for (let i = 0; i < clip.frames.length; i++) {
    seqRet.applyFrame(clip.frames[i], Boolean(clip.mirrored));
    const sampleTime = baked.frameStarts[i];
    const sampled = mod.applyPrecomputedPoseAtTime(baked, playbackRoot, sampleTime, { loop: false });
    assert.equal(sampled.frameIndex, i);
    for (const boneName of baked.boneNames) {
      const qSeq = seqRoot.getObjectByName(boneName).quaternion;
      const qOut = playbackRoot.getObjectByName(boneName).quaternion;
      const err = quatAngleDeg(qSeq, qOut);
      assert.ok(err < 0.1, `Frame ${i + 1} bone ${boneName} differed by ${err.toFixed(4)} deg`);
    }
  }

  // Last frame holds for its full interval before wrapping, and stays visible on non-loop completion
  const lastIdx = clip.frames.length - 1;
  const lastStart = baked.frameStarts[lastIdx];
  const justBeforeEnd = baked.durationSec - 1e-4;
  assert.equal(mod.sampleTimelineAt(baked, lastStart, false).frameIndex, lastIdx);
  assert.equal(mod.sampleTimelineAt(baked, justBeforeEnd, false).frameIndex, lastIdx);
  assert.equal(mod.sampleTimelineAt(baked, baked.durationSec + 0.5, false).frameIndex, lastIdx);
  assert.equal(mod.sampleTimelineAt(baked, baked.durationSec, true).frameIndex, 0);

  // Simulated 15/30/60 Hz render loops agree at source timestamps & remain finite throughout
  for (const renderHz of [15, 30, 60]) {
    const dt = 1 / renderHz;
    for (let t = 0; t <= baked.durationSec; t += dt) {
      const s = mod.applyPrecomputedPoseAtTime(baked, playbackRoot, t, { loop: true });
      assert.ok(s.frameIndex >= 0 && s.frameIndex < clip.frames.length);
      for (const boneName of baked.boneNames) {
        const q = playbackRoot.getObjectByName(boneName).quaternion;
        assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w));
      }
    }
  }

  // Single-frame clip and irregular timestamps
  const oneFrame = {
    version: "ugnai-motion-v1",
    fps: 24,
    mirrored: false,
    source: "upload",
    frames: [clip.frames[0]],
  };
  const bakedOne = mod.buildPrecomputedPoseClip(oneFrame, buildHabiSkeletonFromGlb(glbBytes), {
    cacheKey: "test:one",
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });
  assert.ok(Math.abs(bakedOne.durationSec - 1 / 24) < 1e-6);
  assert.equal(mod.sampleTimelineAt(bakedOne, 0.02, true).frameIndex, 0);

  const irregular = {
    version: "ugnai-motion-v1",
    fps: 24,
    mirrored: false,
    source: "upload",
    frames: [0, 0.04, 0.12, 0.25].map((t, idx) => ({ ...clip.frames[idx], t })),
  };
  const bakedIrr = mod.buildPrecomputedPoseClip(irregular, buildHabiSkeletonFromGlb(glbBytes), {
    cacheKey: "test:irr",
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });
  assert.equal(bakedIrr.isUniform, false);
  assert.ok(bakedIrr.durationSec > 0.25);
  assert.equal(mod.sampleTimelineAt(bakedIrr, 0.13, false).frameIndex, 2);
});

test("changing signs never inherits the displayed handshape or previous solve", async () => {
  const { createRestSkeletonFactory } = await import("../lib/motion/deterministicPoseClip.ts");
  for (const bytes of [glbBytes, fs.readFileSync("public/lab/UGNAI-Habi-v2.glb")]) {
    const model = buildHabiSkeletonFromGlb(bytes);
    const fresh = createRestSkeletonFactory(model);
    const finger = root => root.getObjectByName("mixamorig:LeftHandPinky2");
    const rest = finger(model).quaternion.clone();
    finger(model).rotateX(1.4);
    const first = fresh();
    assert.ok(finger(first).quaternion.equals(rest));
    finger(first).rotateZ(1);
    assert.ok(finger(fresh()).quaternion.equals(rest));
  }
});

test("rest transitions preserve signing frames and meet smoothly at a loop boundary", async () => {
  const mod = await import("../lib/motion/deterministicPoseClip.ts");
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const frames = [0, 1].map(i => ({
    t: i / 24, pose: null, leftHand: null, rightHand: null, face: null,
    derivedGuideWrist: { left: [190 + 80 * i, -300, 120] },
    confidence: { pose: 0, left: 0, right: 0, face: 0 },
  }));
  const clip = mod.buildPrecomputedPoseClip({ frames, fps: 24 }, mod.cloneSkeletonHierarchy(root),
    { cacheKey: "loop", createRetargeter: r => new SchoolboyRetargeter(r) });
  const arm = root.getObjectByName("mixamorig:LeftArm");
  const at = (t, loop = true) => {
    mod.applyPlaybackPose(clip, root, t, { loop });
    return arm.quaternion.clone().normalize();
  };
  const end = clip.playbackDurationSec;
  const rest = at(0);
  assert.ok(rest.angleTo(at(mod.REST_TRANSITION_SEC)) > .1);
  for (const time of [end - .001, end, end + .001])
    assert.ok(rest.angleTo(at(time)) < .001);
  assert.ok(rest.angleTo(at(end, false)) < .001);
  for (const t of clip.frameStarts) {
    mod.applyPrecomputedPoseAtTime(clip, root, t);
    const raw = arm.quaternion.clone().normalize();
    assert.ok(raw.angleTo(at(mod.REST_TRANSITION_SEC + t)) < .0001);
  }
});

test("relaxed rest fingers and deterministic rest-only blink preserve source frames and wrap identity", async () => {
  const mod = await import("../lib/motion/deterministicPoseClip.ts");
  const { buildHabiSkeletonFromGlb } = await import("../lib/motion/habiSkeleton.ts");
  const { SchoolboyRetargeter } = await import("../lib/motion/retargetThree.ts");
  const path = await import("node:path");
  const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const bindL = root.getObjectByName("mixamorig:LeftHandMiddle2").quaternion.clone();
  const bindR = root.getObjectByName("mixamorig:RightHandMiddle2").quaternion.clone();

  const frames = Array.from({ length: 12 }, (_, i) => ({
    t: Number((i / 24).toFixed(5)),
    pose: null,
    leftHand: null,
    rightHand: null,
    face: null,
    confidence: { pose: 0, left: 0, right: 0, face: 0 },
  }));
  const baked = mod.buildPrecomputedPoseClip(
    { version: "ugnai-motion-v1", fps: 24, mirrored: false, source: "upload", frames },
    mod.cloneSkeletonHierarchy(root),
    { cacheKey: "rest-idle-test", createRetargeter: (r) => new SchoolboyRetargeter(r) },
  );

  // At t=0 (rest), fingers have gentle relaxed curl (10..25 deg) rather than flat bind pose
  mod.applyPlaybackPose(baked, root, 0, { loop: true, idleBlink: true });
  const restL = root.getObjectByName("mixamorig:LeftHandMiddle2").quaternion.clone();
  const restR = root.getObjectByName("mixamorig:RightHandMiddle2").quaternion.clone();
  const curlLDeg = (restL.angleTo(bindL) * 180) / Math.PI;
  const curlRDeg = (restR.angleTo(bindR) * 180) / Math.PI;
  assert.ok(curlLDeg >= 12 && curlLDeg <= 25, `Expected gentle left rest finger curl, got ${curlLDeg.toFixed(1)} deg`);
  assert.ok(curlRDeg >= 12 && curlRDeg <= 25, `Expected gentle right rest finger curl, got ${curlRDeg.toFixed(1)} deg`);

  // Identical wrap poses at t=0 and t=playbackDurationSec
  mod.applyPlaybackPose(baked, root, baked.playbackDurationSec, { loop: false, idleBlink: true });
  const endL = root.getObjectByName("mixamorig:LeftHandMiddle2").quaternion.clone();
  assert.ok(restL.angleTo(endL) < 1e-5, "Wrap poses at t=0 and t=end must be identical");

  // Deterministic rest-only blink: 0 at wrap boundaries & during all source frames, > 0.35 during exit rest
  const end = baked.playbackDurationSec;
  assert.equal(mod.computeRestIdleBlink(0, end, 1), 0);
  assert.equal(mod.computeRestIdleBlink(end, end, 1), 0);
  assert.equal(mod.computeRestIdleBlink(mod.REST_TRANSITION_SEC + 0.1, end, 0), 0);
  const exitMid = end - mod.REST_TRANSITION_SEC + 0.23;
  assert.ok(mod.computeRestIdleBlink(exitMid, end, 0.85) > 0.35, "Expected subtle blink peak during exit rest");
});
