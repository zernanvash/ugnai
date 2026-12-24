import test from "node:test";
import assert from "node:assert/strict";
import { CameraSessionController } from "../lib/motion/cameraLifecycle.ts";
import {
  ControllableClock,
  FakeMediaStream,
  FakeMediaTrack,
  FakeStreamExtractor,
  SimulatedFrameStreamer,
  buildSimulatedScenario,
} from "../lib/motion/liveStreamAdapter.ts";
import {
  BoundedFrameBuffer,
  CausalAttemptSegmenter,
  FrameIngestionAdapter,
  assessTrackingQuality,
} from "../lib/motion/liveRecognitionPipeline.ts";
import { LiveNormalizer } from "../lib/motion/normalize.ts";
import { RecognitionWorkerClient } from "../lib/motion/recognitionWorkerClient.ts";
import {
  RECOGNITION_V3_CONFIG,
  extractV3Sequence,
  predictFromRanked,
  rankConcepts,
} from "../lib/motion/recognitionV3.mjs";
import { buildSyntheticClip } from "../lib/motion/syntheticClips.mjs";
import { runSegmentationExperiment } from "../scripts/benchmark-live-segmentation.mjs";

function makeMockV3Worker(clock, delayMs = 15) {
  let templates = [];
  let terminated = false;
  const worker = {
    onmessage: null,
    onerror: null,
    terminated: false,
    scoreCount: 0,
    postMessage(msg) {
      if (terminated) return;
      if (msg.type === "init") {
        templates = msg.templates.map((t) => ({
          conceptId: t.conceptId,
          sourceId: null,
          path: null,
          contentHash: null,
          signerId: null,
          vector: extractV3Sequence(t.frames, RECOGNITION_V3_CONFIG),
        }));
        clock.setTimeout(() => {
          if (!terminated) worker.onmessage?.({ data: { type: "ready", requestId: msg.requestId } });
        }, 5);
        return;
      }
      if (msg.type === "score") {
        worker.scoreCount += 1;
        clock.setTimeout(() => {
          if (terminated) return;
          const vector = extractV3Sequence(msg.query.frames, RECOGNITION_V3_CONFIG);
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
          worker.onmessage?.({
            data: {
              type: "result",
              requestId: msg.requestId,
              epoch: msg.epoch,
              ranked: ranked.ranked,
              decision,
              workerMs: 1.2,
            },
          });
        }, delayMs);
      }
    },
    terminate() {
      terminated = true;
      worker.terminated = true;
    },
  };
  return worker;
}

test("fake stream adapter integrates with CameraSessionController and releases tracks on cancel, retry, and Strict Mode remount", async () => {
  const clock = new ControllableClock();
  const controller = new CameraSessionController();

  // 1. Late-resolving startup cancelled before stream resolves
  let resolveLateStream;
  const lateTrack = new FakeMediaTrack("late-track");
  const lateStream = new FakeMediaStream([lateTrack]);
  const latePromise = controller.start({
    requestStream: () => new Promise((resolve) => { resolveLateStream = () => resolve(lateStream); }),
    createExtractor: () => new FakeStreamExtractor({ clock }),
  });

  // Cancel before stream resolves
  controller.stop();
  resolveLateStream();
  const lateRes = await latePromise;
  assert.equal(lateRes.status, "cancelled");
  assert.equal(lateTrack.stopped, true, "Late-resolving fake track must be stopped immediately");

  // 2. Normal startup entering extractor.init(), then rapid retry
  const track1 = new FakeMediaTrack("track-1");
  const extractor1 = new FakeStreamExtractor({ clock, initDelayMs: 20 });
  const p1 = controller.start({
    requestStream: async () => new FakeMediaStream([track1]),
    createExtractor: () => extractor1,
  });
  await Promise.resolve();

  const track2 = new FakeMediaTrack("track-2");
  const extractor2 = new FakeStreamExtractor({ clock, initDelayMs: 5 });
  const p2 = controller.start({
    requestStream: async () => new FakeMediaStream([track2]),
    createExtractor: () => extractor2,
  });

  // Flush microtasks so p2's requestStream resolves and schedules extractor2.init()
  await Promise.resolve();
  await Promise.resolve();
  clock.advanceBy(30);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.status, "cancelled");
  assert.equal(track1.stopped, true);
  assert.equal(extractor1.closed, true);
  assert.equal(r2.status, "ready");
  assert.equal(track2.stopped, false);
  assert.equal(extractor2.initialized, true);

  // 3. Dispose (simulating Strict Mode unmount) releases active track & extractor
  controller.dispose();
  assert.equal(track2.stopped, true);
  assert.equal(extractor2.closed, true);
});

test("FrameIngestionAdapter never double-normalizes pre-IK fixtures and normalizes raw frames once", () => {
  const adapter = new FrameIngestionAdapter(new LiveNormalizer());
  const clip = buildSyntheticClip("hello", 0.35);
  const firstFrame = clip.frames[0];
  const res = adapter.ingest({
    normalized: true,
    frame: { ...firstFrame, face: null, confidence: { ...firstFrame.confidence, face: 0 } },
    index: 0,
    receivedAtMs: 0,
  });
  assert.equal(res.accepted, true);
  assert.deepEqual(res.frame.rightHand[0], firstFrame.rightHand[0]);

  // Duplicate timestamp is rejected and counted
  const dup = adapter.ingest({
    normalized: true,
    frame: { ...firstFrame, face: null, confidence: { ...firstFrame.confidence, face: 0 } },
    index: 1,
    receivedAtMs: 8,
  });
  assert.equal(dup.accepted, false);
  assert.equal(dup.duplicateTimestamp, true);
  assert.equal(adapter.duplicateTimestampCount, 1);

  // Raw MediaPipe frame is normalized once
  adapter.reset();
  const rawPose = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  rawPose[11] = [0.35, 0.45, 0];
  rawPose[12] = [0.65, 0.45, 0];
  const rawHand = Array.from({ length: 21 }, (_, idx) => [0.4 + idx * 0.002, 0.35 - idx * 0.003, 0]);
  const rawRes = adapter.ingest({
    normalized: false,
    mirrored: true,
    raw: {
      t: 0.1,
      videoWidth: 1280,
      videoHeight: 720,
      pose: rawPose,
      leftHand: null,
      rightHand: rawHand,
      face: null,
      confidence: { pose: 0.95, left: 0, right: 0.92, face: 0 },
    },
    index: 0,
    receivedAtMs: 100,
  });
  assert.equal(rawRes.accepted, true);
  assert.ok(rawRes.frame.pose);
  assert.ok(rawRes.frame.rightHand);
  assert.notDeepEqual(rawRes.frame.rightHand[0], rawHand[0], "Raw frame should be normalized into signing space");
});

test("BoundedFrameBuffer caps memory and clears cleanly", () => {
  const buf = new BoundedFrameBuffer(20);
  const clip = buildSyntheticClip("hello", 0.35);
  for (let i = 0; i < 45; i++) {
    buf.push({ ...clip.frames[i % clip.frames.length], t: i / 24, face: null, confidence: { pose: 1, left: 0, right: 1, face: 0 } });
  }
  assert.equal(buf.length, 20);
  assert.equal(buf.droppedOverflowFrames, 25);
  buf.clear();
  assert.equal(buf.length, 0);
  assert.equal(buf.droppedOverflowFrames, 0);
});

test("RecognitionWorkerClient guarantees exact manual parity, zero stale results, zero canceled submissions, and clean termination", async () => {
  const clock = new ControllableClock();
  const mockWorker = makeMockV3Worker(clock, 25);
  const client = new RecognitionWorkerClient(mockWorker, clock);
  const templates = RECOGNITION_V3_CONFIG.concepts.flatMap((conceptId) =>
    [-1, 1].map((shift) => ({
      conceptId,
      frames: buildSyntheticClip(conceptId, shift).frames.map((f) => ({
        ...f,
        face: null,
        confidence: { ...f.confidence, face: 0 },
      })),
    })),
  );

  const initP = client.init(templates);
  clock.advanceBy(10);
  await initP;
  assert.equal(client.isReady, true);

  // Full-fixture manual parity across all 5 targets + ctrl_static_palm
  for (const kind of ["hello", "thanks", "one", "two", "three", "ctrl_static_palm"]) {
    const scenario = buildSimulatedScenario(kind);
    const scoreP = client.score(scenario.frames);
    clock.advanceBy(30);
    const res = await scoreP;
    assert.equal(res.status, "result");
    const expected = kind.startsWith("ctrl_") ? null : kind;
    assert.equal(res.data.decision.prediction, expected, `Expected ${expected} for ${kind}`);
  }

  // Rapid retries invalidate stale results
  const beforeCount = client.scoreSubmissions;
  const pStale = client.score(buildSimulatedScenario("hello").frames);
  clock.advanceBy(5); // still in flight
  const pLatest = client.score(buildSimulatedScenario("three").frames);
  clock.advanceBy(35);
  const [rStale, rLatest] = await Promise.all([pStale, pLatest]);
  assert.equal(rStale.status, "cancelled");
  assert.equal(rLatest.status, "result");
  assert.equal(rLatest.data.decision.prediction, "three");
  assert.equal(client.scoreSubmissions, beforeCount + 2);

  // Cancellation before submitting sends zero worker messages
  const countBeforeCancel = mockWorker.scoreCount;
  client.cancelPending();
  assert.equal(mockWorker.scoreCount, countBeforeCancel);

  // Dispose terminates worker
  client.dispose();
  assert.equal(mockWorker.terminated, true);
});

test("manual vs automatic segmentation experiment achieves zero false starts, zero missed windows, and zero duplicate decisions", () => {
  const rows = runSegmentationExperiment();
  assert.equal(rows.length, 15);
  for (const row of rows) {
    assert.equal(row.falseStarts, 0, `False start on ${row.scenario}`);
    assert.equal(row.missedWindows, 0, `Missed window on ${row.scenario}`);
    assert.equal(row.duplicateDecisions, 0, `Duplicate decision on ${row.scenario}`);
  }
  const byId = Object.fromEntries(rows.map((r) => [r.scenario, r]));
  for (const cid of ["hello", "thanks", "one", "two", "three"]) {
    assert.equal(byId[cid].manual, cid);
    assert.equal(byId[cid].auto, cid);
  }
  assert.equal(byId.held_handshape.auto, "two");
  assert.equal(byId.leading_trailing_rest.auto, "hello");
  assert.equal(byId.variable_fps.auto, "hello");
  assert.equal(byId.duplicate_timestamps.auto, "hello");
  assert.equal(byId.two_adjacent_attempts.auto, "hello, one");
  assert.ok(byId.ctrl_static_palm.auto.includes("max_distance"));
  assert.equal(byId.idle_only.auto, "(none)");
  assert.ok(byId.missing.auto.includes("insufficient"));
  assert.ok(byId.prolonged_gaps.auto.includes("insufficient"));
});
