import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  auditCameraFraming,
  computeAutoFrontCamera,
  measureBakedClipFramingBounds,
} from "../lib/motion/cameraFraming.ts";
import {
  buildPrecomputedPoseClip,
  cloneSkeletonHierarchy,
} from "../lib/motion/deterministicPoseClip.ts";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

function makeWideSignClip() {
  const frames = [];
  for (let i = 0; i < 24; i++) {
    const u = i / 23;
    const waveX = 180 + Math.sin(u * Math.PI) * 320;
    const waveZ = -180 + Math.sin(u * Math.PI) * 520;
    const hand = Array.from({ length: 21 }, (_, j) => [
      waveX + (j % 5) * 14,
      120 + (j % 3) * 8,
      waveZ + Math.floor(j / 5) * 28,
    ]);
    const pose = Array.from({ length: 33 }, () => [0, 0, 0]);
    pose[11] = [175, 0, 0];
    pose[12] = [-175, 0, 0];
    pose[13] = [240, 40, -180];
    pose[14] = [-240, 40, -180];
    pose[15] = [waveX, 120, waveZ];
    pose[16] = [-210, 40, -340];
    frames.push({
      t: Number((i / 24).toFixed(5)),
      pose,
      leftHand: hand,
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
    });
  }
  return {
    version: "ugnai-motion-v1",
    fps: 24,
    mirrored: false,
    source: "upload",
    frames,
  };
}

test("auto front camera eliminates desktop and 320px cropping while keeping body legible", () => {
  const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const clip = makeWideSignClip();
  const baked = buildPrecomputedPoseClip(clip, cloneSkeletonHierarchy(root), {
    cacheKey: "framing-test",
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });
  const bounds = measureBakedClipFramingBounds(baked, cloneSkeletonHierarchy(root));
  const fixedFront = { pos: [0, 1.38, 2.15], target: [0, 1.32, 0] };

  // Confirm fixed front camera crops on narrow 320px phone stage (256x300)
  const fixedPhone = auditCameraFraming(bounds, fixedFront, 256, 300);
  assert.ok(fixedPhone.croppedFrames.length > 0, "Expected fixed camera to crop wide sign on 320px phone");

  // Auto front camera eliminates cropping on both desktop and 320px phone
  const autoDesktop = computeAutoFrontCamera(bounds, 780, 380);
  const autoPhone = computeAutoFrontCamera(bounds, 256, 300);

  const auditDesktop = auditCameraFraming(bounds, autoDesktop, 780, 380);
  const auditPhone = auditCameraFraming(bounds, autoPhone, 256, 300);

  assert.equal(auditDesktop.croppedFrames.length, 0, "Desktop auto-framing must have 0 cropped frames");
  assert.equal(auditPhone.croppedFrames.length, 0, "Phone 320px auto-framing must have 0 cropped frames");
  assert.ok(auditDesktop.bodyHeightFraction >= 0.35, `Desktop body height fraction too small: ${auditDesktop.bodyHeightFraction}`);
  assert.ok(auditPhone.bodyHeightFraction >= 0.3, `Phone body height fraction too small: ${auditPhone.bodyHeightFraction}`);
  assert.ok(autoPhone.distance > autoDesktop.distance, "Narrow phone viewport should pull back further than wide desktop");

  // Determinism: repeated calls return identical coordinates (no camera pumping)
  const autoPhone2 = computeAutoFrontCamera(bounds, 256, 300);
  assert.deepEqual(autoPhone, autoPhone2);
});
