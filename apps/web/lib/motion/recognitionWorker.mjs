// Browser Module Web Worker for UGN.AI Recognition Engine V3.
// Imports pure recognitionV3.mjs directly (zero Node-only imports, zero polyfills).
// Offline/synthetic readiness harness only; not wired to any public or learner route.
import {
  RECOGNITION_V3_CONFIG,
  extractV3Sequence,
  predictFromRanked,
  rankConcepts,
} from "./recognitionV3.mjs";

let config = RECOGNITION_V3_CONFIG;
let templates = [];
let initialized = false;
let latestEpoch = 0;
let pendingJob = null;
let processing = false;

function processNext() {
  if (processing || !pendingJob) return;
  const job = pendingJob;
  pendingJob = null;
  processing = true;

  try {
    if (job.epoch < latestEpoch) {
      self.postMessage({
        type: "dropped",
        requestId: job.requestId,
        epoch: job.epoch,
        reason: "stale_epoch",
      });
      return;
    }

    const t0 = performance.now();
    const vector = Array.isArray(job.query?.frames)
      ? extractV3Sequence(job.query.frames, config)
      : job.query?.vector ?? null;

    const queryObj = {
      sourceId: job.query?.sourceId ?? null,
      path: job.query?.path ?? null,
      contentHash: job.query?.contentHash ?? null,
      signerId: job.query?.signerId ?? null,
      vector,
    };

    const ranked = rankConcepts(queryObj, templates, {
      k: config.matching.k,
      selectionMode: config.matching.selectionMode,
      minCompetingClasses: config.matching.minCompetingClasses,
      exclusions: config.exclusions,
    });
    const decision = predictFromRanked(ranked, {
      maxDistance: config.matching.maxDistance,
      ratioLimit: config.matching.ratioLimit,
      tieEpsilon: config.matching.tieEpsilon,
    });
    const workerMs = performance.now() - t0;

    if (job.epoch < latestEpoch) {
      self.postMessage({
        type: "dropped",
        requestId: job.requestId,
        epoch: job.epoch,
        reason: "stale_epoch_after_score",
      });
      return;
    }

    self.postMessage({
      type: "result",
      requestId: job.requestId,
      epoch: job.epoch,
      vector: job.includeVector ? vector : undefined,
      ranked: ranked.ranked,
      rankedStatus: ranked.status,
      rankedReason: ranked.reason,
      decision,
      workerMs,
    });
  } catch (err) {
    self.postMessage({
      type: "error",
      requestId: job.requestId,
      epoch: job.epoch,
      error: String(err?.message ?? err),
    });
  } finally {
    processing = false;
    if (pendingJob) {
      queueMicrotask(processNext);
    }
  }
}

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    const t0 = performance.now();
    config = RECOGNITION_V3_CONFIG;
    templates = (Array.isArray(msg.templates) ? msg.templates : []).map((tpl) => ({
      conceptId: tpl.conceptId,
      sourceId: tpl.sourceId ?? null,
      path: tpl.path ?? null,
      contentHash: tpl.contentHash ?? null,
      signerId: tpl.signerId ?? null,
      vector: Array.isArray(tpl.frames) ? extractV3Sequence(tpl.frames, config) : tpl.vector ?? null,
    }));
    initialized = true;
    latestEpoch = 0;
    pendingJob = null;
    self.postMessage({
      type: "ready",
      requestId: msg.requestId,
      configVersion: config.version,
      templateCount: templates.length,
      initMs: performance.now() - t0,
    });
    return;
  }

  if (msg.type === "ping") {
    self.postMessage({ type: "pong", requestId: msg.requestId, initialized });
    return;
  }

  if (msg.type === "score") {
    if (!initialized) {
      self.postMessage({
        type: "error",
        requestId: msg.requestId,
        epoch: msg.epoch ?? 0,
        error: "worker_not_initialized",
      });
      return;
    }
    const epoch = Number.isFinite(msg.epoch) ? msg.epoch : ++latestEpoch;
    if (epoch < latestEpoch) {
      self.postMessage({
        type: "dropped",
        requestId: msg.requestId,
        epoch,
        reason: "stale_epoch",
      });
      return;
    }
    latestEpoch = epoch;
    // Bounded pending queue (maxPending = 1): supersede any queued older job.
    if (pendingJob) {
      self.postMessage({
        type: "dropped",
        requestId: pendingJob.requestId,
        epoch: pendingJob.epoch,
        reason: "superseded_by_newer_job",
      });
    }
    pendingJob = {
      requestId: msg.requestId,
      epoch,
      query: msg.query,
      includeVector: Boolean(msg.includeVector),
    };
    // Defer via macrotask so synchronous bursts of messages coalesce cleanly.
    setTimeout(processNext, 0);
  }
});
