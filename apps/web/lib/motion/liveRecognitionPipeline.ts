import type { TimedFramePacket } from "./liveStreamAdapter";
import type { MotionFrame, RawLandmarkFrame } from "./types";

export type RawNormalizerLike = {
  normalize: (raw: RawLandmarkFrame, mirrored: boolean) => MotionFrame;
  reset: () => void;
};

/**
 * Frozen V3 preprocessing constants (mirrored read-only for diagnostics & gating;
 * never modifies recognitionV3.mjs).
 */
export const V3_TRACKING_THRESHOLDS = Object.freeze({
  minPoseConfidence: 0.45,
  minHandConfidence: 0.45,
  minPoseVisibility: 0.45,
  maxFrameDeltaSec: 0.12,
  minTrackFrames: 8,
  minShoulderWidth: 1e-6,
});

export type TrackingQualityStatus = "good" | "partial" | "insufficient";

export type TrackingQualityReport = {
  observedFrames: number;
  trackedFrames: number;
  leftTrackedFrames: number;
  rightTrackedFrames: number;
  longestContinuousRun: number;
  gapCount: number;
  duplicateTimestampCount: number;
  captureDurationMs: number;
  activeHand: "right" | "left" | "both" | "none";
  qualityStatus: TrackingQualityStatus;
  qualityReason: string;
};

export type IngestResult = {
  accepted: boolean;
  duplicateTimestamp: boolean;
  frame: MotionFrame;
};

/**
 * Shared frame ingestion adapter:
 * - Already-normalized pre-IK fixtures pass through untouched (never normalized twice).
 * - Raw MediaPipe frames are normalized once via LiveNormalizer (matching PracticeStudio).
 */
export class FrameIngestionAdapter {
  private readonly normalizer: RawNormalizerLike | null;
  private lastAcceptedT = -Infinity;
  duplicateTimestampCount = 0;

  constructor(normalizer?: RawNormalizerLike | null) {
    this.normalizer = normalizer ?? null;
  }

  reset(): void {
    this.normalizer?.reset();
    this.lastAcceptedT = -Infinity;
    this.duplicateTimestampCount = 0;
  }

  ingest(packet: TimedFramePacket): IngestResult {
    let frame: MotionFrame;
    if (packet.normalized) {
      frame = packet.frame;
    } else {
      if (!this.normalizer) {
        throw new Error("FrameIngestionAdapter requires a LiveNormalizer instance to ingest raw landmark frames");
      }
      frame = this.normalizer.normalize(packet.raw, packet.mirrored);
    }

    if (!Number.isFinite(frame.t)) {
      return { accepted: false, duplicateTimestamp: false, frame };
    }
    if (frame.t <= this.lastAcceptedT) {
      this.duplicateTimestampCount += 1;
      return { accepted: false, duplicateTimestamp: true, frame };
    }
    this.lastAcceptedT = frame.t;
    return { accepted: true, duplicateTimestamp: false, frame };
  }
}

function isValidPose(frame: MotionFrame): { valid: boolean; shX: number; shZ: number; width: number } {
  const a = frame.pose?.[11];
  const b = frame.pose?.[12];
  if (!a || !b || !(frame.confidence.pose >= V3_TRACKING_THRESHOLDS.minPoseConfidence)) {
    return { valid: false, shX: 0, shZ: 0, width: 0 };
  }
  if (
    frame.poseVisibility &&
    !(
      frame.poseVisibility[11] >= V3_TRACKING_THRESHOLDS.minPoseVisibility &&
      frame.poseVisibility[12] >= V3_TRACKING_THRESHOLDS.minPoseVisibility
    )
  ) {
    return { valid: false, shX: 0, shZ: 0, width: 0 };
  }
  const width = Math.hypot(a[0] - b[0], a[2] - b[2]);
  if (!(width > V3_TRACKING_THRESHOLDS.minShoulderWidth)) {
    return { valid: false, shX: 0, shZ: 0, width: 0 };
  }
  return { valid: true, shX: (a[0] + b[0]) / 2, shZ: (a[2] + b[2]) / 2, width };
}

function isHandTracked(frame: MotionFrame, side: "left" | "right"): boolean {
  const hand = side === "left" ? frame.leftHand : frame.rightHand;
  const conf = side === "left" ? frame.confidence.left : frame.confidence.right;
  return Boolean(hand && hand.length === 21 && conf >= V3_TRACKING_THRESHOLDS.minHandConfidence);
}

/**
 * Assesses tracking quality independently of any predicted label.
 */
export function assessTrackingQuality(
  frames: readonly MotionFrame[],
  extraDuplicateCount = 0,
): TrackingQualityReport {
  const observedFrames = frames.length;
  let leftTrackedFrames = 0;
  let rightTrackedFrames = 0;
  let trackedFrames = 0;
  let gapCount = 0;
  let duplicateTimestampCount = extraDuplicateCount;

  let curLeftRun = 0;
  let maxLeftRun = 0;
  let lastLeftT = -Infinity;
  let lastLeftIdx = -1;

  let curRightRun = 0;
  let maxRightRun = 0;
  let lastRightT = -Infinity;
  let lastRightIdx = -1;

  let prevT = -Infinity;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (prevT > -Infinity) {
      if (f.t <= prevT) {
        duplicateTimestampCount += 1;
      } else if (f.t - prevT > V3_TRACKING_THRESHOLDS.maxFrameDeltaSec) {
        gapCount += 1;
      }
    }
    prevT = f.t;

    const pose = isValidPose(f);
    if (!pose.valid) continue;

    const leftOk = isHandTracked(f, "left");
    const rightOk = isHandTracked(f, "right");
    if (leftOk || rightOk) trackedFrames += 1;

    if (leftOk) {
      leftTrackedFrames += 1;
      if (
        i !== lastLeftIdx + 1 ||
        f.t <= lastLeftT ||
        f.t - lastLeftT > V3_TRACKING_THRESHOLDS.maxFrameDeltaSec
      ) {
        curLeftRun = 1;
      } else {
        curLeftRun += 1;
      }
      lastLeftIdx = i;
      lastLeftT = f.t;
      if (curLeftRun > maxLeftRun) maxLeftRun = curLeftRun;
    }

    if (rightOk) {
      rightTrackedFrames += 1;
      if (
        i !== lastRightIdx + 1 ||
        f.t <= lastRightT ||
        f.t - lastRightT > V3_TRACKING_THRESHOLDS.maxFrameDeltaSec
      ) {
        curRightRun = 1;
      } else {
        curRightRun += 1;
      }
      lastRightIdx = i;
      lastRightT = f.t;
      if (curRightRun > maxRightRun) maxRightRun = curRightRun;
    }
  }

  const longestContinuousRun = Math.max(maxLeftRun, maxRightRun);
  const captureDurationMs =
    frames.length >= 2 ? Math.max(0, (frames[frames.length - 1].t - frames[0].t) * 1000) : 0;

  let activeHand: TrackingQualityReport["activeHand"] = "none";
  if (leftTrackedFrames > 0 && rightTrackedFrames > 0) activeHand = "both";
  else if (rightTrackedFrames > 0) activeHand = "right";
  else if (leftTrackedFrames > 0) activeHand = "left";

  let qualityStatus: TrackingQualityStatus;
  let qualityReason: string;
  if (longestContinuousRun < V3_TRACKING_THRESHOLDS.minTrackFrames) {
    qualityStatus = "insufficient";
    if (trackedFrames === 0) {
      qualityReason = "No tracked hand visible in signing space.";
    } else if (gapCount > 0) {
      qualityReason = `Tracking interrupted (${gapCount} gap${gapCount === 1 ? "" : "s"}); longest continuous run is ${longestContinuousRun}/${V3_TRACKING_THRESHOLDS.minTrackFrames} frames.`;
    } else {
      qualityReason = `Only ${longestContinuousRun} continuous tracked frames (minimum ${V3_TRACKING_THRESHOLDS.minTrackFrames} required).`;
    }
  } else if (gapCount > 0 || trackedFrames < observedFrames * 0.75) {
    qualityStatus = "partial";
    qualityReason = `Usable continuous run (${longestContinuousRun} frames), with minor gaps or framing drops.`;
  } else {
    qualityStatus = "good";
    qualityReason = `Continuous tracking across ${longestContinuousRun} frames.`;
  }

  return {
    observedFrames,
    trackedFrames,
    leftTrackedFrames,
    rightTrackedFrames,
    longestContinuousRun,
    gapCount,
    duplicateTimestampCount,
    captureDurationMs,
    activeHand,
    qualityStatus,
    qualityReason,
  };
}

/**
 * Bounded in-memory frame buffer preventing unbounded RAM growth during live capture.
 */
export class BoundedFrameBuffer {
  readonly maxFrames: number;
  private frames: MotionFrame[] = [];
  droppedOverflowFrames = 0;

  constructor(maxFrames = 180) {
    this.maxFrames = Math.max(16, maxFrames);
  }

  get length(): number {
    return this.frames.length;
  }

  push(frame: MotionFrame): void {
    if (this.frames.length >= this.maxFrames) {
      this.frames.shift();
      this.droppedOverflowFrames += 1;
    }
    this.frames.push(frame);
  }

  snapshot(): MotionFrame[] {
    return this.frames.slice();
  }

  clear(): void {
    this.frames = [];
    this.droppedOverflowFrames = 0;
  }
}

export type SegmenterConfig = {
  /** Minimum signing-space wrist Z relative to shoulder center (in shoulder-widths). */
  minActiveRelZ: number;
  /** Consecutive active frames required before entering capturing state (rejects 1-2 frame noise). */
  startConfirmFrames: number;
  /** Consecutive quiet/rest duration (seconds) that ends an attempt. */
  endQuietSec: number;
  /** Timestamp gap (seconds) treated as a prolonged tracking dropout that breaks a segment. */
  gapBreakSec: number;
  /** Maximum single-attempt duration (seconds) before finite timeout finalization. */
  maxCaptureSec: number;
  /** Minimum continuous tracked frames required for a scorable attempt. */
  minTrackFrames: number;
  /** Bounded buffer capacity in frames. */
  maxBufferFrames: number;
};

export const DEFAULT_SEGMENTER_CONFIG: Readonly<SegmenterConfig> = Object.freeze({
  minActiveRelZ: -0.45,
  startConfirmFrames: 3,
  endQuietSec: 0.22,
  gapBreakSec: 0.24,
  maxCaptureSec: 3.5,
  minTrackFrames: V3_TRACKING_THRESHOLDS.minTrackFrames,
  maxBufferFrames: 180,
});

export type SegmenterEvent =
  | { type: "none"; state: "idle" | "capturing" }
  | { type: "started"; startSec: number; state: "capturing" }
  | {
      type: "attempt_ready";
      attemptId: number;
      frames: MotionFrame[];
      startSec: number;
      endSec: number;
      triggerReason: "quiet_end" | "timeout" | "gap_split" | "stream_end" | "manual_finish";
      quality: TrackingQualityReport;
      state: "idle";
    }
  | {
      type: "insufficient_tracking";
      attemptId: number;
      frames: MotionFrame[];
      startSec: number;
      endSec: number;
      triggerReason: "quiet_end" | "timeout" | "gap_split" | "stream_end" | "manual_finish";
      quality: TrackingQualityReport;
      state: "idle";
    };

function isFrameInSigningSpace(frame: MotionFrame, minActiveRelZ: number): boolean {
  const pose = isValidPose(frame);
  if (!pose.valid) return false;
  for (const side of ["right", "left"] as const) {
    if (!isHandTracked(frame, side)) continue;
    const hand = side === "left" ? frame.leftHand! : frame.rightHand!;
    const relZ = (hand[0][2] - pose.shZ) / pose.width;
    if (Number.isFinite(relZ) && relZ >= minActiveRelZ) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly causal automatic movement segmenter.
 * Inspects only the current frame and past buffered frames; never accesses future frames.
 * Preserves static number holds (One/Two/Three) and short pauses while rejecting rest and dropouts.
 */
export class CausalAttemptSegmenter {
  readonly config: SegmenterConfig;
  private state: "idle" | "capturing" = "idle";
  private preRoll: MotionFrame[] = [];
  private buffer: BoundedFrameBuffer;
  private activeCountInBuffer = 0;
  private lastActiveBufferLen = 0;
  private startSec = 0;
  private lastFrameT = -Infinity;
  private quietStartT: number | null = null;
  private attemptSeq = 0;

  constructor(config?: Partial<SegmenterConfig>) {
    this.config = { ...DEFAULT_SEGMENTER_CONFIG, ...config };
    this.buffer = new BoundedFrameBuffer(this.config.maxBufferFrames);
  }

  get currentState(): "idle" | "capturing" {
    return this.state;
  }

  get bufferedFrames(): number {
    return this.buffer.length;
  }

  reset(): void {
    this.state = "idle";
    this.preRoll = [];
    this.buffer.clear();
    this.activeCountInBuffer = 0;
    this.lastActiveBufferLen = 0;
    this.startSec = 0;
    this.lastFrameT = -Infinity;
    this.quietStartT = null;
  }

  push(frame: MotionFrame, duplicateCount = 0): SegmenterEvent {
    const active = isFrameInSigningSpace(frame, this.config.minActiveRelZ);

    // Check for prolonged gap while capturing before appending the new frame
    if (
      this.state === "capturing" &&
      this.lastFrameT > -Infinity &&
      frame.t - this.lastFrameT > this.config.gapBreakSec
    ) {
      const finalized = this.finalize("gap_split", duplicateCount);
      // After splitting on a prolonged gap, seed preRoll if this new frame is active
      if (active) {
        this.preRoll = [frame];
      }
      this.lastFrameT = frame.t;
      return finalized;
    }

    if (this.state === "idle") {
      if (active) {
        // Reset preRoll if there was a gap between confirmation frames
        if (
          this.preRoll.length > 0 &&
          frame.t - this.preRoll[this.preRoll.length - 1].t > V3_TRACKING_THRESHOLDS.maxFrameDeltaSec
        ) {
          this.preRoll = [];
        }
        this.preRoll.push(frame);
        this.lastFrameT = frame.t;
        if (this.preRoll.length >= this.config.startConfirmFrames) {
          this.state = "capturing";
          this.buffer.clear();
          for (const f of this.preRoll) this.buffer.push(f);
          this.startSec = this.preRoll[0].t;
          this.activeCountInBuffer = this.preRoll.length;
          this.lastActiveBufferLen = this.buffer.length;
          this.preRoll = [];
          this.quietStartT = null;
          return { type: "started", startSec: this.startSec, state: "capturing" };
        }
      } else {
        this.preRoll = [];
        this.lastFrameT = frame.t;
      }
      return { type: "none", state: "idle" };
    }

    // state === "capturing"
    this.lastFrameT = frame.t;
    if (active) {
      this.buffer.push(frame);
      this.activeCountInBuffer += 1;
      this.lastActiveBufferLen = this.buffer.length;
      this.quietStartT = null;
    } else {
      if (this.quietStartT === null) {
        this.quietStartT = frame.t;
      }
      // Keep quiet frame only transiently; trailing quiet frames are trimmed on finalize
      this.buffer.push(frame);
      if (frame.t - this.quietStartT >= this.config.endQuietSec) {
        return this.finalize("quiet_end", duplicateCount);
      }
    }

    if (frame.t - this.startSec >= this.config.maxCaptureSec) {
      return this.finalize("timeout", duplicateCount);
    }

    return { type: "none", state: "capturing" };
  }

  forceFinalize(
    reason: "stream_end" | "manual_finish" = "manual_finish",
    duplicateCount = 0,
  ): SegmenterEvent {
    if (this.state !== "capturing") {
      // If we had a partial preRoll on stream_end (e.g. 5 frames before tracking loss), report insufficient
      if (reason === "stream_end" && this.preRoll.length > 0) {
        const frames = this.preRoll.slice();
        const quality = assessTrackingQuality(frames, duplicateCount);
        const startSec = frames[0].t;
        const endSec = frames[frames.length - 1].t;
        this.reset();
        return {
          type: "insufficient_tracking",
          attemptId: ++this.attemptSeq,
          frames,
          startSec,
          endSec,
          triggerReason: reason,
          quality,
          state: "idle",
        };
      }
      this.reset();
      return { type: "none", state: "idle" };
    }
    return this.finalize(reason, duplicateCount);
  }

  private finalize(
    triggerReason: "quiet_end" | "timeout" | "gap_split" | "stream_end" | "manual_finish",
    duplicateCount: number,
  ): SegmenterEvent {
    const rawSnapshot = this.buffer.snapshot();
    // Trim trailing quiet frames so the scored window ends cleanly at the last active frame
    const trimmed =
      this.lastActiveBufferLen > 0
        ? rawSnapshot.slice(0, this.lastActiveBufferLen)
        : rawSnapshot;
    const quality = assessTrackingQuality(trimmed, duplicateCount);
    const startSec = trimmed.length > 0 ? trimmed[0].t : this.startSec;
    const endSec = trimmed.length > 0 ? trimmed[trimmed.length - 1].t : this.startSec;
    const attemptId = ++this.attemptSeq;
    this.reset();

    if (quality.longestContinuousRun < this.config.minTrackFrames) {
      return {
        type: "insufficient_tracking",
        attemptId,
        frames: trimmed,
        startSec,
        endSec,
        triggerReason,
        quality,
        state: "idle",
      };
    }

    return {
      type: "attempt_ready",
      attemptId,
      frames: trimmed,
      startSec,
      endSec,
      triggerReason,
      quality,
      state: "idle",
    };
  }
}
