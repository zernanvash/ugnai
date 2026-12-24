import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as THREE from "three";
import { auditClipContacts } from "../lib/motion/contactAudit.ts";
import {
  buildPrecomputedPoseClip,
  cloneSkeletonHierarchy,
} from "../lib/motion/deterministicPoseClip.ts";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

function makeSyntheticPose() {
  const pose = Array.from({ length: 33 }, () => [0, 0, 0]);
  pose[0] = [0, -180, 340];
  pose[7] = [75, -150, 345];
  pose[8] = [-75, -150, 345];
  pose[11] = [175, 0, 60];
  pose[12] = [-175, 0, 60];
  pose[13] = [240, -60, -140];
  pose[14] = [-240, -60, -140];
  pose[15] = [180, -140, -120];
  pose[16] = [-180, -140, -120];
  return pose;
}

/** Build a synthetic hand with specified MCP flexion (deg) and PIP flexion (deg) on Index/Middle. */
function makeHandWithFingerAngles(wrist, mcpDeg, pipDeg) {
  const pts = Array.from({ length: 21 }, () => [...wrist]);
  // Palm forward along +Z (up), palm inward along -X (for Left hand), across along -Y
  const mcpRad = (mcpDeg * Math.PI) / 180;
  const pipRad = (pipDeg * Math.PI) / 180;
  // Set MCP knuckles at +85mm along +Z
  const fingerOffsetsY = [-25, -8, 10, 28]; // index, middle, ring, pinky along across
  for (let d = 0; d < 4; d++) {
    const base = 5 + d * 4;
    const mcp = [wrist[0], wrist[1] + fingerOffsetsY[d], wrist[2] + 85];
    pts[base] = mcp;
    // Proximal phalanx rotated by mcpRad inward (+X) from +Z
    const d1 = [Math.sin(mcpRad) * 40, 0, Math.cos(mcpRad) * 40];
    const pip = [mcp[0] + d1[0], mcp[1] + d1[1], mcp[2] + d1[2]];
    pts[base + 1] = pip;
    // Middle phalanx rotated by mcpRad + pipRad
    const tot = mcpRad + pipRad;
    const d2 = [Math.sin(tot) * 28, 0, Math.cos(tot) * 28];
    const dip = [pip[0] + d2[0], pip[1] + d2[1], pip[2] + d2[2]];
    pts[base + 2] = dip;
    // Distal phalanx straight relative to middle phalanx
    const d3 = [Math.sin(tot) * 20, 0, Math.cos(tot) * 20];
    pts[base + 3] = [dip[0] + d3[0], dip[1] + d3[1], dip[2] + d3[2]];
  }
  // Thumb pointing inward/forward
  pts[1] = [wrist[0] - 18, wrist[1] - 25, wrist[2] + 22];
  pts[2] = [wrist[0] - 32, wrist[1] - 40, wrist[2] + 45];
  pts[3] = [wrist[0] - 42, wrist[1] - 50, wrist[2] + 65];
  pts[4] = [wrist[0] - 48, wrist[1] - 55, wrist[2] + 82];
  return pts;
}

test("clamped MCP does not transfer phantom over-bend into a straight PIP joint (YES/TEA pattern)", () => {
  const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const restQuats = new Map();
  root.traverse((o) => {
    if (o.isBone) restQuats.set(o.name, o.quaternion.clone());
  });
  const ret = new SchoolboyRetargeter(root);
  ret.reset();

  // Heavy MCP flexion (145 deg, clamped at 95 deg) with nearly straight PIP (15 deg)
  const hand = makeHandWithFingerAngles([120, -260, -40], 145, 15);
  const frame = {
    t: 0,
    pose: makeSyntheticPose(),
    leftHand: hand,
    rightHand: null,
    face: null,
    confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
  };
  ret.applyFrame(frame, false);
  const pipBone = root.getObjectByName("mixamorig:LeftHandMiddle2");
  assert.ok(pipBone);
  const pipDeg = (pipBone.quaternion.angleTo(restQuats.get(pipBone.name)) * 180) / Math.PI;
  assert.ok(
    pipDeg <= 25,
    `Expected straight PIP (raw 15 deg) to stay <= 25 deg even when MCP is clamped, got ${pipDeg.toFixed(1)} deg`,
  );

  // Control: unclamped MCP (35 deg) with genuine 85 deg PIP curl must be preserved
  ret.reset();
  const curledHand = makeHandWithFingerAngles([120, -260, -40], 35, 85);
  ret.applyFrame({ ...frame, leftHand: curledHand }, false);
  const curledPipDeg = (pipBone.quaternion.angleTo(restQuats.get(pipBone.name)) * 180) / Math.PI;
  assert.ok(
    curledPipDeg >= 70,
    `Expected genuine 85 deg PIP curl to be preserved (>= 70 deg), got ${curledPipDeg.toFixed(1)} deg`,
  );
});

test("chest-level hand avoids deep torso mesh penetration while preserving surface contact (PLEASE pattern)", () => {
  const glbBytes = fs.readFileSync(path.resolve("public/lab/UGNAI-Habi.glb"));
  const root = buildHabiSkeletonFromGlb(glbBytes);

  // Hand placed directly in front of chest center (x=0, y=-180 shallow depth, z=-160 chest height)
  // with palm facing chest (across along +X, fingers along +Z, thumb out to the side)
  const wrist = [0, -180, -160];
  const hand = Array.from({ length: 21 }, () => [...wrist]);
  const xs = [-28, -9, 10, 28];
  for (let d = 0; d < 4; d++) {
    const b = 5 + d * 4;
    hand[b] = [wrist[0] + xs[d], wrist[1], wrist[2] + 82];
    hand[b + 1] = [wrist[0] + xs[d], wrist[1], wrist[2] + 120];
    hand[b + 2] = [wrist[0] + xs[d], wrist[1], wrist[2] + 148];
    hand[b + 3] = [wrist[0] + xs[d], wrist[1], wrist[2] + 168];
  }
  hand[1] = [wrist[0] - 22, wrist[1] - 5, wrist[2] + 24];
  hand[2] = [wrist[0] - 42, wrist[1] - 8, wrist[2] + 48];
  hand[3] = [wrist[0] - 56, wrist[1] - 10, wrist[2] + 68];
  hand[4] = [wrist[0] - 66, wrist[1] - 12, wrist[2] + 84];
  const clip = {
    version: "ugnai-motion-v1",
    fps: 24,
    mirrored: false,
    source: "upload",
    frames: Array.from({ length: 6 }, (_, i) => ({
      t: Number((i / 24).toFixed(5)),
      pose: makeSyntheticPose(),
      leftHand: hand,
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
    })),
  };

  const baked = buildPrecomputedPoseClip(clip, cloneSkeletonHierarchy(root), {
    cacheKey: "torso-clear-test",
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });
  // Verify the wrist itself is lifted smoothly to the front surface of the torso (z >= 0.135m)
  // rather than sinking into the chest cavity at z ~ 0.06m.
  const checkRoot = cloneSkeletonHierarchy(root);
  const ret = new SchoolboyRetargeter(checkRoot);
  ret.reset();
  ret.applyFrame(clip.frames[0], false);
  checkRoot.updateMatrixWorld(true);
  const wristPos = new THREE.Vector3();
  checkRoot.getObjectByName("mixamorig:LeftHand").getWorldPosition(wristPos);
  assert.ok(
    wristPos.z >= 0.135,
    `Expected chest-level wrist to be lifted to torso front surface (>= 0.135m), got ${wristPos.z.toFixed(4)}m`,
  );
  // Also verify zero clear penetrations on real PLEASE clip if private library is available locally
  const pleasePath = path.resolve("../../research/experiments/habi-library/transactional-fsl/PLEASE/PLEASE_24.json");
  if (fs.existsSync(pleasePath)) {
    const pleaseRaw = JSON.parse(fs.readFileSync(pleasePath, "utf8"));
    const pleaseBaked = buildPrecomputedPoseClip(pleaseRaw, cloneSkeletonHierarchy(root), {
      cacheKey: "please-torso-test",
      createRetargeter: (r) => new SchoolboyRetargeter(r),
    });
    const audit = auditClipContacts(pleaseBaked, cloneSkeletonHierarchy(root));
    assert.equal(audit.clearPenetrationCount, 0, "Expected 0 clear torso penetrations on PLEASE");
  }
});
