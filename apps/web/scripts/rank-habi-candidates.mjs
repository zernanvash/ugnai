/**
 * Read-only alternative candidate ranker for the private Habi FSL library.
 * Evaluates primary and alternate converted clips using:
 *   - tracking coverage & max dropout gaps
 *   - repaired core6 & finger angular stability
 *   - calibrated body-proxy contact & penetration audit
 *   - auto-framing legibility on desktop & 320px phone
 *   - source fidelity (excludes any test-split sample path)
 *
 * NEVER modifies manifest.json or silently substitutes selections.
 * Outputs a private human-review shortlist to .cache/neon-candidate-ranking.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditCameraFraming,
  computeAutoFrontCamera,
  measureBakedClipFramingBounds,
} from "../lib/motion/cameraFraming.ts";
import { auditClipContacts } from "../lib/motion/contactAudit.ts";
import {
  buildPrecomputedPoseClip,
  cloneSkeletonHierarchy,
} from "../lib/motion/deterministicPoseClip.ts";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { repairMotionClip } from "../lib/motion/repairMotionClip.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const libDir = path.join(repoRoot, "research", "experiments", "habi-library");
const glbPath = path.join(repoRoot, "apps", "web", "public", "lab", "UGNAI-Habi.glb");
const outPath = path.join(repoRoot, ".cache", "neon-candidate-ranking.json");

const CORE_6 = new Set([
  "mixamorig:LeftArm",
  "mixamorig:LeftForeArm",
  "mixamorig:LeftHand",
  "mixamorig:RightArm",
  "mixamorig:RightForeArm",
  "mixamorig:RightHand",
]);

function quatAngleDeg(ax, ay, az, aw, bx, by, bz, bw) {
  const dot = Math.min(1, Math.max(0, Math.abs(ax * bx + ay * by + az * bz + aw * bw)));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

function isTestSplitSample(sampleName, outputLocation) {
  const s = `${sampleName || ""} ${outputLocation || ""}`.toLowerCase();
  return /(^|[\\/_\-.])test([\\/_\-.]|$)/.test(s);
}

function evaluateCandidate(clipPath, sampleName, baseRoot) {
  const abs = path.join(libDir, clipPath);
  if (!fs.existsSync(abs)) return null;
  if (isTestSplitSample(sampleName, clipPath)) {
    return { sample: sampleName, outputLocation: clipPath, excludedReason: "test_split" };
  }
  const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
  const frames = raw.frames || [];
  if (frames.length === 0) return null;

  // Tracking coverage & max hand gap
  let poseTracked = 0;
  let leftTracked = 0;
  let rightTracked = 0;
  let maxGap = 0;
  for (const key of ["leftHand", "rightHand"]) {
    let seen = false;
    let curGap = 0;
    for (const f of frames) {
      if (f[key]) {
        seen = true;
        if (curGap > maxGap) maxGap = curGap;
        curGap = 0;
      } else if (seen) {
        curGap++;
      }
    }
  }
  for (const f of frames) {
    if (f.pose) poseTracked++;
    if (f.leftHand) leftTracked++;
    if (f.rightHand) rightTracked++;
  }
  const activeHandRatio = Math.max(leftTracked, rightTracked) / frames.length;

  const { clip, report: repairReport } = repairMotionClip(raw);
  const baked = buildPrecomputedPoseClip(clip, cloneSkeletonHierarchy(baseRoot), {
    cacheKey: clipPath,
    createRetargeter: (r) => new SchoolboyRetargeter(r),
  });

  // Measure core6 and finger peak angular steps
  const boneCount = baked.boneNames.length;
  let core6PeakDeg = 0;
  let fingerPeakDeg = 0;
  let fingerStepsGe60 = 0;
  for (let i = 1; i < baked.frameCount; i++) {
    const prevBase = (i - 1) * boneCount * 4;
    const curBase = i * boneCount * 4;
    for (let b = 0; b < boneCount; b++) {
      const name = baked.boneNames[b];
      const d = quatAngleDeg(
        baked.quaternions[prevBase + b * 4],
        baked.quaternions[prevBase + b * 4 + 1],
        baked.quaternions[prevBase + b * 4 + 2],
        baked.quaternions[prevBase + b * 4 + 3],
        baked.quaternions[curBase + b * 4],
        baked.quaternions[curBase + b * 4 + 1],
        baked.quaternions[curBase + b * 4 + 2],
        baked.quaternions[curBase + b * 4 + 3],
      );
      if (CORE_6.has(name)) {
        if (d > core6PeakDeg) core6PeakDeg = d;
      } else if (
        name.includes("Thumb") ||
        name.includes("Index") ||
        name.includes("Middle") ||
        name.includes("Ring") ||
        name.includes("Pinky")
      ) {
        if (d > fingerPeakDeg) fingerPeakDeg = d;
        if (d >= 60) fingerStepsGe60++;
      }
    }
  }

  const contact = auditClipContacts(baked, cloneSkeletonHierarchy(baseRoot));
  const bounds = measureBakedClipFramingBounds(baked, cloneSkeletonHierarchy(baseRoot));
  const phoneCam = computeAutoFrontCamera(bounds, 256, 300);
  const phoneAudit = auditCameraFraming(bounds, phoneCam, 256, 300);

  // Composite technical score (0..100). Technical score NEVER grants linguistic validation.
  let score = 100;
  score -= Math.min(25, Math.max(0, core6PeakDeg - 30) * 0.7);
  score -= Math.min(25, Math.max(0, fingerPeakDeg - 35) * 0.45);
  score -= Math.min(12, fingerStepsGe60 * 2.5);
  score -= Math.min(18, maxGap * 1.4);
  score -= contact.clearPenetrationCount * 14;
  score -= Math.min(6, contact.uncertainContactCount * 2);
  score -= Math.min(10, repairReport.events.length * 2);
  score -= activeHandRatio < 0.4 ? (0.4 - activeHandRatio) * 30 : 0;
  score -= phoneAudit.croppedFrames.length * 5;
  score = Math.max(0, Math.min(100, Number(score.toFixed(1))));

  return {
    sample: sampleName,
    outputLocation: clipPath,
    frameCount: frames.length,
    activeHandRatio: Number(activeHandRatio.toFixed(3)),
    maxGapFrames: maxGap,
    repairEvents: repairReport.events.length,
    core6PeakDeg: Number(core6PeakDeg.toFixed(2)),
    fingerPeakDeg: Number(fingerPeakDeg.toFixed(2)),
    fingerStepsGe60,
    clearPenetrations: contact.clearPenetrationCount,
    uncertainContacts: contact.uncertainContactCount,
    phoneBodyFrac: phoneAudit.bodyHeightFraction,
    compositeScore: score,
  };
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(libDir, "manifest.json"), "utf8"));
  const baseRoot = buildHabiSkeletonFromGlb(fs.readFileSync(glbPath));

  const rankings = [];
  const shortlist = [];
  let totalEvaluated = 0;
  let excludedTestSplit = 0;

  for (const entry of manifest.entries) {
    const candidates = [];
    if (entry.outputLocation) {
      const r = evaluateCandidate(entry.outputLocation, entry.selectedSample || "primary", baseRoot);
      if (r) {
        if (r.excludedReason) excludedTestSplit++;
        else {
          candidates.push({ ...r, isPrimary: true });
          totalEvaluated++;
        }
      }
    }
    for (const alt of entry.alternateSamples || []) {
      const r = evaluateCandidate(alt.outputLocation, alt.sample, baseRoot);
      if (r) {
        if (r.excludedReason) excludedTestSplit++;
        else {
          candidates.push({ ...r, isPrimary: false });
          totalEvaluated++;
        }
      }
    }
    candidates.sort((a, b) => b.compositeScore - a.compositeScore);
    const primary = candidates.find((c) => c.isPrimary) || null;
    const best = candidates[0] || null;
    const delta = primary && best ? Number((best.compositeScore - primary.compositeScore).toFixed(1)) : 0;

    const record = {
      id: entry.id,
      sourceDataset: entry.sourceDataset,
      sourceLabel: entry.sourceLabel,
      qaClassification: entry.qaClassification,
      primarySample: primary?.sample ?? entry.selectedSample,
      primaryScore: primary?.compositeScore ?? null,
      topCandidateSample: best?.sample ?? null,
      topCandidatePath: best?.outputLocation ?? null,
      topCandidateScore: best?.compositeScore ?? null,
      scoreGain: delta,
      candidates,
    };
    rankings.push(record);

    if (
      primary &&
      best &&
      !best.isPrimary &&
      (delta >= 8 || (primary.fingerPeakDeg >= 60 && best.fingerPeakDeg < 45 && delta >= 4))
    ) {
      shortlist.push({
        id: entry.id,
        sourceDataset: entry.sourceDataset,
        sourceLabel: entry.sourceLabel,
        qaClassification: entry.qaClassification,
        primary: {
          sample: primary.sample,
          score: primary.compositeScore,
          core6: primary.core6PeakDeg,
          finger: primary.fingerPeakDeg,
          gap: primary.maxGapFrames,
        },
        recommended: {
          sample: best.sample,
          path: best.outputLocation,
          score: best.compositeScore,
          core6: best.core6PeakDeg,
          finger: best.fingerPeakDeg,
          gap: best.maxGapFrames,
        },
        scoreGain: delta,
        reviewNote: "Human fidelity and Deaf FSL variant review required before changing selection.",
      });
    }
  }

  shortlist.sort((a, b) => b.scoreGain - a.scoreGain);
  const summary = {
    generatedAt: new Date().toISOString(),
    totalEntries: manifest.entries.length,
    totalCandidatesEvaluated: totalEvaluated,
    excludedTestSplit,
    shortlistCount: shortlist.length,
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ summary, shortlist, rankings }, null, 2), "utf8");
  console.log("RANKING SUMMARY:", JSON.stringify(summary));
  console.log("\n=== TOP 15 HUMAN-REVIEW CANDIDATE SHORTLIST ===");
  for (const s of shortlist.slice(0, 15)) {
    console.log(
      `${s.id.padEnd(26)} ${s.sourceLabel.padEnd(16)} | primary ${s.primary.sample.padEnd(20)} (${s.primary.score}, c6=${s.primary.core6}, f=${s.primary.finger}) -> alt ${s.recommended.sample.padEnd(20)} (${s.recommended.score}, c6=${s.recommended.core6}, f=${s.recommended.finger}) [+${s.scoreGain}]`,
    );
  }
  const focus = new Set(["CARD", "MEAT", "YES", "TEA", "SEPTEMBER", "HOW_MANY", "MAN", "COIN", "MARCH", "KNOW"]);
  console.log("\n=== NOMINATED REGRESSION SIGNS CANDIDATE COMPARISON ===");
  for (const r of rankings.filter((x) => focus.has(x.sourceLabel.toUpperCase()))) {
    console.log(
      `${r.id.padEnd(26)} ${r.sourceLabel.padEnd(12)} | primary=${r.primarySample} (${r.primaryScore}) | top=${r.topCandidateSample} (${r.topCandidateScore}, gain=+${r.scoreGain})`,
    );
  }
}

main();
