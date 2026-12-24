// Offline multi-reference sequence matcher re-exported from pure browser/Node core.
// No training, no network access, no learner UI integration.
export {
  RECOGNITION_V3_CONFIG,
  buildConfusionMatrix,
  canonicalizeConfig,
  filterConsistentPeers,
  isExcludedTemplate,
  isValidSequence,
  matchMultiReference,
  normalizeSourceId,
  percentile,
  predictFromRanked,
  rankConcepts,
  summarizeRecords,
  sweepThresholds,
} from "../lib/motion/recognitionV3.mjs";
