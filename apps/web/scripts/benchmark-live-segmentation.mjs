// Offline manual vs automatic segmentation experiment on frozen V3 synthetic scenarios.
// Uses ControllableClock + strictly causal segmenter (zero future-frame lookahead).
import {
  RECOGNITION_V3_CONFIG,
  extractV3Sequence,
  predictFromRanked,
  rankConcepts,
} from "../lib/motion/recognitionV3.mjs";
import { buildSyntheticClip } from "../lib/motion/syntheticClips.mjs";
import {
  ControllableClock,
  SIMULATED_SCENARIO_IDS,
  SimulatedFrameStreamer,
  buildSimulatedScenario,
} from "../lib/motion/liveStreamAdapter.ts";
import {
  BoundedFrameBuffer,
  CausalAttemptSegmenter,
  FrameIngestionAdapter,
  assessTrackingQuality,
} from "../lib/motion/liveRecognitionPipeline.ts";

const CONCEPTS = RECOGNITION_V3_CONFIG.concepts;

function buildSyntheticTemplates() {
  return CONCEPTS.flatMap((conceptId) =>
    [-1, 1].map((shift) => ({
      conceptId,
      sourceId: `tpl_${conceptId}_${shift}`,
      path: null,
      contentHash: null,
      signerId: null,
      vector: extractV3Sequence(buildSyntheticClip(conceptId, shift).frames, RECOGNITION_V3_CONFIG),
    })),
  );
}

function scoreWithFrozenV3(frames, templates) {
  const vector = extractV3Sequence(frames, RECOGNITION_V3_CONFIG);
  const ranked = rankConcepts(
    { sourceId: null, path: null, contentHash: null, signerId: null, vector },
    templates,
    {
      k: RECOGNITION_V3_CONFIG.matching.k,
      selectionMode: RECOGNITION_V3_CONFIG.matching.selectionMode,
      minCompetingClasses: RECOGNITION_V3_CONFIG.matching.minCompetingClasses,
      exclusions: RECOGNITION_V3_CONFIG.exclusions,
    },
  );
  const decision = predictFromRanked(ranked, {
    maxDistance: RECOGNITION_V3_CONFIG.matching.maxDistance,
    ratioLimit: RECOGNITION_V3_CONFIG.matching.ratioLimit,
    tieEpsilon: RECOGNITION_V3_CONFIG.matching.tieEpsilon,
  });
  return { ranked: ranked.ranked, decision };
}

export function runSegmentationExperiment() {
  const templates = buildSyntheticTemplates();
  const rows = [];

  for (const scenarioId of SIMULATED_SCENARIO_IDS) {
    const scenario = buildSimulatedScenario(scenarioId);

    // 1. Manual mode (scripted window or full stream if no scripted window)
    const manualResults = [];
    const manualTargets =
      scenario.scriptedWindows.length > 0
        ? scenario.scriptedWindows
        : [{ label: null, startFrame: 0, endFrame: scenario.frames.length - 1, startSec: scenario.frames[0].t, endSec: scenario.frames[scenario.frames.length - 1].t }];

    for (const win of manualTargets) {
      const clock = new ControllableClock();
      const streamer = new SimulatedFrameStreamer(scenario, { clock });
      const ingest = new FrameIngestionAdapter();
      const buffer = new BoundedFrameBuffer(180);
      streamer.start({
        onFrame: (packet) => {
          if (packet.index >= win.startFrame && packet.index <= win.endFrame) {
            const res = ingest.ingest(packet);
            if (res.accepted) buffer.push(res.frame);
          }
        },
      });
      clock.runAll();
      const captured = buffer.snapshot();
      const quality = assessTrackingQuality(captured, ingest.duplicateTimestampCount);
      const scored =
        quality.qualityStatus === "insufficient"
          ? { decision: { prediction: null, reason: "invalid_query" }, ranked: [] }
          : scoreWithFrozenV3(captured, templates);
      manualResults.push({
        expected: win.label,
        prediction: scored.decision.prediction,
        reason: scored.decision.reason,
        qualityStatus: quality.qualityStatus,
        frames: captured.length,
        duplicates: ingest.duplicateTimestampCount,
      });
    }

    // 2. Automatic causal mode
    const autoClock = new ControllableClock();
    const autoStreamer = new SimulatedFrameStreamer(scenario, { clock: autoClock });
    const autoIngest = new FrameIngestionAdapter();
    const segmenter = new CausalAttemptSegmenter();
    const autoAttempts = [];
    const autoInsufficient = [];
    const seenAttemptIds = new Set();
    let duplicateDecisions = 0;

    const handleEvent = (ev) => {
      if (ev.type === "attempt_ready") {
        if (seenAttemptIds.has(ev.attemptId)) duplicateDecisions += 1;
        seenAttemptIds.add(ev.attemptId);
        const scored = scoreWithFrozenV3(ev.frames, templates);
        autoAttempts.push({
          attemptId: ev.attemptId,
          startSec: ev.startSec,
          endSec: ev.endSec,
          triggerReason: ev.triggerReason,
          frames: ev.frames.length,
          prediction: scored.decision.prediction,
          reason: scored.decision.reason,
        });
      } else if (ev.type === "insufficient_tracking") {
        autoInsufficient.push({
          attemptId: ev.attemptId,
          triggerReason: ev.triggerReason,
          frames: ev.frames.length,
        });
      }
    };

    autoStreamer.start({
      onFrame: (packet) => {
        const res = autoIngest.ingest(packet);
        if (!res.accepted) return;
        handleEvent(segmenter.push(res.frame, autoIngest.duplicateTimestampCount));
      },
      onComplete: () => {
        handleEvent(segmenter.forceFinalize("stream_end", autoIngest.duplicateTimestampCount));
      },
    });
    autoClock.runAll();

    const expectedWindows = scenario.scriptedWindows;
    const falseStarts = Math.max(0, autoAttempts.length - expectedWindows.length);
    const missedWindows = Math.max(0, expectedWindows.length - autoAttempts.length);

    let maxStartErrMs = 0;
    let maxEndErrMs = 0;
    const pairCount = Math.min(expectedWindows.length, autoAttempts.length);
    for (let i = 0; i < pairCount; i++) {
      maxStartErrMs = Math.max(maxStartErrMs, Math.abs(autoAttempts[i].startSec - expectedWindows[i].startSec) * 1000);
      maxEndErrMs = Math.max(maxEndErrMs, Math.abs(autoAttempts[i].endSec - expectedWindows[i].endSec) * 1000);
    }

    const manualPreds = manualResults.map((r) => r.prediction ?? `(${r.reason})`).join(", ");
    const autoPreds =
      autoAttempts.length > 0
        ? autoAttempts.map((r) => r.prediction ?? `(${r.reason})`).join(", ")
        : autoInsufficient.length > 0
          ? `(insufficient:${autoInsufficient.length})`
          : "(none)";

    rows.push({
      scenario: scenarioId,
      expected: expectedWindows.length ? expectedWindows.map((w) => w.label ?? "abstain").join(", ") : "none/insuff",
      manual: manualPreds,
      auto: autoPreds,
      falseStarts,
      missedWindows,
      duplicateDecisions,
      startErrMs: +maxStartErrMs.toFixed(1),
      endErrMs: +maxEndErrMs.toFixed(1),
    });
  }

  return rows;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("benchmark-live-segmentation.mjs")) {
  const rows = runSegmentationExperiment();
  console.log("Manual vs Automatic Causal Segmentation Experiment (Frozen V3, Synthetic Scenarios)");
  console.table(rows);
  const totalFalseStarts = rows.reduce((s, r) => s + r.falseStarts, 0);
  const totalMissed = rows.reduce((s, r) => s + r.missedWindows, 0);
  const totalDup = rows.reduce((s, r) => s + r.duplicateDecisions, 0);
  const maxStart = Math.max(...rows.map((r) => r.startErrMs));
  const maxEnd = Math.max(...rows.map((r) => r.endErrMs));
  console.log(
    `Totals: scenarios=${rows.length}, falseStarts=${totalFalseStarts}, missedWindows=${totalMissed}, duplicateDecisions=${totalDup}, maxStartErrMs=${maxStart}, maxEndErrMs=${maxEnd}`,
  );
}
