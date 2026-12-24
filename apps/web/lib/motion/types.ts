export type Vec3 = [number, number, number];

export type FacialWeights = {
  brow_raise_L: number;
  brow_raise_R: number;
  brow_furrow_L: number;
  brow_furrow_R: number;
  eye_blink_L: number;
  eye_blink_R: number;
  gaze_left: number;
  gaze_right: number;
  mouth_open: number;
  mouth_smile: number;
  mouth_flat: number;
  mouth_pucker?: number;
  cheek_puff?: number;
  eye_wide_L?: number;
  eye_wide_R?: number;
  brow_squeeze?: number;
};

export type TrackingConfidence = {
  pose: number;
  left: number;
  right: number;
  face: number;
};

export type RawLandmarkFrame = {
  t: number;
  /** Intrinsic video frame dimensions for isotropic aspect-ratio-safe math. */
  videoWidth?: number;
  videoHeight?: number;
  /** 17+ MediaPipe Pose landmarks in normalized image space (x right, y down, z depth). */
  pose: Vec3[] | null;
  /** Per-landmark visibility [0..1] for Pose landmarks 0..16 (gates wrist matching during occlusion). */
  poseVisibility?: number[] | null;
  /** 21 MediaPipe Hand landmarks for signer's Left hand in image space. */
  leftHand: Vec3[] | null;
  /** 21 MediaPipe Hand landmarks for signer's Right hand in image space. */
  rightHand: Vec3[] | null;
  /** Optional 21 metric 3D worldLandmarks (meters, wrist-relative) for distortion-free finger directions. */
  leftHandWorld?: Vec3[] | null;
  rightHandWorld?: Vec3[] | null;
  /** Mapped facial weights in [0, 1] or null if face tracking disabled/missing. */
  face: FacialWeights | null;
  confidence: TrackingConfidence;
};

/**
 * Canonical normalized frame in UGN.AI shoulder-relative signing coordinates:
 * +X = signer's Left, -Y = forward toward camera, +Z = up.
 * Missing hands/pose remain explicitly null (never silently fabricated).
 */
export type MotionFrame = {
  t: number;
  pose: Vec3[] | null;
  /** Per-landmark visibility [0..1] for Pose landmarks 0..16 (gates elbow pole & wrist anchors). */
  poseVisibility?: number[] | null;
  leftHand: Vec3[] | null;
  rightHand: Vec3[] | null;
  /** Optional derived wrist target used offline for smooth pre-entry/post-exit arm motion without fabricating hand landmarks. */
  derivedGuideWrist?: {
    left?: Vec3 | null;
    right?: Vec3 | null;
  };
  face: FacialWeights | null;
  confidence: TrackingConfidence;
};

export type MotionClip = {
  version: "ugnai-motion-v1";
  fps: number;
  mirrored: boolean;
  source: "upload" | "webcam";
  videoWidth?: number;
  videoHeight?: number;
  frames: MotionFrame[];
  summary: {
    frameCount: number;
    leftTrackedFrames: number;
    rightTrackedFrames: number;
    poseTrackedFrames: number;
    faceTrackedFrames: number;
  };
};

export type ExtractorConfig = {
  enableFace?: boolean;
  mirrored?: boolean;
  wasmPath?: string;
  modelBasePath?: string;
  minDetectionConfidence?: number;
  minTrackingConfidence?: number;
};
