/**
 * Repeatable read-only motion repair diagnostic & baseline freezer (Hydrogen handout Section 1).
 *
 * - Builds the real Habi skeleton from UGNAI-Habi.glb and verifies all expected bones exist.
 * - Freezes baseline-snapshot.json (sha256, selectedSample, outputLocation, frameCount, fps, qa).
 * - Measures exact adjacent local quaternion distances (2 * acos(clamp(|dot|, 0, 1))) per bone:
 *     - Core 6 arm/hand group: LeftArm, LeftForeArm, LeftHand, RightArm, RightForeArm, RightHand
 *     - Extended arm/roll/clavicle/head/spine group
 *     - Finger group (30 phalanges)
 * - Compares sequential playback vs direct reset+applyFrame seek across EVERY frame,
 *   midpoint, and peak frame, plus loop boundary angle.
 *
 * Usage:
 *   node scripts/diagnose-motion-repair.mjs [--freeze-baseline] [--out <report.json>] [--filter HOW_MANY,MAN]
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import {
  applyPrecomputedPoseAtTime,
  buildPrecomputedPoseClip,
  cloneSkeletonHierarchy,
} from "../lib/motion/deterministicPoseClip.ts";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { repairMotionClip } from "../lib/motion/repairMotionClip.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const libDir = path.join(repoRoot, "research", "experiments", "habi-library");
const glbPath = path.join(repoRoot, "apps", "web", "public", "lab", process.argv.includes("--rig-v2") ? "UGNAI-Habi-v2.glb" : "UGNAI-Habi.glb");

const CORE_6_BONES = [
  "mixamorig:LeftArm",
  "mixamorig:LeftForeArm",
  "mixamorig:LeftHand",
  "mixamorig:RightArm",
  "mixamorig:RightForeArm",
  "mixamorig:RightHand",
];

const AUX_BODY_BONES = [
  "mixamorig:Spine1",
  "mixamorig:Spine2",
  "mixamorig:Neck",
  "mixamorig:Head",
  "mixamorig:LeftShoulder",
  "mixamorig:LeftForeArmRoll",
  "mixamorig:RightShoulder",
  "mixamorig:RightForeArmRoll",
];

const FINGER_DIGITS = ["HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky"];
const FINGER_BONES = [];
for (const side of ["Left", "Right"]) {
  for (const digit of FINGER_DIGITS) {
    for (let j = 1; j <= 3; j++) {
      FINGER_BONES.push(`mixamorig:${side}${digit}${j}`);
    }
  }
}

const ALL_EXPECTED_BONES = [...CORE_6_BONES, ...AUX_BODY_BONES, ...FINGER_BONES];

const NOMINATED_LABELS = new Set([
  "HOW_MANY",
  "MAN",
  "COIN",
  "UNCLE",
  "WHITE",
  "KNOW",
  "HELLO",
  "TWO",
  "BLACK",
  "SEPTEMBER",
]);

function quatAngleDeg(a, b) {
  const la = Math.hypot(a[0], a[1], a[2], a[3]) || 1;
  const lb = Math.hypot(b[0], b[1], b[2], b[3]) || 1;
  const dot = Math.abs(
    (a[0] / la) * (b[0] / lb) +
      (a[1] / la) * (b[1] / lb) +
      (a[2] / la) * (b[2] / lb) +
      (a[3] / la) * (b[3] / lb),
  );
  const clamped = Math.min(1, Math.max(0, dot));
  return (2 * Math.acos(clamped) * 180) / Math.PI;
}

function verifyAndMapBones(root) {
  const map = new Map();
  for (const name of ALL_EXPECTED_BONES) {
    const obj = root.getObjectByName(name);
    if (!obj || !obj.isBone) {
      throw new Error(`Expected Habi bone missing from UGNAI-Habi.glb: ${name}`);
    }
    map.set(name, obj);
  }
  return map;
}

function snapshotQuats(boneMap) {
  const out = {};
  for (const [name, bone] of boneMap.entries()) {
    const q = bone.quaternion;
    out[name] = [q.x, q.y, q.z, q.w];
  }
  return out;
}

function readMotionClip(absPath) {
  const raw = JSON.parse(fs.readFileSync(absPath, "utf8"));
  if (raw && Array.isArray(raw.frames)) return raw;
  if (raw && Array.isArray(raw.pose)) {
    const fps = 24;
    const frames = raw.pose.map((pose, i) => ({
      t: Number((i / fps).toFixed(5)),
      pose,
      leftHand: raw.L?.[i] ?? null,
      rightHand: raw.R?.[i] ?? null,
      face: null,
      confidence: {
        pose: pose ? 0.95 : 0,
        left: raw.L?.[i] ? 0.95 : 0,
        right: raw.R?.[i] ? 0.95 : 0,
        face: 0,
      },
    }));
    return { version: "ugnai-motion-v1", fps, mirrored: false, source: "upload", frames };
  }
  throw new Error(`Unsupported clip format: ${absPath}`);
}

function diagnoseClip(entry, rawClip, glbBytes, options = { repaired: false }) {
  const repairResult = options.repaired ? repairMotionClip(rawClip) : null;
  const clip = repairResult ? repairResult.clip : rawClip;
  const root = buildHabiSkeletonFromGlb(glbBytes);
  const boneMap = verifyAndMapBones(root);
  const retargeter = new SchoolboyRetargeter(root);
  retargeter.reset();

  const frames = clip.frames || [];
  const mirrored = Boolean(clip.mirrored);
  const seqPoses = [];
  const stepDetails = [];
  let nonFiniteCount = 0;

  let leftDropout = 0;
  let rightDropout = 0;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.leftHand) leftDropout = 0;
    else leftDropout++;
    if (f.rightHand) rightDropout = 0;
    else rightDropout++;

    retargeter.applyFrame(f, mirrored);
    root.updateMatrixWorld(true);

    for (const bone of boneMap.values()) {
      for (const el of bone.matrixWorld.elements) {
        if (!Number.isFinite(el)) nonFiniteCount++;
      }
    }

    const qSnap = snapshotQuats(boneMap);
    seqPoses.push(qSnap);
    const rep = retargeter.getLastConstraintReport();

    if (i > 0) {
      const prev = seqPoses[i - 1];
      let core6PeakDeg = 0;
      let core6Bone = "";
      let fingerPeakDeg = 0;
      let fingerBone = "";
      let auxPeakDeg = 0;
      let auxBone = "";

      for (const bName of CORE_6_BONES) {
        const d = quatAngleDeg(prev[bName], qSnap[bName]);
        if (d > core6PeakDeg) {
          core6PeakDeg = d;
          core6Bone = bName;
        }
      }
      for (const bName of FINGER_BONES) {
        const d = quatAngleDeg(prev[bName], qSnap[bName]);
        if (d > fingerPeakDeg) {
          fingerPeakDeg = d;
          fingerBone = bName;
        }
      }
      for (const bName of AUX_BODY_BONES) {
        const d = quatAngleDeg(prev[bName], qSnap[bName]);
        if (d > auxPeakDeg) {
          auxPeakDeg = d;
          auxBone = bName;
        }
      }

      // Wrist displacement relative to shoulder width (canonical 350 units)
      let leftWristDispSw = 0;
      let rightWristDispSw = 0;
      const pf = frames[i - 1];
      if (pf.leftHand && f.leftHand) {
        leftWristDispSw =
          Math.hypot(
            f.leftHand[0][0] - pf.leftHand[0][0],
            f.leftHand[0][1] - pf.leftHand[0][1],
            f.leftHand[0][2] - pf.leftHand[0][2],
          ) / 350;
      }
      if (pf.rightHand && f.rightHand) {
        rightWristDispSw =
          Math.hypot(
            f.rightHand[0][0] - pf.rightHand[0][0],
            f.rightHand[0][1] - pf.rightHand[0][1],
            f.rightHand[0][2] - pf.rightHand[0][2],
          ) / 350;
      }

      stepDetails.push({
        frame1: i + 1,
        t: f.t,
        core6PeakDeg,
        core6Bone,
        fingerPeakDeg,
        fingerBone,
        auxPeakDeg,
        auxBone,
        leftPresent: Boolean(f.leftHand),
        rightPresent: Boolean(f.rightHand),
        posePresent: Boolean(f.pose),
        leftDropout,
        rightDropout,
        leftWristDispSw: Number(leftWristDispSw.toFixed(4)),
        rightWristDispSw: Number(rightWristDispSw.toFixed(4)),
        clamped: rep.uncertain,
        maxClampDeg: rep.maxClampDeg,
        reasons: rep.reasons,
      });
    }
  }

  let peakCore6 = { core6PeakDeg: 0, frame1: 1, t: 0, core6Bone: "" };
  let peakFinger = { fingerPeakDeg: 0, frame1: 1, t: 0, fingerBone: "" };
  let peakAux = { auxPeakDeg: 0, frame1: 1, t: 0, auxBone: "" };
  for (const s of stepDetails) {
    if (s.core6PeakDeg > peakCore6.core6PeakDeg) peakCore6 = s;
    if (s.fingerPeakDeg > peakFinger.fingerPeakDeg) peakFinger = s;
    if (s.auxPeakDeg > peakAux.auxPeakDeg) peakAux = s;
  }

  // Loop boundary (N-1 -> 0) measured separately
  let loopCore6Deg = 0;
  let loopCore6Bone = "";
  if (seqPoses.length > 1) {
    const first = seqPoses[0];
    const last = seqPoses[seqPoses.length - 1];
    for (const bName of CORE_6_BONES) {
      const d = quatAngleDeg(last[bName], first[bName]);
      if (d > loopCore6Deg) {
        loopCore6Deg = d;
        loopCore6Bone = bName;
      }
    }
  }

  // Compare seek vs sequential solve across EVERY frame, midpoint, and peak frame
  // In --repaired mode, test deterministic precomputed pose clip (what /lab/sign-library actually plays!)
  const seekRoot = buildHabiSkeletonFromGlb(glbBytes);
  const seekBones = verifyAndMapBones(seekRoot);
  const seekRet = new SchoolboyRetargeter(seekRoot);
  const baked = options.repaired
    ? buildPrecomputedPoseClip(clip, cloneSkeletonHierarchy(seekRoot), {
        cacheKey: `diag:${entry.id}`,
        createRetargeter: (r) => new SchoolboyRetargeter(r),
      })
    : null;

  let maxSeekDiffAllDeg = 0;
  let maxSeekDiffAllFrame1 = 1;
  let maxSeekDiffAllBone = "";
  let framesOver01Deg = 0;
  let midpointSeekDiffDeg = 0;
  let peakFrameSeekDiffDeg = 0;
  const midIdx = Math.floor(frames.length / 2);
  const peakIdx = Math.max(0, peakCore6.frame1 - 1);

  for (let i = 0; i < frames.length; i++) {
    if (baked) {
      applyPrecomputedPoseAtTime(baked, seekRoot, baked.frameStarts[i], {
        loop: false,
        interpolate: false,
      });
    } else {
      seekRet.reset();
      seekRet.applyFrame(frames[i], mirrored);
    }
    const directQ = snapshotQuats(seekBones);
    const seqQ = seqPoses[i];
    let frameMax = 0;
    let frameBone = "";
    for (const bName of ALL_EXPECTED_BONES) {
      const d = quatAngleDeg(seqQ[bName], directQ[bName]);
      if (d > frameMax) {
        frameMax = d;
        frameBone = bName;
      }
    }
    if (frameMax > 0.1) framesOver01Deg++;
    if (frameMax > maxSeekDiffAllDeg) {
      maxSeekDiffAllDeg = frameMax;
      maxSeekDiffAllFrame1 = i + 1;
      maxSeekDiffAllBone = frameBone;
    }
    if (i === midIdx) midpointSeekDiffDeg = frameMax;
    if (i === peakIdx) peakFrameSeekDiffDeg = frameMax;
  }

  return {
    id: entry.id,
    sourceDataset: entry.sourceDataset,
    sourceLabel: entry.sourceLabel,
    selectedSample: entry.selectedSample,
    outputLocation: entry.outputLocation,
    qaClassification: entry.qaClassification,
    frameCount: frames.length,
    fps: clip.fps || 24,
    mirrored,
    nonFiniteCount,
    core6PeakDeg: Number(peakCore6.core6PeakDeg.toFixed(2)),
    core6PeakFrame1: peakCore6.frame1,
    core6PeakTimeSec: peakCore6.t,
    core6PeakBone: peakCore6.core6Bone.replace("mixamorig:", ""),
    fingerPeakDeg: Number(peakFinger.fingerPeakDeg.toFixed(2)),
    fingerPeakFrame1: peakFinger.frame1,
    fingerPeakBone: peakFinger.fingerBone.replace("mixamorig:", ""),
    auxPeakDeg: Number(peakAux.auxPeakDeg.toFixed(2)),
    auxPeakFrame1: peakAux.frame1,
    auxPeakBone: peakAux.auxBone.replace("mixamorig:", ""),
    loopBoundaryCore6Deg: Number(loopCore6Deg.toFixed(2)),
    loopBoundaryBone: loopCore6Bone.replace("mixamorig:", ""),
    repairEvents: repairResult ? repairResult.report.events : [],
    seekComparison: {
      maxSeekDiffAllDeg: Number(maxSeekDiffAllDeg.toFixed(2)),
      maxSeekDiffAllFrame1,
      maxSeekDiffAllBone: maxSeekDiffAllBone.replace("mixamorig:", ""),
      framesOver01Deg,
      midpointSeekDiffDeg: Number(midpointSeekDiffDeg.toFixed(2)),
      peakFrameSeekDiffDeg: Number(peakFrameSeekDiffDeg.toFixed(2)),
    },
    stepsOver45Deg: stepDetails
      .filter((s) => s.core6PeakDeg >= 45)
      .map((s) => ({
        frame1: s.frame1,
        t: s.t,
        deg: Number(s.core6PeakDeg.toFixed(2)),
        bone: s.core6Bone.replace("mixamorig:", ""),
        leftPresent: s.leftPresent,
        rightPresent: s.rightPresent,
        leftDropout: s.leftDropout,
        rightDropout: s.rightDropout,
        reasons: s.reasons,
      })),
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--rig-v2") && (!args.includes("--out") || args.includes("--freeze-baseline"))) throw new Error("Use --out for a separate v2 report without freezing the baseline.");
  const freeze = args.includes("--freeze-baseline");
  const repaired = args.includes("--repaired");
  const outIdx = args.indexOf("--out");
  const outPath =
    outIdx >= 0 && args[outIdx + 1]
      ? path.resolve(args[outIdx + 1])
      : path.join(libDir, "baseline-motion-report.json");
  const filterIdx = args.indexOf("--filter");
  const filterSet =
    filterIdx >= 0 && args[filterIdx + 1]
      ? new Set(args[filterIdx + 1].split(",").map((s) => s.trim().toUpperCase()))
      : null;

  const glbBytes = fs.readFileSync(glbPath);
  const manifest = JSON.parse(fs.readFileSync(path.join(libDir, "manifest.json"), "utf8"));

  if (freeze) {
    const snapPath = path.join(libDir, "baseline-snapshot.json");
    if (fs.existsSync(snapPath)) {
      console.log("Baseline snapshot already exists (preserving):", snapPath);
    } else {
      const snapshot = {
        frozenAt: new Date().toISOString(),
        entries: manifest.entries.map((e) => {
          const clipAbs = path.join(libDir, e.outputLocation);
          const bytes = fs.readFileSync(clipAbs);
          const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
          const clip = readMotionClip(clipAbs);
          return {
            id: e.id,
            sourceDataset: e.sourceDataset,
            sourceLabel: e.sourceLabel,
            selectedSample: e.selectedSample,
            outputLocation: e.outputLocation,
            sha256,
            frameCount: clip.frames.length,
            fps: clip.fps || 24,
            mirrored: Boolean(clip.mirrored),
            qaClassification: e.qaClassification,
            score: e.animationQuality?.score ?? null,
          };
        }),
      };
      fs.writeFileSync(snapPath, JSON.stringify(snapshot, null, 2), "utf8");
      console.log("Froze baseline snapshot:", snapPath, `(${snapshot.entries.length} entries)`);
    }
  }

  const results = [];
  for (const entry of manifest.entries) {
    if (filterSet && !filterSet.has(entry.sourceLabel.toUpperCase())) continue;
    const clipAbs = path.join(libDir, entry.outputLocation);
    const clip = readMotionClip(clipAbs);
    results.push(diagnoseClip(entry, clip, glbBytes, { repaired }));
  }

  const core6Ge60 = results.filter((r) => Math.round(r.core6PeakDeg) >= 60);
  const core6Ge60Ready = core6Ge60.filter((r) => r.qaClassification === "Ready for visual review");
  const seekDiffSampleGe45 = results.filter(
    (r) =>
      Math.round(Math.max(r.seekComparison.midpointSeekDiffDeg, r.seekComparison.peakFrameSeekDiffDeg)) >=
      45,
  );
  const seekDiffAllGt01 = results.filter((r) => r.seekComparison.framesOver01Deg > 0);

  const summary = {
    generatedAt: new Date().toISOString(),
    totalExamined: results.length,
    nonFiniteTotal: results.reduce((a, r) => a + r.nonFiniteCount, 0),
    core6PeakGe60Count: core6Ge60.length,
    core6PeakGe60ReadyCount: core6Ge60Ready.length,
    seekSampleDiscrepancyGe45Count: seekDiffSampleGe45.length,
    seekAllFramesDiscrepancyGt01Count: seekDiffAllGt01.length,
  };

  fs.writeFileSync(outPath, JSON.stringify({ summary, results }, null, 2), "utf8");
  console.log("SUMMARY:", JSON.stringify(summary));
  console.log("\n=== NOMINATED CLIPS ===");
  for (const r of results.filter((x) => NOMINATED_LABELS.has(x.sourceLabel))) {
    console.log(
      `${r.sourceDataset.padEnd(17)} ${r.sourceLabel.padEnd(10)} | f${String(r.core6PeakFrame1).padStart(2)} ${r.core6PeakBone.padEnd(13)} ${String(r.core6PeakDeg).padStart(6)}deg | finger=${String(r.fingerPeakDeg).padStart(5)}deg | seekMax=${String(r.seekComparison.maxSeekDiffAllDeg).padStart(6)}deg (mid/pk=${Math.max(r.seekComparison.midpointSeekDiffDeg, r.seekComparison.peakFrameSeekDiffDeg).toFixed(1)}) | loop=${r.loopBoundaryCore6Deg}deg | qa=${r.qaClassification}`,
    );
  }
  console.log("\n=== ALL CLIPS WITH CORE6 PEAK >= 60 DEG ===");
  for (const r of [...core6Ge60].sort((a, b) => b.core6PeakDeg - a.core6PeakDeg)) {
    console.log(
      `${r.id.padEnd(26)} | f${String(r.core6PeakFrame1).padStart(2)} ${r.core6PeakBone.padEnd(13)} ${String(r.core6PeakDeg).padStart(6)}deg | ${r.qaClassification}`,
    );
  }
}

main();
