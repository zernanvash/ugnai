import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { HandIdentityTracker } from "../lib/motion/handTracker.ts";
import {
  LiveNormalizer,
  mapBlendshapesToSchoolboy,
  normalizeClip,
  smoothLandmarkTrack,
} from "../lib/motion/normalize.ts";
import { OneEuroMotionFilter } from "../lib/motion/oneEuro.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

test("mapBlendshapesToSchoolboy maps ARKit blendshapes to all 16 avatar facial shape keys", () => {
  const out = mapBlendshapesToSchoolboy([
    { categoryName: "browOuterUpLeft", score: 0.8 },
    { categoryName: "browInnerUp", score: 0.4 },
    { categoryName: "browDownRight", score: 0.6 },
    { categoryName: "eyeBlinkLeft", score: 0.9 },
    { categoryName: "jawOpen", score: 0.7 },
    { categoryName: "mouthSmileLeft", score: 0.8 },
    { categoryName: "mouthSmileRight", score: 0.8 },
    { categoryName: "mouthPucker", score: 0.7 },
    { categoryName: "cheekPuff", score: 0.6 },
  ]);
  assert.ok(out);
  assert.equal(Object.keys(out).length, 16);
  assert.ok(out.brow_raise_L > 0.8 && out.brow_raise_L <= 1);
  assert.ok(out.brow_furrow_R > 0.6 && out.brow_furrow_R <= 1);
  assert.equal(out.eye_blink_L, 1);
  assert.ok(out.mouth_open > 0.9);
  assert.ok(out.mouth_smile > 0.9);
  assert.ok(out.mouth_pucker > 0.8);
  assert.ok(out.cheek_puff > 0.7);
  assert.equal(mapBlendshapesToSchoolboy([]), null);
});

test("smoothLandmarkTrack preserves null gaps and smooths contiguous runs without fabricating missing frames", () => {
  const pt = (x) => [[x, 0, 0]];
  const track = [pt(0), pt(1), pt(10), pt(1), pt(0), null, null, pt(5), pt(5), pt(5)];
  const smoothed = smoothLandmarkTrack(track);
  assert.equal(smoothed[5], null);
  assert.equal(smoothed[6], null);
  // Spike at index 2 (x=10) is attenuated smoothly
  assert.ok(smoothed[2][0][0] < 6.5 && smoothed[2][0][0] > 2.0);
  // Constant run stays exact
  assert.equal(smoothed[8][0][0], 5);
});

test("normalizeClip produces canonical ugnai-motion-v1 clip with accurate summary counts", () => {
  const makePose = () => {
    const p = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    p[11] = [0.65, 0.45, 0]; // Left shoulder
    p[12] = [0.35, 0.45, 0]; // Right shoulder
    p[15] = [0.7, 0.6, -0.1]; // Left wrist
    p[16] = [0.3, 0.6, -0.1]; // Right wrist
    return p;
  };
  const makeHand = (wx) =>
    Array.from({ length: 21 }, (_, i) => [wx, 0.6 - i * 0.005, -0.02]);

  const raw = [
    {
      t: 0,
      pose: makePose(),
      leftHand: makeHand(0.7),
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: 0.92, right: 0, face: 0 },
    },
    {
      t: 1 / 24,
      pose: makePose(),
      leftHand: makeHand(0.71),
      rightHand: null,
      face: null,
      confidence: { pose: 0.94, left: 0.9, right: 0, face: 0 },
    },
  ];
  const clip = normalizeClip(raw, { fps: 24, mirrored: false, source: "upload" });
  assert.equal(clip.version, "ugnai-motion-v1");
  assert.equal(clip.summary.frameCount, 2);
  assert.equal(clip.summary.leftTrackedFrames, 2);
  assert.equal(clip.summary.rightTrackedFrames, 0);
  assert.equal(clip.frames[0].rightHand, null);
  assert.equal(clip.frames[0].leftHand.length, 21);
});

test("normalizeClip in mirrored mode anchors leftHand depth to pose[16] and rightHand depth to pose[15]", () => {
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[11] = [0.65, 0.45, 0];
  pose[12] = [0.35, 0.45, 0];
  pose[15] = [0.7, 0.5, -0.4]; // anatomical Left wrist (deeper forward)
  pose[16] = [0.3, 0.5, -0.1]; // anatomical Right wrist (closer to neutral)
  const handAt = (wx) => Array.from({ length: 21 }, (_, i) => [wx, 0.5 - i * 0.004, 0]);

  const clip = normalizeClip(
    [
      {
        t: 0,
        pose,
        leftHand: handAt(0.3), // anatomical Right hand -> avatar leftHand in mirror mode
        rightHand: handAt(0.7), // anatomical Left hand -> avatar rightHand in mirror mode
        face: null,
        confidence: { pose: 0.9, left: 0.9, right: 0.9, face: 0 },
      },
    ],
    { fps: 24, mirrored: true, source: "webcam" },
  );
  // Avatar rightHand (from anatomical Left, z=-0.4) should have more negative Y (further forward) than avatar leftHand (z=-0.1)
  assert.ok(clip.frames[0].rightHand[0][1] < clip.frames[0].leftHand[0][1]);
});

test("normalizeClip estimates near vs far camera Z-depth from palm-to-shoulder ratio", () => {
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[11] = [0.65, 0.5, 0];
  pose[12] = [0.35, 0.5, 0]; // shoulder width = 0.30
  pose[15] = [0.6, 0.5, -0.1];
  pose[16] = [0.4, 0.5, -0.1];

  const makeScaledHand = (scale) => {
    const h = Array.from({ length: 21 }, () => [0.6, 0.5, 0]);
    h[0] = [0.6, 0.5, 0];
    h[9] = [0.6, 0.5 - 0.07 * scale, 0];
    h[5] = [0.6 - 0.03 * scale, 0.5 - 0.06 * scale, 0];
    h[17] = [0.6 + 0.03 * scale, 0.5 - 0.06 * scale, 0];
    return h;
  };

  const farClip = normalizeClip(
    [{ t: 0, pose, leftHand: makeScaledHand(1.0), rightHand: null, face: null, confidence: { pose: 0.9, left: 0.9, right: 0, face: 0 } }],
    { fps: 24, mirrored: false, source: "webcam" },
  );
  const nearClip = normalizeClip(
    [{ t: 0, pose, leftHand: makeScaledHand(2.0), rightHand: null, face: null, confidence: { pose: 0.9, left: 0.9, right: 0, face: 0 } }],
    { fps: 24, mirrored: false, source: "webcam" },
  );
  // Near-camera hand (2x apparent palm size) must be substantially closer to camera (more negative Y)
  assert.ok(nearClip.frames[0].leftHand[0][1] < farClip.frames[0].leftHand[0][1] - 150);
});

test("normalizeClip is invariant to video aspect ratio (1280x720 vs 1280x1280) and edge-on palm rotation", () => {
  const depthCase = (width, height, palmWidthPx) => {
    const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    pose[11] = [0.65, 0.5, 0];
    pose[12] = [0.35, 0.5, 0];
    const h = Array.from({ length: 21 }, () => [0.5, 0.5, 0]);
    h[9][1] -= 90 / height;
    h[5][0] -= palmWidthPx / (2 * width);
    h[17][0] += palmWidthPx / (2 * width);
    return normalizeClip(
      [{ t: 0, videoWidth: width, videoHeight: height, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } }],
      { fps: 30, mirrored: false, source: "webcam", videoWidth: width, videoHeight: height },
    ).frames[0].leftHand[0][1];
  };

  const d720 = depthCase(1280, 720, 75);
  const dSquare = depthCase(1280, 1280, 75);
  const dEdge = depthCase(1280, 720, 15);
  assert.ok(Math.abs(d720 - dSquare) < 0.01, `Aspect drift too large: ${d720} vs ${dSquare}`);
  assert.ok(Math.abs(d720 - dEdge) < 0.01, `Edge-on rotation drift too large: ${d720} vs ${dEdge}`);

  // Log 22 cross-check: projected-length pitch (45px / 75px) vs upright (90px / 75px)
  const pitchCase = (lenPx, widPx) => {
    const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    pose[11] = [0.65, 0.5, 0];
    pose[12] = [0.35, 0.5, 0];
    const h = Array.from({ length: 21 }, () => [0.5, 0.5, 0]);
    h[9][1] -= lenPx / 720;
    h[5] = [0.5 - widPx / 2560, 0.5 - (0.92 * lenPx) / 720, 0];
    h[17] = [0.5 + widPx / 2560, 0.5 - (0.85 * lenPx) / 720, 0];
    const meta = { videoWidth: 1280, videoHeight: 720, fps: 30, mirrored: false, source: "webcam" };
    return normalizeClip(
      [{ ...meta, t: 0, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } }],
      meta,
    ).frames[0].leftHand[0][1];
  };
  const dUpright = pitchCase(90, 75);
  const dPitched = pitchCase(45, 75);
  assert.ok(Math.abs(dUpright - dPitched) < 15, `Pitch foreshortening drift too large: ${dUpright} vs ${dPitched}`);
});

test("LiveNormalizer + OneEuroMotionFilter smooth static hold jitter and reset cleanly on reacquisition", () => {
  const normalizer = new LiveNormalizer();
  const filter = new OneEuroMotionFilter();
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[11] = [0.65, 0.5, 0];
  pose[12] = [0.35, 0.5, 0];

  const xs = [];
  for (let i = 0; i < 30; i++) {
    const jitter = (i % 2 === 0 ? 1 : -1) * 0.006;
    const h = Array.from({ length: 21 }, (_, k) => [0.65 + jitter, 0.5 - k * 0.004, 0]);
    const out = filter.filter(
      normalizer.normalize(
        { t: i / 30, videoWidth: 1280, videoHeight: 720, pose, leftHand: h, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } },
        false,
      ),
    );
    xs.push(out.leftHand[0][0]);
  }
  const tail = xs.slice(10);
  const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
  const rms = Math.sqrt(tail.reduce((a, b) => a + (b - mean) ** 2, 0) / tail.length);
  assert.ok(rms < 2.5, `Expected low hold jitter RMS, got ${rms}`);

  // Dropout frame resets filter so reacquisition at new position snaps immediately without lag
  const dropped = filter.filter(
    normalizer.normalize(
      { t: 30 / 30, videoWidth: 1280, videoHeight: 720, pose, leftHand: null, rightHand: null, face: null, confidence: { pose: 1, left: 0, right: 0, face: 0 } },
      false,
    ),
  );
  assert.equal(dropped.leftHand, null);
  const hNew = Array.from({ length: 21 }, (_, k) => [0.35, 0.4 - k * 0.004, 0]);
  const reacquired = filter.filter(
    normalizer.normalize(
      { t: 31 / 30, videoWidth: 1280, videoHeight: 720, pose, leftHand: hNew, rightHand: null, face: null, confidence: { pose: 1, left: 1, right: 0, face: 0 } },
      false,
    ),
  );
  assert.ok(reacquired.leftHand[0][0] < -100, `Expected immediate snap on reacquisition, got ${reacquired.leftHand[0][0]}`);
});

test("HandIdentityTracker prevents Left/Right swaps during cross-body motion and wrist occlusion", () => {
  const tracker = new HandIdentityTracker();
  let swaps = 0;
  for (let i = 0; i < 30; i++) {
    const xL = 0.72 - (i / 29) * 0.38;
    const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    pose[11] = [0.65, 0.5, 0];
    pose[12] = [0.35, 0.5, 0];
    pose[15] = [xL, 0.45, -0.1];
    pose[16] = [0.36, 0.48, -0.1];
    const vis = Array.from({ length: 17 }, () => 0.9);
    if (i >= 14 && i <= 20) vis[15] = 0.2;
    const mpLabel = i >= 12 && i <= 22 ? "Right" : "Left";
    const pts = Array.from({ length: 21 }, (_, k) => [xL, 0.45 - k * 0.004, 0]);
    const res = tracker.assign([{ pts, score: 0.85, rawLabel: mpLabel }], pose, vis, 720 / 1280, i / 30, false);
    if (!res.leftHand || res.rightHand) swaps++;
  }
  assert.equal(swaps, 0, `Expected 0 swaps during cross-body crossing, got ${swaps}`);
});

test("SchoolboyRetargeter preserves fused wrist depth through 1-3 frame dropouts on both hands and expires prolonged loss", () => {
  const buf = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const buildRoot = () => {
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
  };

  for (const side of ["Left", "Right"]) {
    const sign = side === "Left" ? 1 : -1;
    const root = buildRoot();
    const rig = new SchoolboyRetargeter(root);
    const handPts = Array.from({ length: 21 }, (_, k) => [sign * 190, -640, 120 + k * 4]);
    const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
    pose[11] = [175, 0, 60];
    pose[12] = [-175, 0, 60];
    pose[15] = [190, -260, 120];
    pose[16] = [-190, -260, 120];
    const vis = Array.from({ length: 17 }, () => 0.9);

    const getWrist = () => {
      root.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      root.getObjectByName(`mixamorig:${side}Hand`).getWorldPosition(v);
      return v;
    };

    // Settle for 12 frames, then drop 3 consecutive frames (12, 13, 14), then reacquire (15, 16)
    let prev = null;
    let maxDispCm = 0;
    for (let i = 0; i < 18; i++) {
      const dropped = i >= 12 && i <= 14;
      rig.applyFrame(
        {
          t: i / 30,
          pose,
          poseVisibility: vis,
          leftHand: side === "Left" && !dropped ? handPts : null,
          rightHand: side === "Right" && !dropped ? handPts : null,
          face: null,
          confidence: { pose: 0.9, left: side === "Left" && !dropped ? 0.9 : 0, right: side === "Right" && !dropped ? 0.9 : 0, face: 0 },
        },
        false,
      );
      const cur = getWrist();
      if (prev && i >= 11) {
        maxDispCm = Math.max(maxDispCm, cur.distanceTo(prev) * 100);
      }
      prev = cur;
    }
    assert.ok(maxDispCm < 1.0, `${side} hand jumped ${maxDispCm.toFixed(2)} cm during 3-frame dropout`);

    // Prolonged loss (30 missing frames) must gracefully expire down toward resting height (< 1.1m)
    for (let i = 18; i < 48; i++) {
      rig.applyFrame(
        {
          t: i / 30,
          pose,
          poseVisibility: vis,
          leftHand: null,
          rightHand: null,
          face: null,
          confidence: { pose: 0.9, left: 0, right: 0, face: 0 },
        },
        false,
      );
    }
    const expiredWrist = getWrist();
    assert.ok(expiredWrist.y < 1.1, `${side} hand stayed frozen at y=${expiredWrist.y.toFixed(2)}m after prolonged loss`);
  }
});

test("SchoolboyRetargeter enforces signed finger hinges, wrist limits, NaN rejection, and review flagging on both sides", () => {
  const buf = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const buildRoot = () => {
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
  };

  const makeCanonHand = (sign, mode) => {
    // Upright open hand in canonical signing space (+X signer Left, -Y toward camera, +Z up)
    const h = Array.from({ length: 21 }, () => [sign * 180, -320, 80]);
    h[0] = [sign * 180, -320, 80];
    h[5] = [sign * 180 - sign * 32, -320, 162];
    h[9] = [sign * 180, -320, 168];
    h[13] = [sign * 180 + sign * 26, -320, 164];
    h[17] = [sign * 180 + sign * 45, -320, 154];
    // Index proximal (5->6) straight up
    h[6] = [h[5][0], -320, 198];
    if (mode === "sideways") {
      // 90 deg sideways bend at PIP (6->7->8 toward thumb side)
      h[7] = [h[6][0] - sign * 24, -320, 198];
      h[8] = [h[6][0] - sign * 42, -320, 198];
    } else if (mode === "reverse") {
      // Impossible backward hyperextension (-60 deg away from palm, +Y)
      h[7] = [h[6][0], -320 + 21, 198 + 12];
      h[8] = [h[6][0], -320 + 38, 198 + 20];
    } else if (mode === "straight-tip") {
      // Deep PIP curl beyond the rig limit, with the distal phalanx in line.
      h[7] = [h[6][0], -328, 176];
      h[8] = [h[6][0], -334, 159.5];
    } else if (mode === "fold") {
      h[7] = [h[6][0], -318, 174];
      h[8] = [h[6][0], -316, 156];
    } else if (mode === "curl") {
      // Legitimate +60 deg palmar flexion (-Y toward camera/palm)
      h[7] = [h[6][0], -320 - 21, 198 + 12];
      h[8] = [h[6][0], -320 - 38, 198 + 20];
    } else {
      h[7] = [h[6][0], -320, 222];
      h[8] = [h[6][0], -320, 240];
    }
    return h;
  };

  const measurePip = (root, side) => {
    root.updateMatrixWorld(true);
    const pos = (s) => {
      const v = new THREE.Vector3();
      root.getObjectByName(`mixamorig:${side}${s}`).getWorldPosition(v);
      return v;
    };
    const palmFwd = pos("HandMiddle1").sub(pos("Hand")).normalize();
    const across = pos("HandPinky1").sub(pos("HandIndex1")).normalize();
    const palmIn = new THREE.Vector3().crossVectors(palmFwd, across).multiplyScalar(side === "Left" ? -1 : 1).normalize();
    const s1 = pos("HandIndex2").sub(pos("HandIndex1")).normalize();
    const s2 = pos("HandIndex3").sub(pos("HandIndex2")).normalize();
    const flexAxis = new THREE.Vector3().crossVectors(s1, palmIn).normalize();
    const inPlaneN = new THREE.Vector3().crossVectors(flexAxis, s1).normalize();
    const fwd = s2.dot(s1);
    const flx = s2.dot(inPlaneN);
    const lat = s2.dot(flexAxis);
    return {
      signedFlexDeg: (Math.atan2(flx, fwd) * 180) / Math.PI,
      lateralDeg: (Math.atan2(Math.abs(lat), Math.hypot(fwd, flx)) * 180) / Math.PI,
    };
  };

  const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
  pose[11] = [175, 0, 60];
  pose[12] = [-175, 0, 60];
  pose[15] = [180, -320, 80];
  pose[16] = [-180, -320, 80];
  const vis = Array.from({ length: 17 }, () => 0.92);

  for (const side of ["Left", "Right"]) {
    const sign = side === "Left" ? 1 : -1;
    for (const mode of ["sideways", "reverse", "curl", "fold", "straight-tip"]) {
      const root = buildRoot();
      const rig = new SchoolboyRetargeter(root);
      const h = makeCanonHand(sign, mode);
      for (let i = 0; i < 12; i++) {
        if (mode === "fold") h[7][1] = i < 2 ? -322 : -318;
        rig.applyFrame(
          {
            t: i / 30,
            pose,
            poseVisibility: vis,
            leftHand: side === "Left" ? h : null,
            rightHand: side === "Right" ? h : null,
            face: null,
            confidence: { pose: 0.9, left: side === "Left" ? 0.95 : 0, right: side === "Right" ? 0.95 : 0, face: 0 },
          },
          false,
        );
      }
      const m = measurePip(root, side);
      if (mode === "straight-tip") {
        assert.ok(m.signedFlexDeg > 100);
        const tip = root.getObjectByName(`mixamorig:${side}HandIndex3`);
        const rest = buildRoot().getObjectByName(tip.name);
        const bend = tip.quaternion.angleTo(rest.quaternion) * 180 / Math.PI;
        assert.ok(bend < 6, side + " straight fingertip curled " + bend);
      }
      if (mode === "fold") {
        assert.ok(m.signedFlexDeg > 100, side + " folded PIP flipped straight");
        assert.ok(rig.getLastConstraintReport().uncertain);
        const open = makeCanonHand(sign, "open");
        for (let i = 12; i < 15; i++) {
          rig.applyFrame({
            t: i / 30, pose, poseVisibility: vis,
            leftHand: side === "Left" ? open : null,
            rightHand: side === "Right" ? open : null,
            face: null, confidence: { pose: 1, left: 1, right: 1, face: 0 },
          });
        }
        assert.ok(Math.abs(measurePip(root, side).signedFlexDeg) < 3, side + " finger stayed curled");
      }
      const rep = rig.getLastConstraintReport();
      if (mode === "sideways") {
        assert.ok(m.lateralDeg < 1.0, `${side} sideways PIP was not rejected: ${m.lateralDeg}°`);
        assert.equal(rep.uncertain, true, `${side} sideways clamp must flag frame for review`);
      } else if (mode === "reverse") {
        assert.ok(m.signedFlexDeg >= -6.0, `${side} reverse PIP hyperextended to ${m.signedFlexDeg}°`);
        assert.equal(rep.uncertain, true, `${side} reverse clamp must flag frame for review`);
      } else if (mode === "curl") {
        assert.ok(m.signedFlexDeg > 50.0 && m.lateralDeg < 1.0, `${side} legitimate curl lost: ${m.signedFlexDeg}°`);
      }
    }

    // NaN landmark spike must be rejected without corrupting bone transforms and must flag review
    const root = buildRoot();
    const rig = new SchoolboyRetargeter(root);
    const valid = makeCanonHand(sign, "open");
    const nanHand = valid.map((p, idx) => (idx === 7 ? [Number.NaN, 0, 0] : p));
    rig.applyFrame(
      {
        t: 0,
        pose,
        poseVisibility: vis,
        leftHand: side === "Left" ? valid : null,
        rightHand: side === "Right" ? valid : null,
        face: null,
        confidence: { pose: 0.9, left: 0.9, right: 0.9, face: 0 },
      },
      false,
    );
    rig.applyFrame(
      {
        t: 1 / 30,
        pose,
        poseVisibility: vis,
        leftHand: side === "Left" ? nanHand : null,
        rightHand: side === "Right" ? nanHand : null,
        face: null,
        confidence: { pose: 0.9, left: 0.9, right: 0.9, face: 0 },
      },
      false,
    );
    const rep = rig.getLastConstraintReport();
    assert.equal(rep.uncertain, true);
    assert.ok(rep.reasons.some((r) => r.includes("invalid_landmarks")));
    const wr = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.getObjectByName(`mixamorig:${side}Hand`).getWorldPosition(wr);
    assert.ok(Number.isFinite(wr.x) && Number.isFinite(wr.y) && Number.isFinite(wr.z));
  }
});

test("HandIdentityTracker suppresses phantom duplicate second-hand detections while preserving genuine two-hand contact and fast entry in both mirror modes", () => {
  const poseOneHand = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  poseOneHand[15] = [0.74, 0.32, 0];
  poseOneHand[16] = [0.21, 0.96, 0];
  const makeDup = (x) => ({
    pts: Array.from({ length: 21 }, (_, i) => [x + 0.012 * (i % 4), 0.32 - 0.015 * i, 0]),
    score: 0.96,
    rawLabel: "Left",
  });

  // 1. Codex duplicate probe: must stay [1, 1, 1] in both mirror=false and mirror=true
  for (const mirror of [false, true]) {
    const tracker = new HandIdentityTracker();
    let t = 0;
    const counts = [];
    for (const hands of [[makeDup(0.74)], [makeDup(0.74), makeDup(0.742)], [makeDup(0.74)]]) {
      t += 1 / 30;
      const a = tracker.assign(hands, poseOneHand, null, 0.75, t, mirror);
      counts.push((a.leftHand ? 1 : 0) + (a.rightHand ? 1 : 0));
    }
    assert.deepEqual(counts, [1, 1, 1], `Duplicate phantom hand leaked in mirror=${mirror}: ${counts}`);
  }

  // 2. Genuine two-hand contact (palms pressed together) & fast second-hand entry: must keep both hands!
  const posePrayer = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  posePrayer[15] = [0.515, 0.48, -0.1];
  posePrayer[16] = [0.485, 0.48, -0.1];
  const makePalm = (wx, dirX, label) => ({
    pts: Array.from({ length: 21 }, (_, i) => [wx + dirX * 0.008 * (i % 4), 0.48 - 0.012 * Math.floor(i / 4), 0]),
    score: 0.92,
    rawLabel: label,
  });

  for (const mirror of [false, true]) {
    const tracker = new HandIdentityTracker();
    const prayer = tracker.assign(
      [makePalm(0.515, 1, "Left"), makePalm(0.485, -1, "Right")],
      posePrayer,
      Array.from({ length: 17 }, () => 0.9),
      0.75,
      1 / 30,
      mirror,
    );
    assert.ok(prayer.leftHand && prayer.rightHand, `Genuine two-hand contact dropped a hand in mirror=${mirror}`);

    // Fast entry: starts with 1 hand, then 2nd hand enters at its own pose wrist
    const entryTracker = new HandIdentityTracker();
    const poseEntry = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
    poseEntry[15] = [0.72, 0.42, -0.1];
    poseEntry[16] = [0.28, 0.44, -0.1];
    const vis = Array.from({ length: 17 }, () => 0.9);
    const f1 = entryTracker.assign([makePalm(0.72, 1, "Left")], poseEntry, vis, 0.75, 1 / 30, mirror);
    assert.equal((f1.leftHand ? 1 : 0) + (f1.rightHand ? 1 : 0), 1);
    const f2 = entryTracker.assign([makePalm(0.72, 1, "Left"), makePalm(0.28, -1, "Right")], poseEntry, vis, 0.75, 2 / 30, mirror);
    assert.equal((f2.leftHand ? 1 : 0) + (f2.rightHand ? 1 : 0), 2, `Fast second-hand entry blocked in mirror=${mirror}`);
  }
});
