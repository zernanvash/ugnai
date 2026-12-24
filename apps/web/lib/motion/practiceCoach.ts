import type { RawLandmarkFrame, Vec3 } from "./types";

export type FramingStatus = {
  ready: boolean;
  code:
    | "no_frame"
    | "missing_shoulders"
    | "shoulders_edge"
    | "missing_hand"
    | "hand_edge"
    | "ready";
  cueFil: string;
  cueEn: string;
};

export type PracticeOutcome = "unclear" | "close_match" | "one_cue";

export type PracticeFeedback = {
  outcome: PracticeOutcome;
  ruleId: string;
  activeHand: "left" | "right" | "none";
  headlineEn: string;
  headlineFil: string;
  detailEn: string;
  detailFil: string;
  replayHint: string;
  checkedFeatures: string[];
  disclaimer: string;
  metrics: {
    totalFrames: number;
    validFrames: number;
    handVisibilityRatio: number;
    maxHeightAboveShoulder: number;
    lateralSpan: number;
    bidirectionalTravel: number;
    waveReversals: number;
    spikeFrames: number;
    jumpSteps: number;
    meanFingerExtension: number;
    totalPath: number;
  };
};

const FINGERTIP_INDICES = [8, 12, 16, 20] as const;
const MIN_TRACKING_CONFIDENCE = 0.45;
const MAX_CONTINUOUS_STEP_SW = 0.5;
const MAX_CONTINUOUS_SPEED_SW_PER_SEC = 9.5;

function aspectRatio(frame: RawLandmarkFrame): number {
  const w = frame.videoWidth ?? 640;
  const h = frame.videoHeight ?? 480;
  return w > 0 && h > 0 ? w / h : 4 / 3;
}

function isoXY(pt: Vec3, ar: number): [number, number] {
  return [pt[0] * ar, pt[1]];
}

function dist2(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function hasReliableShoulders(frame: RawLandmarkFrame): boolean {
  if (!frame.pose || frame.pose.length < 13) return false;
  if (!Number.isFinite(frame.confidence?.pose) || frame.confidence.pose < MIN_TRACKING_CONFIDENCE) {
    return false;
  }
  const vis = frame.poseVisibility;
  if (vis && vis.length >= 13) {
    if ((vis[11] ?? 0) < 0.45 || (vis[12] ?? 0) < 0.45) return false;
  }
  const sL = frame.pose[11];
  const sR = frame.pose[12];
  if (!sL || !sR) return false;
  const ar = aspectRatio(frame);
  const sw = dist2(isoXY(sL, ar), isoXY(sR, ar));
  return Number.isFinite(sw) && sw >= 0.08;
}

function hasReliableHand(
  frame: RawLandmarkFrame,
  side: "left" | "right",
): boolean {
  const hand = side === "left" ? frame.leftHand : frame.rightHand;
  if (!hand || hand.length !== 21) return false;
  const conf = side === "left" ? frame.confidence?.left : frame.confidence?.right;
  if (!Number.isFinite(conf) || conf < MIN_TRACKING_CONFIDENCE) {
    return false;
  }
  return true;
}

function median3(a: number, b: number, c: number): number {
  if ((a <= b && b <= c) || (c <= b && b <= a)) return b;
  if ((b <= a && a <= c) || (c <= a && a <= b)) return a;
  return c;
}

function temporalMedianFilter(values: number[]): number[] {
  const n = values.length;
  if (n < 3) return [...values];
  const out = new Array<number>(n);
  // Preserve smooth endpoints so short fast waves keep their first/last step;
  // clamp endpoints only when they exhibit a sharp single-frame jump.
  out[0] =
    Math.abs(values[0] - values[1]) > 0.28
      ? median3(values[0], values[1], values[2])
      : values[0];
  for (let i = 1; i < n - 1; i++) {
    out[i] = median3(values[i - 1], values[i], values[i + 1]);
  }
  out[n - 1] =
    Math.abs(values[n - 1] - values[n - 2]) > 0.28
      ? median3(values[n - 3], values[n - 2], values[n - 1])
      : values[n - 1];
  return out;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p)),
  );
  return sorted[idx];
}

function isNearEdge(pt: Vec3, margin = 0.03): boolean {
  return (
    pt[0] < margin ||
    pt[0] > 1 - margin ||
    pt[1] < margin ||
    pt[1] > 1 - margin
  );
}

/**
 * Assesses live webcam framing directly from raw pre-IK MediaPipe landmarks.
 * Returns one simple bilingual cue at a time.
 */
export function assessLiveFraming(frame: RawLandmarkFrame | null): FramingStatus {
  if (!frame) {
    return {
      ready: false,
      code: "no_frame",
      cueFil: "Naghihintay sa camera…",
      cueEn: "Waiting for camera frame…",
    };
  }

  if (!hasReliableShoulders(frame)) {
    return {
      ready: false,
      code: "missing_shoulders",
      cueFil: "Ipakita ang iyong mga balikat sa camera.",
      cueEn: "Step back slightly so both shoulders are visible.",
    };
  }

  const sL = frame.pose![11];
  const sR = frame.pose![12];
  if (isNearEdge(sL, 0.02) || isNearEdge(sR, 0.02)) {
    return {
      ready: false,
      code: "shoulders_edge",
      cueFil: "Pumunta nang bahagya sa gitna ng frame.",
      cueEn: "Center your upper body inside the guide.",
    };
  }

  const hasLeft = hasReliableHand(frame, "left");
  const hasRight = hasReliableHand(frame, "right");
  if (!hasLeft && !hasRight) {
    return {
      ready: false,
      code: "missing_hand",
      cueFil: "Ipasok sa frame ang iyong kamay.",
      cueEn: "Bring your signing hand into view.",
    };
  }

  const activeWrist = hasRight ? frame.rightHand![0] : frame.leftHand![0];
  if (isNearEdge(activeWrist, 0.025)) {
    return {
      ready: false,
      code: "hand_edge",
      cueFil: "Ipasok nang buo ang kamay sa loob ng frame.",
      cueEn: "Keep your whole hand comfortably inside the frame.",
    };
  }

  return {
    ready: true,
    code: "ready",
    cueFil: "Handa na! Pindutin ang Simulan kapag handa ka.",
    cueEn: "Framing looks clear. Press Start when ready.",
  };
}

function fingerExtensionRatio(hand: Vec3[], ar: number): number {
  if (hand.length !== 21) return 0;
  const wrist = isoXY(hand[0], ar);
  const midMcp = isoXY(hand[9], ar);
  const palmLen = dist2(wrist, midMcp);
  if (!Number.isFinite(palmLen) || palmLen < 1e-4) return 0;
  let sum = 0;
  for (const tipIdx of FINGERTIP_INDICES) {
    sum += dist2(wrist, isoXY(hand[tipIdx], ar)) / palmLen;
  }
  return sum / FINGERTIP_INDICES.length;
}

function fingerExtensionRatioWorld(world: Vec3[]): number {
  if (world.length !== 21) return 0;
  const wrist = world[0];
  const midMcp = world[9];
  const palmLen = dist3(wrist, midMcp);
  if (!Number.isFinite(palmLen) || palmLen < 1e-4) return 0;
  let sum = 0;
  for (const tipIdx of FINGERTIP_INDICES) {
    sum += dist3(wrist, world[tipIdx]) / palmLen;
  }
  return sum / FINGERTIP_INDICES.length;
}

const PILOT_DISCLAIMER =
  "Experimental pilot feedback checks basic observable movement only. It cannot validate FSL grammar or replace a Deaf FSL educator.";

/**
 * Evaluates one captured practice attempt strictly from pre-IK observed landmarks.
 *
 * Contract (docs/dictionary-practice.md):
 * - Unclear captures (missing hands, occlusion, stillness, too short) NEVER earn a movement verdict.
 * - Never returns percentages or whole-sign accuracy claims.
 * - Supports both left-handed and right-handed signers and slow/fast speeds.
 * - Returns at most ONE actionable adjustment cue per attempt.
 */
export function evaluatePracticeAttempt(
  conceptId: string,
  frames: RawLandmarkFrame[],
): PracticeFeedback {
  const totalFrames = frames.length;
  const baseMetrics = {
    totalFrames,
    validFrames: 0,
    handVisibilityRatio: 0,
    maxHeightAboveShoulder: 0,
    lateralSpan: 0,
    bidirectionalTravel: 0,
    waveReversals: 0,
    spikeFrames: 0,
    jumpSteps: 0,
    meanFingerExtension: 0,
    totalPath: 0,
  };

  if (conceptId !== "hello") {
    return {
      outcome: "unclear",
      ruleId: "unsupported",
      activeHand: "none",
      headlineEn: "Automatic coaching unavailable for this sign",
      headlineFil: "Wala pang awtomatikong gabay para sa senyas na ito",
      detailEn:
        "Use side-by-side self-practice while reviewer-approved features are prepared.",
      detailFil:
        "Gamitin muna ang sariling pagsasanay habang inihahanda ang mga aprubadong gabay.",
      replayHint: "Watch the demonstration again to compare your movement.",
      checkedFeatures: [],
      disclaimer: PILOT_DISCLAIMER,
      metrics: baseMetrics,
    };
  }

  if (totalFrames < 8 || frames.some((f, i) => !Number.isFinite(f.t) || (i > 0 && f.t <= frames[i - 1].t))) {
    return {
      outcome: "unclear",
      ruleId: "hello-wave-v1",
      activeHand: "none",
      headlineEn: "Try signing a little longer",
      headlineFil: "Hindi malinaw ang kuha — subukan ulit nang bahagyang mas mahaba",
      detailEn:
        "Too few clear camera frames were captured. Check lighting and keep your upper body steady in view.",
      detailFil:
        "Kulang ang malinaw na kuha ng camera. Tiyaking maliwanag at kita ang iyong itaas na katawan.",
      replayHint: "Watch Habi once more, then retry when your framing is ready.",
      checkedFeatures: [],
      disclaimer: PILOT_DISCLAIMER,
      metrics: baseMetrics,
    };
  }

  // Pick the active signing hand (left or right) based on tracked presence & movement
  // so left-handed and right-handed signers are treated symmetrically.
  type Sample = {
    t: number; // timestamp in seconds
    xNorm: number; // shoulder-relative horizontal in shoulder-widths
    yAboveShoulder: number; // positive = above shoulder line, in shoulder-widths
    ext: number; // fingertip-to-wrist / palm length
  };

  const extractSide = (side: "left" | "right"): Sample[] => {
    const out: Sample[] = [];
    for (const f of frames) {
      if (!hasReliableShoulders(f)) continue;
      if (!hasReliableHand(f, side)) continue;
      const hand = side === "left" ? f.leftHand : f.rightHand;
      const handWorld = side === "left" ? f.leftHandWorld : f.rightHandWorld;
      if (!hand || hand.length !== 21) continue;
      const ar = aspectRatio(f);
      const sL = isoXY(f.pose![11], ar);
      const sR = isoXY(f.pose![12], ar);
      const sw = dist2(sL, sR);
      if (sw < 0.08) continue;
      const midX = (sL[0] + sR[0]) / 2;
      const midY = (sL[1] + sR[1]) / 2;
      const wrist = isoXY(hand[0], ar);
      // In image coordinates +Y is downward, so shoulderY - wristY > 0 means wrist is above shoulders
      const xNorm = (wrist[0] - midX) / sw;
      const yAboveShoulder = (midY - wrist[1]) / sw;
      const ext =
        handWorld && handWorld.length === 21
          ? fingerExtensionRatioWorld(handWorld)
          : fingerExtensionRatio(hand, ar);
      if (Number.isFinite(xNorm) && Number.isFinite(yAboveShoulder) && Number.isFinite(ext) && ext > 0) {
        out.push({ t: f.t, xNorm, yAboveShoulder, ext });
      }
    }
    return out;
  };

  const leftSamples = extractSide("left");
  const rightSamples = extractSide("right");

  const filteredPathLength = (samples: Sample[]): number => {
    if (samples.length < 2) return 0;
    const cx = temporalMedianFilter(samples.map((s) => s.xNorm));
    const cy = temporalMedianFilter(samples.map((s) => s.yAboveShoulder));
    let total = 0;
    for (let i = 1; i < cx.length; i++) {
      total += Math.hypot(cx[i] - cx[i - 1], cy[i] - cy[i - 1]);
    }
    return total;
  };

  const leftScore = leftSamples.length + filteredPathLength(leftSamples) * 10;
  const rightScore = rightSamples.length + filteredPathLength(rightSamples) * 10;
  const activeHand: "left" | "right" = rightScore >= leftScore ? "right" : "left";
  const samples = activeHand === "right" ? rightSamples : leftSamples;

  const validFrames = samples.length;
  const handVisibilityRatio = validFrames / totalFrames;

  // Never join two partial movements across a long tracking outage.
  const interrupted = samples.some((sample, i) => i > 0 && sample.t - samples[i - 1].t > 0.4);
  if (validFrames < 8 || handVisibilityRatio < 0.45 || interrupted) {
    return {
      outcome: "unclear",
      ruleId: "hello-wave-v1",
      activeHand: validFrames > 0 ? activeHand : "none",
      headlineEn: "Keep your hand and shoulders in view",
      headlineFil: "Panatilihing kita ang kamay at mga balikat mo.",
      detailEn:
        "Your hand or shoulders left the frame, had low tracking confidence, or were obscured during the attempt. Adjust lighting or step back slightly and try again.",
      detailFil:
        "Nawala, malabo, o natakpan ang iyong kamay o balikat habang sumusubok. Ayusin ang ilaw o umatras nang kaunti at subukan muli.",
      replayHint: "Retry once the framing guide shows green.",
      checkedFeatures: [],
      disclaimer: PILOT_DISCLAIMER,
      metrics: {
        ...baseMetrics,
        validFrames,
        handVisibilityRatio: Number(handVisibilityRatio.toFixed(3)),
      },
    };
  }

  // Reject isolated 1-frame tracking spikes via 3-point temporal median before computing motion features
  const rawX = samples.map((s) => s.xNorm);
  const rawY = samples.map((s) => s.yAboveShoulder);
  const cleanX = temporalMedianFilter(rawX);
  const cleanY = temporalMedianFilter(rawY);
  const cleanExt = temporalMedianFilter(samples.map((s) => s.ext));

  let spikeFrames = 0;
  for (let i = 0; i < samples.length; i++) {
    const spikeDist = Math.hypot(rawX[i] - cleanX[i], rawY[i] - cleanY[i]);
    if (spikeDist > 0.28) spikeFrames += 1;
  }

  // Evaluate time-aware continuous travel, excluding discontinuous multi-frame tracking jumps.
  // A genuine wave requires continuous multi-step horizontal travel in both directions (>= 2 steps per half-wave).
  const MIN_SEGMENT_TRAVEL = 0.08;
  const MIN_SEGMENT_STEPS = 2;
  let extSum = 0;
  let totalPath = 0;
  let posTravel = 0;
  let negTravel = 0;
  let jumpSteps = 0;
  let contX = 0;
  let contMinX = 0;
  let contMaxX = 0;
  let waveReversals = 0;
  let confirmedDir: -1 | 0 | 1 = 0;
  let pendingDir: -1 | 0 | 1 = 0;
  let pendingTravel = 0;
  let pendingSteps = 0;

  for (let i = 0; i < cleanX.length; i++) {
    extSum += cleanExt[i];
    if (i === 0) continue;

    const dtRaw = samples[i].t - samples[i - 1].t;
    const dt =
      Number.isFinite(dtRaw) && dtRaw > 0
        ? Math.max(0.016, Math.min(0.25, dtRaw))
        : 0.05;
    const dx = cleanX[i] - cleanX[i - 1];
    const dy = cleanY[i] - cleanY[i - 1];
    const stepDist = Math.hypot(dx, dy);
    const stepSpeed = stepDist / dt;

    // Discontinuous tracking jump (e.g., 2-frame or 3-frame boxcar glitch): do not count as continuous signing
    if (stepDist > MAX_CONTINUOUS_STEP_SW || stepSpeed > MAX_CONTINUOUS_SPEED_SW_PER_SEC) {
      jumpSteps += 1;
      pendingDir = 0;
      pendingTravel = 0;
      pendingSteps = 0;
      continue;
    }

    totalPath += stepDist;
    contX += dx;
    if (contX < contMinX) contMinX = contX;
    if (contX > contMaxX) contMaxX = contX;

    if (dx > 0.01) posTravel += dx;
    else if (dx < -0.01) negTravel += -dx;

    if (Math.abs(dx) < 0.008) continue;
    const stepDir: -1 | 1 = dx > 0 ? 1 : -1;
    if (stepDir === pendingDir) {
      pendingTravel += Math.abs(dx);
      pendingSteps += 1;
    } else {
      pendingDir = stepDir;
      pendingTravel = Math.abs(dx);
      pendingSteps = 1;
    }
    if (pendingTravel >= MIN_SEGMENT_TRAVEL && pendingSteps >= MIN_SEGMENT_STEPS) {
      if (confirmedDir !== 0 && confirmedDir !== pendingDir) {
        waveReversals += 1;
      }
      confirmedDir = pendingDir;
    }
  }

  const lateralSpan = contMaxX - contMinX;
  const bidirectionalTravel = Math.min(posTravel, negTravel);
  const sustainedHeight = percentile(cleanY, 0.75);
  const meanFingerExtension = extSum / cleanExt.length;

  const metrics = {
    totalFrames,
    validFrames,
    handVisibilityRatio: Number(handVisibilityRatio.toFixed(3)),
    maxHeightAboveShoulder: Number(sustainedHeight.toFixed(3)),
    lateralSpan: Number(lateralSpan.toFixed(3)),
    bidirectionalTravel: Number(bidirectionalTravel.toFixed(3)),
    waveReversals,
    spikeFrames,
    jumpSteps,
    meanFingerExtension: Number(meanFingerExtension.toFixed(3)),
    totalPath: Number(totalPath.toFixed(3)),
  };

  // Unreliable jitter/spike check: abstain if tracking jumped erratically across many frames
  if (spikeFrames / validFrames > 0.35 || jumpSteps / validFrames > 0.25) {
    return {
      outcome: "unclear",
      ruleId: "hello-wave-v1",
      activeHand,
      headlineEn: "Try again in better light",
      headlineFil: "Hindi malinaw ang kuha — masyadong gumalaw ang tracking ng kamay",
      detailEn:
        "Lighting or motion blur caused unstable hand tracking. Hold steady in good light and try again.",
      detailFil:
        "Nagdulot ng hindi matatag na tracking ang ilaw o bilis ng galaw. Subukan muli sa maliwanag na lugar.",
      replayHint: "Adjust lighting and retry when the framing guide is green.",
      checkedFeatures: [],
      disclaimer: PILOT_DISCLAIMER,
      metrics,
    };
  }

  // Stillness / unsupported jump check (computed AFTER excluding spikes and discontinuous jumps)
  if (totalPath < 0.12) {
    return {
      outcome: "unclear",
      ruleId: "hello-wave-v1",
      activeHand,
      headlineEn:
        jumpSteps > 0
          ? "Keep your hand in clear view"
          : "Try waving after the countdown",
      headlineFil:
        jumpSteps > 0
          ? "Hindi malinaw ang kuha — may biglaang pagtalon sa tracking ng kamay"
          : "Hindi malinaw ang kuha — halos walang galaw ng kamay na nakita",
      detailEn:
        jumpSteps > 0
          ? "Tracking jumped suddenly without steady hand movement. Check lighting, keep your hand clear of the background, and try again."
          : "It looked like your hand stayed still during the capture window. Watch Habi once more and start signing right after the countdown.",
      detailFil:
        jumpSteps > 0
          ? "Biglang tumalon ang tracking nang walang tuloy-tuloy na galaw. Tiyaking maliwanag at malinaw ang background, at subukan muli."
          : "Parang hindi gumalaw ang iyong kamay sa oras ng pagkuha. Panoorin muli si Habi at magsimula agad pagkatapos ng bilang.",
      replayHint: "Replay Habi, then try signing steadily during the capture window.",
      checkedFeatures: [],
      disclaimer: PILOT_DISCLAIMER,
      metrics,
    };
  }

  // Feature 1: Sustained hand height relative to shoulder line (torso-normalized)
  if (sustainedHeight < -0.15) {
    return {
      outcome: "one_cue",
      ruleId: "hello-wave-v1",
      activeHand,
      headlineEn: "Raise your hand a little higher",
      headlineFil: "Itaas pa nang kaunti ang kamay mo.",
      detailEn:
        "Your hand stayed below shoulder level. Try starting near your shoulder or head like Habi.",
      detailFil:
        "Nasa ibaba ng balikat ang iyong kamay. Subukang magsimula malapit sa balikat o ulo tulad ni Habi.",
      replayHint: "Watch where Habi lifts his hand at the start, then try again.",
      checkedFeatures: ["Hand height relative to shoulders"],
      disclaimer: PILOT_DISCLAIMER,
      metrics,
    };
  }

  // Feature 2: Open handshape (fingers extended vs closed fist)
  if (meanFingerExtension < 1.38) {
    return {
      outcome: "one_cue",
      ruleId: "hello-wave-v1",
      activeHand,
      headlineEn: "Open your fingers a little more",
      headlineFil: "Ibuka pa nang kaunti ang mga daliri mo.",
      detailEn:
        "Your fingers looked curled inward. Try keeping your palm and fingers open as you greet.",
      detailFil:
        "Medyo nakatikom ang iyong mga daliri. Subukang panatilihing nakabuka ang palad at daliri.",
      replayHint: "Replay Habi at 0.5× speed to check the open handshape.",
      checkedFeatures: ["Hand height relative to shoulders", "Open handshape"],
      disclaimer: PILOT_DISCLAIMER,
      metrics,
    };
  }

  // Feature 3: Sustained side-to-side wave (requires both lateral span AND bidirectional reversal)
  if (lateralSpan < 0.22 || bidirectionalTravel < 0.16 || waveReversals < 1) {
    return {
      outcome: "one_cue",
      ruleId: "hello-wave-v1",
      activeHand,
      headlineEn: "Try a gentle side-to-side wave",
      headlineFil: "Ikaway ang kamay pakaliwa at pakanan.",
      detailEn:
        "Your hand height and open palm looked good, but we did not see a clear back-and-forth side-to-side wave.",
      detailFil:
        "Maganda ang taas ng kamay at bukas na palad, ngunit hindi nakita ang malinaw na pabalik-balik na pagkaway.",
      replayHint: "Replay Habi to watch the back-and-forth wave motion, then retry.",
      checkedFeatures: [
        "Hand height relative to shoulders",
        "Open handshape",
        "Side-to-side wave reversal",
      ],
      disclaimer: PILOT_DISCLAIMER,
      metrics,
    };
  }

  return {
    outcome: "close_match",
    ruleId: "hello-wave-v1",
    activeHand,
    headlineEn: "Great job!",
    headlineFil: "Magaling!",
    detailEn:
      "Your hand height, open handshape, and back-and-forth side-to-side wave matched the pilot reference range.",
    detailFil:
      "Ang taas ng iyong kamay, bukas na palad, at pabalik-balik na pagkaway ay tumugma sa panimulang gabay.",
    replayHint: "Compare side-by-side with Habi or try again at your own pace.",
    checkedFeatures: [
      "Hand height relative to shoulders",
      "Open handshape",
      "Side-to-side wave reversal",
    ],
    disclaimer: PILOT_DISCLAIMER,
    metrics,
  };
}
