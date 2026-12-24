"use client";

import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import { HandIdentityTracker } from "./handTracker";
import { mapBlendshapesToSchoolboy, normalizeClip, resolveAspectRatio } from "./normalize";
import type { ExtractorConfig, FacialWeights, MotionClip, RawLandmarkFrame, Vec3 } from "./types";

/**
 * Shared MediaPipe motion extractor for BOTH:
 * 1) Video-upload avatar reconstruction (extractFromVideo)
 * 2) Live webcam capture / future learning module (detectFrame)
 *
 * Loads WASM and .task binaries locally from /mediapipe/ (zero third-party uploads).
 */
export class SharedMotionExtractor {
  private handLandmarker: HandLandmarker | null = null;
  private poseLandmarker: PoseLandmarker | null = null;
  private faceLandmarker: FaceLandmarker | null = null;
  private enableFace = true;
  private mirrored = false;
  private ready = false;
  private lastTimestampMs = 0;
  private handTracker = new HandIdentityTracker();
  private lastFace: FacialWeights | null = null;

  async init(config: ExtractorConfig = {}): Promise<void> {
    this.close();
    const wasmPath = config.wasmPath ?? "/mediapipe/wasm";
    const modelBase = config.modelBasePath ?? "/mediapipe/models";
    const minDet = config.minDetectionConfidence ?? 0.5;
    const minTrk = config.minTrackingConfidence ?? 0.5;
    this.enableFace = config.enableFace ?? true;
    this.mirrored = config.mirrored ?? false;

    const vision = await FilesetResolver.forVisionTasks(wasmPath);

    const createWithFallback = async <T,>(
      factory: (delegate: "GPU" | "CPU") => Promise<T>,
    ): Promise<T> => {
      try {
        return await factory("GPU");
      } catch {
        return await factory("CPU");
      }
    };

    this.handLandmarker = await createWithFallback((delegate) =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${modelBase}/hand_landmarker.task`,
          delegate,
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: minDet,
        minHandPresenceConfidence: minTrk,
        minTrackingConfidence: minTrk,
      }),
    );

    this.poseLandmarker = await createWithFallback((delegate) =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${modelBase}/pose_landmarker_lite.task`,
          delegate,
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: minDet,
        minPosePresenceConfidence: minTrk,
        minTrackingConfidence: minTrk,
      }),
    );

    if (this.enableFace) {
      this.faceLandmarker = await createWithFallback((delegate) =>
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `${modelBase}/face_landmarker.task`,
            delegate,
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: minDet,
          minFacePresenceConfidence: minTrk,
          minTrackingConfidence: minTrk,
        }),
      );
    }

    this.ready = true;
  }

  isReady(): boolean {
    return this.ready;
  }

  setMirrored(mirrored: boolean): void {
    if (this.mirrored !== mirrored) {
      this.mirrored = mirrored;
      this.handTracker.reset();
    }
  }

  resetTrackingState(): void {
    this.handTracker.reset();
    this.lastFace = null;
  }

  /**
   * Detect landmarks + facial blendshapes for a single unique video/webcam frame.
   * Captures intrinsic videoWidth/videoHeight, per-landmark pose visibility,
   * HandLandmarker worldLandmarks, and persistent crossing-safe hand identity.
   */
  detectFrame(
    video: HTMLVideoElement,
    timestampMs: number,
    options?: { skipFace?: boolean; mediaTimeSec?: number },
  ): RawLandmarkFrame {
    if (!this.ready || !this.handLandmarker || !this.poseLandmarker) {
      throw new Error("SharedMotionExtractor not initialized");
    }

    // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps across all calls
    const safeTs = Math.max(this.lastTimestampMs + 1, Math.round(timestampMs));
    this.lastTimestampMs = safeTs;

    const videoWidth = video.videoWidth || 640;
    const videoHeight = video.videoHeight || 480;
    const aspect = resolveAspectRatio(videoWidth, videoHeight);
    const tSec = options?.mediaTimeSec ?? timestampMs / 1000;

    const poseRes = this.poseLandmarker.detectForVideo(video, safeTs);
    const handRes = this.handLandmarker.detectForVideo(video, safeTs);
    const shouldRunFace = Boolean(this.faceLandmarker && !options?.skipFace);
    const faceRes = shouldRunFace
      ? this.faceLandmarker!.detectForVideo(video, safeTs)
      : null;

    let pose: Vec3[] | null = null;
    let poseVisibility: number[] | null = null;
    let poseConf = 0;
    if (poseRes.landmarks && poseRes.landmarks.length > 0) {
      const lm = poseRes.landmarks[0];
      pose = lm.map((p) => [p.x, p.y, p.z] as Vec3);
      poseVisibility = lm.slice(0, 17).map((p) => p.visibility ?? 0.85);
      poseConf =
        lm.slice(11, 17).reduce((acc, p) => acc + (p.visibility ?? 0.8), 0) / 6;
    }

    const candidates =
      handRes.landmarks && handRes.handedness
        ? handRes.landmarks.map((lm, i) => ({
            pts: lm.map((p) => [p.x, p.y, p.z] as Vec3),
            worldPts: handRes.worldLandmarks?.[i]
              ? handRes.worldLandmarks[i].map((p) => [p.x, p.y, p.z] as Vec3)
              : null,
            score: handRes.handedness[i]?.[0]?.score ?? 0,
            rawLabel: handRes.handedness[i]?.[0]?.categoryName ?? "",
          }))
        : [];

    const assigned = this.handTracker.assign(
      candidates,
      pose,
      poseVisibility,
      aspect,
      tSec,
      this.mirrored,
    );

    let face: FacialWeights | null = this.lastFace;
    if (shouldRunFace) {
      face = mapBlendshapesToSchoolboy(faceRes?.faceBlendshapes?.[0]?.categories);
      this.lastFace = face;
    } else if (!this.faceLandmarker) {
      face = null;
    }
    const faceConf = face ? 1 : 0;

    return {
      t: tSec,
      videoWidth,
      videoHeight,
      pose,
      poseVisibility,
      leftHand: assigned.leftHand,
      rightHand: assigned.rightHand,
      leftHandWorld: assigned.leftHandWorld,
      rightHandWorld: assigned.rightHandWorld,
      face,
      confidence: {
        pose: Number(poseConf.toFixed(3)),
        left: Number(assigned.leftConf.toFixed(3)),
        right: Number(assigned.rightConf.toFixed(3)),
        face: faceConf,
      },
    };
  }

  /** Step through an uploaded video file at fixed fps and return a normalized MotionClip. */
  async extractFromVideo(
    video: HTMLVideoElement,
    fps = 24,
    onProgress?: (progress01: number, frameIdx: number, totalFrames: number) => void,
    signal?: AbortSignal,
  ): Promise<MotionClip> {
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error("Video duration unavailable");
    }
    video.pause();
    this.resetTrackingState();
    // Support up to 60s (1440 frames at 24 fps) so full multi-sign clips are never truncated
    const totalFrames = Math.max(1, Math.min(1440, Math.floor(video.duration * fps)));
    const rawFrames: RawLandmarkFrame[] = [];

    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw new Error("Extraction cancelled");
      const targetSec = Math.min(video.duration - 0.001, i / fps);
      await seekVideo(video, targetSec);
      const frame = this.detectFrame(video, this.lastTimestampMs + Math.round(1000 / fps), {
        mediaTimeSec: targetSec,
      });
      rawFrames.push(frame);
      onProgress?.((i + 1) / totalFrames, i + 1, totalFrames);
    }

    return normalizeClip(rawFrames, {
      fps,
      mirrored: this.mirrored,
      source: "upload",
      videoWidth: video.videoWidth || 640,
      videoHeight: video.videoHeight || 480,
    });
  }

  close(): void {
    this.handLandmarker?.close();
    this.poseLandmarker?.close();
    this.faceLandmarker?.close();
    this.handLandmarker = null;
    this.poseLandmarker = null;
    this.faceLandmarker = null;
    this.ready = false;
  }
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Video seek failed"));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = timeSec;
  });
}
