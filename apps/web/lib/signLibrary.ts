import fs from "node:fs";
import path from "node:path";
import type { MotionClip } from "./motion/types";

export function isLabLibraryEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function resolveHabiLibraryDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "..", "..", "research", "experiments", "habi-library"),
    path.resolve(process.cwd(), "research", "experiments", "habi-library"),
  ];
  return candidates.find((d) => fs.existsSync(d)) ?? null;
}

export type CandidateReviewRecord = {
  status: string;
  notes: string;
  flags: string[];
  updatedAt: string;
};

export type ReviewNoteRecord = {
  manualReviewStatus: string;
  manualReviewNotes: string;
  updatedAt: string;
  proposedPreferredPath?: string | null;
  candidateNotes?: Record<string, CandidateReviewRecord>;
};

export type SignLibraryEntry = {
  id: string;
  sourceDataset: "fsl-105" | "transactional-fsl";
  sourceId?: number | string;
  sourceLabel: string;
  normalizedLabel: string;
  category: string;
  overlappingDatasets: string[];
  dictionaryMapping?: {
    matchedConceptIds: string[];
    status: string;
    english?: string;
    filipino?: string;
    note?: string;
  };
  candidateCount: number;
  selectedSample: string | null;
  alternateSamples: Array<{
    sample: string;
    outputLocation: string;
    qaClassification: string;
    score: number;
    fileSizeBytes: number;
  }>;
  conversionStatus: string;
  trackingQuality: {
    score: number;
    poseTrackedRatio: number;
    leftTrackedRatio: number;
    rightTrackedRatio: number;
    faceTrackedRatio: number;
    maxGapFrames: number;
    leftRightSwapFrames: number;
  } | null;
  animationQuality: {
    classification: string;
    score: number;
    fileSizeBytes: number;
    frameCount: number;
    fps: number;
    durationSec: number;
    maxWristJumpCm: number;
    wristJitterRmsCm: number;
    wristPathLengthCm: number;
    fingerCurlRangeDeg: number;
    maxClampDeg: number;
    clampedFrames: number;
    maxArmExtensionPct: number;
    issues: string[];
  } | null;
  qaClassification: string;
  manualReviewStatus: string;
  manualReviewNotes: string;
  proposedPreferredPath?: string | null;
  candidateNotes?: Record<string, CandidateReviewRecord>;
  failureReason: string | null;
  outputLocation: string | null;
};

export function loadReviewNotes(libDir: string): Record<string, ReviewNoteRecord> {
  const notesPath = path.join(libDir, "review-notes.json");
  if (!fs.existsSync(notesPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(notesPath, "utf8")) as Record<string, ReviewNoteRecord>;
  } catch {
    return {};
  }
}

export function saveReviewNote(
  libDir: string,
  entryId: string,
  manualReviewStatus: string,
  manualReviewNotes: string,
  options?: {
    candidatePath?: string;
    flags?: string[];
    proposedPreferredPath?: string | null;
    isPrimaryCandidate?: boolean;
  },
): ReviewNoteRecord {
  const notesPath = path.join(libDir, "review-notes.json");
  const all = loadReviewNotes(libDir);
  const existing = all[entryId];
  const now = new Date().toISOString();
  const candidateNotes: Record<string, CandidateReviewRecord> = {
    ...(existing?.candidateNotes || {}),
  };

  if (options?.candidatePath) {
    candidateNotes[options.candidatePath] = {
      status: manualReviewStatus,
      notes: manualReviewNotes,
      flags: Array.isArray(options.flags) ? options.flags : [],
      updatedAt: now,
    };
  }

  const updateTopLevel = !options?.candidatePath || options.isPrimaryCandidate !== false;
  const record: ReviewNoteRecord = {
    manualReviewStatus: updateTopLevel
      ? manualReviewStatus
      : existing?.manualReviewStatus ?? "unreviewed",
    manualReviewNotes: updateTopLevel
      ? manualReviewNotes
      : existing?.manualReviewNotes ?? "",
    updatedAt: now,
    proposedPreferredPath:
      options && "proposedPreferredPath" in options
        ? options.proposedPreferredPath ?? null
        : existing?.proposedPreferredPath ?? null,
    candidateNotes,
  };
  all[entryId] = record;
  fs.writeFileSync(notesPath, JSON.stringify(all, null, 2), "utf8");
  return record;
}

export function loadManifestWithNotes(libDir: string): {
  summary: Record<string, unknown>;
  entries: SignLibraryEntry[];
} {
  const manifestPath = path.join(libDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return { summary: {}, entries: [] };
  }
  const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    summary?: Record<string, unknown>;
    entries?: SignLibraryEntry[];
  };
  const notes = loadReviewNotes(libDir);
  const entries = (raw.entries || []).map((e) => {
    const note = notes[e.id];
    // Strip candidateSamples raw paths from client list payload to keep payload lean & private
    const { candidateSamples: _omit, ...rest } = e as SignLibraryEntry & { candidateSamples?: unknown };
    return {
      ...rest,
      manualReviewStatus: note?.manualReviewStatus ?? e.manualReviewStatus ?? "unreviewed",
      manualReviewNotes: note?.manualReviewNotes ?? e.manualReviewNotes ?? "",
      proposedPreferredPath: note?.proposedPreferredPath ?? null,
      candidateNotes: note?.candidateNotes ?? {},
    };
  });
  return { summary: raw.summary || {}, entries };
}

export function readSafeClipFromLibrary(libDir: string, relLocation: string): MotionClip | null {
  const normalized = relLocation.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolvedBase = path.resolve(libDir);
  const targetPath = path.resolve(libDir, normalized);
  if (!targetPath.startsWith(resolvedBase + path.sep) || !targetPath.endsWith(".json")) {
    return null;
  }
  if (!fs.existsSync(targetPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(targetPath, "utf8")) as Record<string, unknown>;
  if (parsed && Array.isArray(parsed.frames)) {
    return parsed as unknown as MotionClip;
  }
  // Support legacy Codex { L, R, pose } track shape if requested
  if (parsed && Array.isArray(parsed.pose)) {
    const fps = 24;
    const poseArr = parsed.pose as Array<Array<[number, number, number]> | null>;
    const L = parsed.L as Array<Array<[number, number, number]> | null> | undefined;
    const R = parsed.R as Array<Array<[number, number, number]> | null> | undefined;
    const frames = poseArr.map((pose, i) => ({
      t: Number((i / fps).toFixed(5)),
      pose,
      leftHand: L?.[i] ?? null,
      rightHand: R?.[i] ?? null,
      face: null,
      confidence: {
        pose: pose ? 0.95 : 0,
        left: L?.[i] ? 0.95 : 0,
        right: R?.[i] ? 0.95 : 0,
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
  return null;
}
