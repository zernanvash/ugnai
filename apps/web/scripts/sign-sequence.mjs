// Node-side sequence utilities. Pure feature extraction & DTW live in
// apps/web/lib/motion/recognitionV3.mjs so Node and browser Web Workers share one implementation.
import crypto from "node:crypto";
export {
  RECOGNITION_V3_CONFIG,
  canonicalizeConfig,
  computeThumbOpposition,
  distance,
  extractV3Sequence,
  handTrack,
  selectHandTrack,
  sequence,
  trimLeadingTrailingRest,
} from "../lib/motion/recognitionV3.mjs";

/**
 * Deterministic motion-content SHA-256 hash of a MotionClip for offline duplicate exclusion.
 * Kept in Node-only module so browser workers never import node:crypto.
 */
export function clipContentHash(clip) {
  if (!clip || !Array.isArray(clip.frames)) return null;
  const hash = crypto.createHash("sha256");
  const round = (v) => (Number.isFinite(v) ? Math.round(v * 1e5) : "NaN");
  for (const frame of clip.frames) {
    hash.update(String(round(frame?.t)));
    hash.update("|");
    for (const key of ["leftHand", "rightHand"]) {
      const h = frame?.[key];
      if (Array.isArray(h) && h.length === 21) {
        for (const pt of h) {
          hash.update(`${round(pt?.[0])},${round(pt?.[1])},${round(pt?.[2])};`);
        }
      } else {
        hash.update("null;");
      }
    }
    const p11 = frame?.pose?.[11];
    const p12 = frame?.pose?.[12];
    if (p11 && p12) {
      hash.update(`${round(p11[0])},${round(p11[2])},${round(p12[0])},${round(p12[2])}\n`);
    } else {
      hash.update("nopose\n");
    }
  }
  return hash.digest("hex");
}

export function sha256Hex(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}
