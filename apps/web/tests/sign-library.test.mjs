import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as THREE from "three";
import { HandIdentityTracker } from "../lib/motion/handTracker.ts";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { evaluateClipAgainstHabi } from "../lib/motion/qaBenchmark.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";
import {
  loadManifestWithNotes,
  readSafeClipFromLibrary,
  saveReviewNote,
} from "../lib/signLibrary.ts";
import {
  AMBIGUOUS_MAPPING_EXCLUSIONS,
  PREPARED_DICTIONARY_MAPPINGS,
} from "../lib/habiMappings.ts";

const glbBytes = fs.readFileSync(new URL("../public/lab/UGNAI-Habi.glb", import.meta.url));
const makeSkeleton = () => buildHabiSkeletonFromGlb(glbBytes);
const makeRetargeter = (root) => new SchoolboyRetargeter(root);

function makeCanonicalClip(frameCount = 30, options = {}) {
  const fps = 24;
  const frames = [];
  for (let i = 0; i < frameCount; i++) {
    const waveX = options.static ? 0 : Math.sin(i * 0.35) * 60;
    const pose = Array.from({ length: 17 }, () => [0, -100, 0]);
    pose[0] = [0, -120, 260];
    pose[7] = [95, -80, 260];
    pose[8] = [-95, -80, 260];
    pose[11] = [175, 0, 60];
    pose[12] = [-175, 0, 60];
    pose[13] = [210, -150, -60];
    pose[14] = [-210, -150, -60];
    pose[15] = [190 + waveX, -280, 120];
    pose[16] = [-190, -150, -180];

    const wx = 190 + waveX;
    const lh = Array.from({ length: 21 }, (_, k) => {
      if (k === 0) return [wx, -310, 120];
      const finger = Math.floor((k - 1) / 4);
      const seg = ((k - 1) % 4) + 1;
      return [wx + (finger - 2) * 18, -310, 120 + seg * 25];
    });
    if (options.nanFrame === i) {
      lh[5] = [Number.NaN, -310, 145];
    }
    frames.push({
      t: Number((i / fps).toFixed(5)),
      pose,
      leftHand: lh,
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
    });
  }
  return {
    version: "ugnai-motion-v1",
    fps,
    mirrored: false,
    source: "upload",
    frames,
    summary: {
      frameCount,
      leftTrackedFrames: frameCount,
      rightTrackedFrames: 0,
      poseTrackedFrames: frameCount,
      faceTrackedFrames: 0,
    },
  };
}

test("evaluateClipAgainstHabi classifies clean waving clip as Ready for visual review", () => {
  const clip = makeCanonicalClip(32);
  const report = evaluateClipAgainstHabi(clip, makeSkeleton, makeRetargeter);
  assert.equal(report.classification, "Ready for visual review");
  assert.equal(report.retargetSuccess, true);
  assert.equal(report.nonFiniteMatrixCount, 0);
  assert.equal(report.hasMovement, true);
  assert.ok(report.score >= 85);
});

test("evaluateClipAgainstHabi detects NaN landmarks as Tracking failed and static clip as Insufficient source information", () => {
  const nanClip = makeCanonicalClip(28, { nanFrame: 12 });
  const nanReport = evaluateClipAgainstHabi(nanClip, makeSkeleton, makeRetargeter);
  assert.equal(nanReport.classification, "Tracking failed");
  assert.ok(nanReport.nonFiniteLandmarkCount > 0);
  assert.equal(nanReport.nonFiniteMatrixCount, 0);

  const staticClip = makeCanonicalClip(28, { static: true });
  const staticReport = evaluateClipAgainstHabi(staticClip, makeSkeleton, makeRetargeter);
  assert.equal(staticReport.classification, "Insufficient source information");
  assert.equal(staticReport.hasMovement, false);
});

test("HandIdentityTracker prevents entering low-visibility Right hand from snapping to Left", () => {
  const tracker = new HandIdentityTracker();
  const pose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pose[11] = [0.65, 0.5, 0];
  pose[12] = [0.35, 0.5, 0];
  pose[15] = [0.74, 0.82, 0]; // resting Left wrist
  pose[16] = [0.30, 0.80, 0]; // entering Right wrist
  const vis = Array.from({ length: 17 }, () => 0.9);
  vis[16] = 0.2; // low visibility on entering Right wrist

  const cand = {
    pts: Array.from({ length: 21 }, (_, k) => [0.31, 0.80 - k * 0.004, 0]),
    score: 0.94,
    rawLabel: "Left", // misclassified by MediaPipe at entry
  };
  const assigned = tracker.assign([cand], pose, vis, 360 / 640, 0.1, false);
  assert.equal(assigned.leftHand, null, "Right hand near pose[16] must not be assigned to leftHand");
  assert.ok(assigned.rightHand, "Entering hand near pose[16] should assign to rightHand");
});

test("SchoolboyRetargeter handles tightly curled fist without wrapping DIP past 180 deg to -5 deg", () => {
  const root = makeSkeleton();
  const rig = new SchoolboyRetargeter(root);
  const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
  pose[11] = [175, 0, 60];
  pose[12] = [-175, 0, 60];
  pose[15] = [180, -320, 80];
  pose[16] = [-180, -320, 80];

  // Construct curled Left middle finger where cumulative curl exceeds 180 deg
  const h = Array.from({ length: 21 }, () => [180, -320, 80]);
  h[5] = [150, -320, 160];
  h[9] = [180, -320, 166];
  h[13] = [205, -320, 162];
  h[17] = [225, -320, 152];
  // Middle proximal flexed +65 deg forward (-Y), PIP flexed +110 deg (pointing down -Z), DIP curled +40 deg inward (+Y)
  h[10] = [180, -356, 182];
  h[11] = [180, -358, 155];
  h[12] = [180, -340, 145];

  for (let i = 0; i < 10; i++) {
    rig.applyFrame({
      t: i / 24,
      pose,
      leftHand: h,
      rightHand: null,
      face: null,
      confidence: { pose: 0.95, left: 0.95, right: 0, face: 0 },
    });
  }
  root.updateMatrixWorld(true);
  const pos = (s) => {
    const v = new THREE.Vector3();
    root.getObjectByName(`mixamorig:Left${s}`).getWorldPosition(v);
    return v;
  };
  const s2 = pos("HandMiddle3").sub(pos("HandMiddle2")).normalize();
  const s3 = pos("HandMiddle4").sub(pos("HandMiddle3")).normalize();
  const dipAngleDeg = (Math.acos(Math.max(-1, Math.min(1, s2.dot(s3)))) * 180) / Math.PI;
  assert.ok(dipAngleDeg > 20, `Tightly curled DIP snapped straight (${dipAngleDeg.toFixed(1)}°)`);
});

test("readSafeClipFromLibrary blocks path traversal and loads valid MotionClip JSON", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-lib-test-"));
  try {
    const sub = path.join(tmpDir, "fsl-105");
    fs.mkdirSync(sub, { recursive: true });
    const clip = makeCanonicalClip(5);
    fs.writeFileSync(path.join(sub, "3__0.json"), JSON.stringify(clip), "utf8");

    assert.equal(readSafeClipFromLibrary(tmpDir, "../../etc/passwd"), null);
    assert.equal(readSafeClipFromLibrary(tmpDir, "../outside.json"), null);
    const loaded = readSafeClipFromLibrary(tmpDir, "fsl-105/3__0.json");
    assert.ok(loaded);
    assert.equal(loaded.frames.length, 5);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PREPARED_DICTIONARY_MAPPINGS keeps all tracks private, distinct, and free of ambiguous merges", () => {
  const entries = Object.values(PREPARED_DICTIONARY_MAPPINGS);
  assert.equal(entries.length, 15);
  for (const entry of entries) {
    assert.ok(entry.candidateTracks.length >= 1);
    for (const track of entry.candidateTracks) {
      assert.equal(track.publicEnabled, false);
      assert.equal(track.license, "CC BY 4.0");
    }
  }
  // hello and thanks retain both datasets distinctly without merging
  assert.equal(PREPARED_DICTIONARY_MAPPINGS.hello.candidateTracks.length, 2);
  assert.equal(PREPARED_DICTIONARY_MAPPINGS["you-are-welcome"].candidateTracks.length, 1);
  assert.ok(AMBIGUOUS_MAPPING_EXCLUSIONS["fsl-105:83"]);
  assert.ok(AMBIGUOUS_MAPPING_EXCLUSIONS["transactional-fsl:WELCOME"]);
});

test("saveReviewNote stores independent per-candidate notes, flags, and reversible proposed preference", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-notes-test-"));
  try {
    fs.writeFileSync(
      path.join(tmpDir, "manifest.json"),
      JSON.stringify({
        summary: { total: 1 },
        entries: [
          {
            id: "transactional-fsl:CARD",
            sourceDataset: "transactional-fsl",
            sourceLabel: "CARD",
            normalizedLabel: "card",
            category: "Transactions",
            overlappingDatasets: [],
            candidateCount: 2,
            selectedSample: "CARD/CARD_43.npy",
            outputLocation: "transactional-fsl/CARD/CARD_43.json",
            alternateSamples: [
              {
                sample: "CARD/CARD_37.npy",
                outputLocation: "transactional-fsl/CARD/CARD_37.json",
                qaClassification: "Ready for visual review",
                score: 88,
                fileSizeBytes: 12000,
              },
            ],
            conversionStatus: "converted",
            trackingQuality: null,
            animationQuality: null,
            qaClassification: "Needs adjustment",
            manualReviewStatus: "unreviewed",
            manualReviewNotes: "",
            failureReason: null,
          },
        ],
      }),
      "utf8",
    );

    // Save primary note
    saveReviewNote(tmpDir, "transactional-fsl:CARD", "needs_adjustment", "PIP curl ambiguity at f31", {
      candidatePath: "transactional-fsl/CARD/CARD_43.json",
      flags: ["handshape"],
      isPrimaryCandidate: true,
    });
    // Save independent alternate note + reversible proposed preference
    saveReviewNote(tmpDir, "transactional-fsl:CARD", "fidelity_ready", "Cleaner handshape on alt", {
      candidatePath: "transactional-fsl/CARD/CARD_37.json",
      flags: ["variant_check"],
      isPrimaryCandidate: false,
      proposedPreferredPath: "transactional-fsl/CARD/CARD_37.json",
    });

    const loaded = loadManifestWithNotes(tmpDir);
    const card = loaded.entries[0];
    // Original selection preserved untouched
    assert.equal(card.selectedSample, "CARD/CARD_43.npy");
    assert.equal(card.outputLocation, "transactional-fsl/CARD/CARD_43.json");
    // Top-level primary note preserved
    assert.equal(card.manualReviewStatus, "needs_adjustment");
    assert.equal(card.manualReviewNotes, "PIP curl ambiguity at f31");
    // Proposed preference recorded
    assert.equal(card.proposedPreferredPath, "transactional-fsl/CARD/CARD_37.json");
    // Both candidate notes preserved independently
    assert.deepEqual(card.candidateNotes["transactional-fsl/CARD/CARD_43.json"].flags, ["handshape"]);
    assert.equal(card.candidateNotes["transactional-fsl/CARD/CARD_37.json"].notes, "Cleaner handshape on alt");
    assert.deepEqual(card.candidateNotes["transactional-fsl/CARD/CARD_37.json"].flags, ["variant_check"]);

    // Reversible clear of proposed preference
    saveReviewNote(tmpDir, "transactional-fsl:CARD", "fidelity_ready", "Cleaner handshape on alt", {
      candidatePath: "transactional-fsl/CARD/CARD_37.json",
      flags: ["variant_check"],
      isPrimaryCandidate: false,
      proposedPreferredPath: null,
    });
    assert.equal(loadManifestWithNotes(tmpDir).entries[0].proposedPreferredPath, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
