/**
 * Phase 4 Automated Quality Assurance Benchmark for Habi sign library.
 *
 * Evaluates every converted MotionClip (and Codex's 23 prepared Transactional tracks)
 * through SchoolboyRetargeter + buildHabiSkeletonFromGlb, ranks candidate samples per label,
 * classifies each entry, and updates research/experiments/habi-library/manifest.json + qa-report.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { evaluateClipAgainstHabi } from "../lib/motion/qaBenchmark.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const libDir = path.join(repoRoot, "research", "experiments", "habi-library");
const glbPath = path.join(repoRoot, "apps", "web", "public", "lab", "UGNAI-Habi.glb");

const glbBytes = fs.readFileSync(glbPath);
const makeSkeleton = () => buildHabiSkeletonFromGlb(glbBytes);
const makeRetargeter = (root) => new SchoolboyRetargeter(root);

function toMotionClipFromCodexTrack(raw) {
  const fps = 24;
  const poseArr = Array.isArray(raw.pose) ? raw.pose : [];
  const frames = poseArr.map((pose, i) => ({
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
  return {
    version: "ugnai-motion-v1",
    fps,
    mirrored: false,
    source: "upload",
    frames,
    summary: {
      frameCount: frames.length,
      leftTrackedFrames: frames.filter((f) => f.leftHand).length,
      rightTrackedFrames: frames.filter((f) => f.rightHand).length,
      poseTrackedFrames: frames.filter((f) => f.pose).length,
      faceTrackedFrames: 0,
    },
  };
}

function summarizeReport(report, fileSizeBytes) {
  return {
    classification: report.classification,
    score: report.score,
    fileSizeBytes,
    frameCount: report.frameCount,
    fps: report.fps,
    durationSec: report.durationSec,
    poseTrackedRatio: report.poseTrackedRatio,
    leftTrackedRatio: report.leftTrackedRatio,
    rightTrackedRatio: report.rightTrackedRatio,
    faceTrackedRatio: report.faceTrackedRatio,
    maxGapFrames: report.maxGapFrames,
    leftRightSwapFrames: report.leftRightSwapFrames,
    maxWristJumpCm: report.maxWristJumpCm,
    wristJitterRmsCm: report.wristJitterRmsCm,
    wristPathLengthCm: report.wristPathLengthCm,
    fingerCurlRangeDeg: report.fingerCurlRangeDeg,
    maxClampDeg: report.maxClampDeg,
    clampedFrames: report.clampedFrames,
    maxArmExtensionPct: report.maxArmExtensionPct,
    nonFiniteLandmarkCount: report.nonFiniteLandmarkCount,
    nonFiniteMatrixCount: report.nonFiniteMatrixCount,
    retargetSuccess: report.retargetSuccess,
    issues: report.issues,
  };
}

function main() {
  const manifestPath = path.join(libDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error("Run research/scripts/audit_habi_library.py first.");
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  // 1. Verify all 23 Codex prepared tracks directly
  const codexDir = path.join(libDir, "transactional-fsl");
  const codexVerification = {};
  if (fs.existsSync(codexDir)) {
    for (const file of fs.readdirSync(codexDir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort()) {
      const label = path.basename(file, ".json");
      const fullPath = path.join(codexDir, file);
      const stat = fs.statSync(fullPath);
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      const clip = toMotionClipFromCodexTrack(raw);
      const report = evaluateClipAgainstHabi(clip, makeSkeleton, makeRetargeter);
      codexVerification[label] = summarizeReport(report, stat.size);
    }
  }

  // 2. Evaluate Transactional FSL candidates (transactional-fsl-clips/)
  const txClipsDir = path.join(libDir, "transactional-fsl-clips");
  const txCandidatesByLabel = new Map();
  if (fs.existsSync(txClipsDir)) {
    for (const file of fs.readdirSync(txClipsDir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort()) {
      const sep = file.indexOf("__");
      if (sep < 0) continue;
      const label = file.slice(0, sep);
      const sampleStem = path.basename(file.slice(sep + 2), ".json");
      const fullPath = path.join(txClipsDir, file);
      const stat = fs.statSync(fullPath);
      const clip = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      const report = evaluateClipAgainstHabi(clip, makeSkeleton, makeRetargeter);
      const item = {
        sample: `${label}/${sampleStem}.npy`,
        relPath: `transactional-fsl-clips/${file}`,
        report,
        summary: summarizeReport(report, stat.size),
      };
      if (!txCandidatesByLabel.has(label)) txCandidatesByLabel.set(label, []);
      txCandidatesByLabel.get(label).push(item);
    }
  }

  // 3. Evaluate FSL-105 extracted clips (fsl-105/)
  const fslDir = path.join(libDir, "fsl-105");
  const fslCandidatesById = new Map();
  if (fs.existsSync(fslDir)) {
    for (const file of fs.readdirSync(fslDir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort()) {
      // Filename pattern: <id>__<sampleIdx>.json or <id>.json
      const base = path.basename(file, ".json");
      const [idPart, samplePart] = base.split("__");
      const fullPath = path.join(fslDir, file);
      const stat = fs.statSync(fullPath);
      const clip = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (!clip || !Array.isArray(clip.frames)) continue;
      const report = evaluateClipAgainstHabi(clip, makeSkeleton, makeRetargeter);
      const item = {
        sample: clip.sourceSample || (samplePart ? `clips/${idPart}/${samplePart}.MOV` : base),
        relPath: `fsl-105/${file}`,
        report,
        summary: summarizeReport(report, stat.size),
      };
      if (!fslCandidatesById.has(idPart)) fslCandidatesById.set(idPart, []);
      fslCandidatesById.get(idPart).push(item);
    }
  }

  const classRank = {
    "Ready for visual review": 4,
    "Needs adjustment": 3,
    "Insufficient source information": 2,
    "Tracking failed": 1,
    "Blocked": 0,
  };

  let totalBytes = 0;
  let fileCount = 0;
  const countsByClass = {};

  for (const entry of manifest.entries) {
    let candidates = [];
    if (entry.sourceDataset === "transactional-fsl") {
      candidates = txCandidatesByLabel.get(entry.sourceLabel) || [];
    } else if (entry.sourceDataset === "fsl-105") {
      candidates = fslCandidatesById.get(String(entry.sourceId)) || [];
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const cr = (classRank[b.report.classification] ?? 0) - (classRank[a.report.classification] ?? 0);
        if (cr !== 0) return cr;
        return b.report.score - a.report.score;
      });
      const best = candidates[0];
      entry.selectedSample = best.sample;
      entry.outputLocation = best.relPath;
      entry.alternateSamples = candidates.slice(1).map((c) => ({
        sample: c.sample,
        outputLocation: c.relPath,
        qaClassification: c.report.classification,
        score: c.report.score,
        fileSizeBytes: c.summary.fileSizeBytes,
      }));
      entry.conversionStatus = best.report.retargetSuccess ? "retargeted" : "failed";
      entry.qaClassification = best.report.classification;
      entry.trackingQuality = {
        score: best.report.score,
        poseTrackedRatio: best.report.poseTrackedRatio,
        leftTrackedRatio: best.report.leftTrackedRatio,
        rightTrackedRatio: best.report.rightTrackedRatio,
        faceTrackedRatio: best.report.faceTrackedRatio,
        maxGapFrames: best.report.maxGapFrames,
        leftRightSwapFrames: best.report.leftRightSwapFrames,
      };
      entry.animationQuality = best.summary;
      entry.failureReason =
        best.report.classification === "Ready for visual review"
          ? null
          : best.report.issues.join("; ") || null;

      totalBytes += best.summary.fileSizeBytes;
      fileCount++;
    } else if (entry.conversionStatus === "blocked") {
      entry.qaClassification = "Blocked";
    }

    const cls = entry.qaClassification || "Pending";
    countsByClass[cls] = (countsByClass[cls] || 0) + 1;
  }

  manifest.summary.countsByClassification = countsByClass;
  manifest.summary.averageFileSizeBytes = fileCount > 0 ? Math.round(totalBytes / fileCount) : 0;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  const qaReport = {
    generatedAt: new Date().toISOString(),
    codex23Verification: {
      totalChecked: Object.keys(codexVerification).length,
      allFinite: Object.values(codexVerification).every((r) => r.nonFiniteMatrixCount === 0 && r.retargetSuccess),
      byClass: Object.values(codexVerification).reduce((acc, r) => {
        acc[r.classification] = (acc[r.classification] || 0) + 1;
        return acc;
      }, {}),
      details: codexVerification,
    },
    librarySummary: {
      totalEntries: manifest.entries.length,
      convertedEntries: fileCount,
      averageFileSizeBytes: fileCount > 0 ? Math.round(totalBytes / fileCount) : 0,
      countsByClassification: countsByClass,
    },
  };

  fs.writeFileSync(path.join(libDir, "qa-report.json"), JSON.stringify(qaReport, null, 2), "utf8");
  console.log("Codex 23 verification:", JSON.stringify(qaReport.codex23Verification.byClass), "allFinite=", qaReport.codex23Verification.allFinite);
  console.log("Library summary:", JSON.stringify(qaReport.librarySummary));

  // Print Transactional FSL per-label QA
  for (const entry of manifest.entries.filter((e) => e.sourceDataset === "transactional-fsl")) {
    const q = entry.animationQuality;
    console.log(
      `TX ${entry.sourceLabel.padEnd(12)} | ${(entry.qaClassification || "").padEnd(22)} | score=${String(q?.score ?? 0).padStart(5)} | sample=${entry.selectedSample} | clamp=${q?.maxClampDeg ?? 0}deg | jump=${q?.maxWristJumpCm ?? 0}cm | issues=${(q?.issues || []).join(" ; ")}`,
    );
  }
}

main();
