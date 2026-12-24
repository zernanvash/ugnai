import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "../lib/db.mjs";
import { search, detail } from "../lib/dictionary.mjs";
import { NEIGHBORHOOD_PLACES } from "../lib/neighborhood.mjs";
import {
  assessLiveFraming,
  evaluatePracticeAttempt,
} from "../lib/motion/practiceCoach.ts";
import { CameraSessionController } from "../lib/motion/cameraLifecycle.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makePose(shoulderY = 0.58, shoulderSpan = 0.28, vis = 0.95) {
  const pts = Array.from({ length: 17 }, () => [0.5, 0.5, 0]);
  pts[11] = [0.5 + shoulderSpan / 2, shoulderY, 0];
  pts[12] = [0.5 - shoulderSpan / 2, shoulderY, 0];
  const poseVisibility = Array.from({ length: 17 }, () => vis);
  return { pose: pts, poseVisibility };
}

function makeHand(wristX, wristY, open = true) {
  const pts = Array.from({ length: 21 }, () => [wristX, wristY, 0]);
  const palmLen = 0.08;
  pts[0] = [wristX, wristY, 0];
  pts[9] = [wristX, wristY - palmLen, 0];
  const tipDist = open ? palmLen * 1.95 : palmLen * 0.95;
  for (const tipIdx of [8, 12, 16, 20]) {
    pts[tipIdx] = [wristX, wristY - tipDist, 0];
  }
  return pts;
}

function makeWaveSequence({
  frameCount = 24,
  side = "right",
  wristY = 0.42, // above shoulderY=0.58
  amplitudeX = 0.09,
  open = true,
  visibility = 0.95,
  dropEvery = 0,
} = {}) {
  const frames = [];
  for (let i = 0; i < frameCount; i++) {
    const t = i / 20;
    const phase = (i / Math.max(1, frameCount - 1)) * Math.PI * 2;
    const baseX = side === "right" ? 0.34 : 0.66;
    const wx = baseX + Math.sin(phase) * amplitudeX;
    const { pose, poseVisibility } = makePose(0.58, 0.28, visibility);
    const occluded = dropEvery > 0 && i % dropEvery !== 0;
    const hand = occluded ? null : makeHand(wx, wristY, open);
    frames.push({
      t,
      videoWidth: 640,
      videoHeight: 480,
      pose,
      poseVisibility,
      leftHand: side === "left" ? hand : null,
      rightHand: side === "right" ? hand : null,
      face: null,
      confidence: {
        pose: visibility,
        left: side === "left" && hand ? 0.9 : 0,
        right: side === "right" && hand ? 0.9 : 0,
        face: 0,
      },
    });
  }
  return frames;
}

test("assessLiveFraming returns clear bilingual cues for missing shoulders, missing hands, and ready framing", () => {
  assert.equal(assessLiveFraming(null).code, "no_frame");

  const lowVisPose = makePose(0.58, 0.28, 0.2);
  const noShoulders = assessLiveFraming({
    t: 0,
    pose: lowVisPose.pose,
    poseVisibility: lowVisPose.poseVisibility,
    leftHand: null,
    rightHand: null,
    face: null,
    confidence: { pose: 0.2, left: 0, right: 0, face: 0 },
  });
  assert.equal(noShoulders.ready, false);
  assert.equal(noShoulders.code, "missing_shoulders");

  const goodPose = makePose(0.58, 0.28, 0.95);
  const noHand = assessLiveFraming({
    t: 0.1,
    pose: goodPose.pose,
    poseVisibility: goodPose.poseVisibility,
    leftHand: null,
    rightHand: null,
    face: null,
    confidence: { pose: 0.95, left: 0, right: 0, face: 0 },
  });
  assert.equal(noHand.ready, false);
  assert.equal(noHand.code, "missing_hand");

  const edgeHand = assessLiveFraming({
    t: 0.2,
    pose: goodPose.pose,
    poseVisibility: goodPose.poseVisibility,
    leftHand: null,
    rightHand: makeHand(0.01, 0.45, true),
    face: null,
    confidence: { pose: 0.95, left: 0, right: 0.9, face: 0 },
  });
  assert.equal(edgeHand.ready, false);
  assert.equal(edgeHand.code, "hand_edge");

  const ready = assessLiveFraming({
    t: 0.3,
    pose: goodPose.pose,
    poseVisibility: goodPose.poseVisibility,
    leftHand: null,
    rightHand: makeHand(0.35, 0.45, true),
    face: null,
    confidence: { pose: 0.95, left: 0, right: 0.9, face: 0 },
  });
  assert.equal(ready.ready, true);
  assert.equal(ready.code, "ready");
});

test("evaluatePracticeAttempt abstains on unclear captures (too short, occluded, low light, stillness)", () => {
  const shortRes = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 4 }));
  assert.equal(shortRes.outcome, "unclear");
  assert.equal(shortRes.checkedFeatures.length, 0);

  const occludedRes = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 24, dropEvery: 4 }));
  assert.equal(occludedRes.outcome, "unclear");
  assert.equal(occludedRes.checkedFeatures.length, 0);

  const lowLightRes = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 24, visibility: 0.2 }));
  assert.equal(lowLightRes.outcome, "unclear");

  const stillRes = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 24, amplitudeX: 0.002 }));
  assert.equal(stillRes.outcome, "unclear");
  assert.equal(stillRes.checkedFeatures.length, 0);
});

test("evaluatePracticeAttempt accepts both right-handed and left-handed signing across slow and fast speeds", () => {
  const rightNormal = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 24, side: "right" }));
  assert.equal(rightNormal.outcome, "close_match");
  assert.equal(rightNormal.activeHand, "right");

  const leftNormal = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 24, side: "left" }));
  assert.equal(leftNormal.outcome, "close_match");
  assert.equal(leftNormal.activeHand, "left");

  const slowWave = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 48, side: "right" }));
  assert.equal(slowWave.outcome, "close_match");

  const fastWave = evaluatePracticeAttempt("hello", makeWaveSequence({ frameCount: 12, side: "left" }));
  assert.equal(fastWave.outcome, "close_match");

  // Never output percentages or linguistic validation claims
  for (const r of [rightNormal, leftNormal, slowWave, fastWave]) {
    assert.ok(!r.headlineEn.includes("%"));
    assert.ok(!r.detailEn.includes("%"));
    assert.ok(!/correct sign/i.test(r.headlineEn));
  }
});

test("evaluatePracticeAttempt gives one actionable cue for low hand, closed fist, or missing wave sweep", () => {
  const lowHand = evaluatePracticeAttempt("hello", makeWaveSequence({ wristY: 0.78, open: true, amplitudeX: 0.09 }));
  assert.equal(lowHand.outcome, "one_cue");
  assert.match(lowHand.headlineEn, /higher/i);

  const closedFist = evaluatePracticeAttempt("hello", makeWaveSequence({ wristY: 0.42, open: false, amplitudeX: 0.09 }));
  assert.equal(closedFist.outcome, "one_cue");
  assert.match(closedFist.headlineEn, /open your fingers/i);

  // Move vertically instead of laterally so it passes stillness check but fails lateral wave sweep
  const verticalFrames = makeWaveSequence({ frameCount: 24, wristY: 0.42, amplitudeX: 0.005 });
  for (let i = 0; i < verticalFrames.length; i++) {
    const dy = Math.sin((i / 23) * Math.PI * 2) * 0.06;
    verticalFrames[i].rightHand = makeHand(0.35, 0.42 + dy, true);
  }
  const noWave = evaluatePracticeAttempt("hello", verticalFrames);
  assert.equal(noWave.outcome, "one_cue");
  assert.match(noWave.headlineEn, /side-to-side/i);
});

test("evaluatePracticeAttempt rejects one-way linear drift, isolated tracking spikes, and low-confidence frames", () => {
  // Reproduced false positive #1 (Log 05): one-way linear drift (+0.18 * i / 23) with zero wave oscillation
  const linearDrift = makeWaveSequence({ frameCount: 24, amplitudeX: 0 });
  for (let i = 0; i < linearDrift.length; i++) {
    const dx = (0.18 * i) / 23;
    linearDrift[i].rightHand = linearDrift[i].rightHand.map(([x, y, z]) => [
      x + dx,
      y,
      z,
    ]);
  }
  const driftRes = evaluatePracticeAttempt("hello", linearDrift);
  assert.notEqual(
    driftRes.outcome,
    "close_match",
    "One-way linear drift must NOT earn close_match",
  );
  assert.equal(driftRes.outcome, "one_cue");
  assert.match(driftRes.headlineEn, /side-to-side|back and forth/i);

  // Reproduced false positive #2 (Log 05): still sequence with isolated +0.18 spike at frame 11
  const isolatedSpike = makeWaveSequence({ frameCount: 24, amplitudeX: 0 });
  isolatedSpike[11].rightHand = isolatedSpike[11].rightHand.map(([x, y, z]) => [
    x + 0.18,
    y,
    z,
  ]);
  const spikeRes = evaluatePracticeAttempt("hello", isolatedSpike);
  assert.equal(
    spikeRes.outcome,
    "unclear",
    "Isolated tracking spike on still hand must abstain as unclear",
  );
  assert.equal(spikeRes.checkedFeatures.length, 0);

  // Low hand tracking confidence should abstain as unclear
  const lowConf = makeWaveSequence({ frameCount: 24, side: "right" });
  for (const f of lowConf) {
    f.confidence.right = 0.2;
  }
  const lowConfRes = evaluatePracticeAttempt("hello", lowConf);
  assert.equal(lowConfRes.outcome, "unclear");
  assert.equal(lowConfRes.checkedFeatures.length, 0);

  // Erratic alternating spikes across half the frames must abstain as unclear
  const jittery = makeWaveSequence({ frameCount: 24, amplitudeX: 0 });
  for (let i = 0; i < jittery.length; i++) {
    if (i % 2 === 1) {
      jittery[i].rightHand = jittery[i].rightHand.map(([x, y, z]) => [
        x + 0.22,
        y,
        z,
      ]);
    }
  }
  const jitterRes = evaluatePracticeAttempt("hello", jittery);
  assert.equal(jitterRes.outcome, "unclear");
  assert.equal(jitterRes.checkedFeatures.length, 0);
});

test("evaluatePracticeAttempt abstains on two-frame and three-frame tracking jumps across all offsets on both hands", () => {
  for (const side of ["right", "left"]) {
    const handKey = side === "right" ? "rightHand" : "leftHand";
    for (let start = 0; start <= 22; start++) {
      const frames = makeWaveSequence({ frameCount: 24, side, amplitudeX: 0 });
      for (const idx of [start, start + 1]) {
        frames[idx][handKey] = frames[idx][handKey].map(([x, y, z]) => [
          x + 0.18,
          y,
          z,
        ]);
      }
      const res = evaluatePracticeAttempt("hello", frames);
      assert.equal(
        res.outcome,
        "unclear",
        `2-frame jump (${side}, offset ${start}) must abstain as unclear, got ${res.outcome}`,
      );
      assert.equal(res.checkedFeatures.length, 0);
    }

    // Also test a 3-frame boxcar jump and a smaller 2-frame jump (+0.09)
    const threeFrameJump = makeWaveSequence({ frameCount: 24, side, amplitudeX: 0 });
    for (const idx of [10, 11, 12]) {
      threeFrameJump[idx][handKey] = threeFrameJump[idx][handKey].map(([x, y, z]) => [
        x + 0.18,
        y,
        z,
      ]);
    }
    assert.equal(evaluatePracticeAttempt("hello", threeFrameJump).outcome, "unclear");

    const smallTwoFrameJump = makeWaveSequence({ frameCount: 24, side, amplitudeX: 0 });
    for (const idx of [10, 11]) {
      smallTwoFrameJump[idx][handKey] = smallTwoFrameJump[idx][handKey].map(([x, y, z]) => [
        x + 0.09,
        y,
        z,
      ]);
    }
    const smallRes = evaluatePracticeAttempt("hello", smallTwoFrameJump);
    assert.notEqual(
      smallRes.outcome,
      "close_match",
      `Small 2-frame jump (${side}) must never earn close_match`,
    );
  }
});

test("evaluatePracticeAttempt preserves natural fast waves at multiple offsets and variable frame intervals on both hands", () => {
  for (const side of ["right", "left"]) {
    // Embedded 12-frame fast waves at offsets 0, 6, 12 inside 24-frame stationary clip (Log 07 controls)
    for (const offset of [0, 6, 12]) {
      const base = makeWaveSequence({ frameCount: 24, side, amplitudeX: 0 });
      const fast = makeWaveSequence({ frameCount: 12, side, amplitudeX: 0.09 });
      for (let i = 0; i < 12; i++) {
        base[offset + i] = { ...fast[i] };
      }
      for (let i = 0; i < base.length; i++) {
        base[i].t = i / 20;
      }
      const res = evaluatePracticeAttempt("hello", base);
      assert.equal(
        res.outcome,
        "close_match",
        `Valid 12-frame fast wave (${side}, offset ${offset}) must remain close_match, got ${res.outcome}`,
      );
    }

    // Variable frame intervals (jittery webcam cadence: 30ms, 50ms, 85ms)
    const variableWave = makeWaveSequence({ frameCount: 18, side, amplitudeX: 0.09 });
    const dts = [0.03, 0.05, 0.085, 0.04, 0.075, 0.035];
    let t = 0;
    for (let i = 0; i < variableWave.length; i++) {
      variableWave[i].t = Number(t.toFixed(4));
      t += dts[i % dts.length];
    }
    const varRes = evaluatePracticeAttempt("hello", variableWave);
    assert.equal(
      varRes.outcome,
      "close_match",
      `Variable-interval wave (${side}) must remain close_match, got ${varRes.outcome}`,
    );

    // Variable frame intervals with a 2-frame jump must still abstain
    const variableJump = makeWaveSequence({ frameCount: 18, side, amplitudeX: 0 });
    const handKey = side === "right" ? "rightHand" : "leftHand";
    t = 0;
    for (let i = 0; i < variableJump.length; i++) {
      variableJump[i].t = Number(t.toFixed(4));
      t += dts[i % dts.length];
    }
    for (const idx of [7, 8]) {
      variableJump[idx][handKey] = variableJump[idx][handKey].map(([x, y, z]) => [
        x + 0.18,
        y,
        z,
      ]);
    }
    const varJumpRes = evaluatePracticeAttempt("hello", variableJump);
    assert.equal(
      varJumpRes.outcome,
      "unclear",
      `Variable-interval 2-frame jump (${side}) must abstain as unclear, got ${varJumpRes.outcome}`,
    );
  }
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeFakeStream() {
  let stopped = 0;
  const tracks = [
    {
      stop() {
        stopped += 1;
      },
    },
  ];
  return {
    stream: { getTracks: () => tracks },
    get stoppedCount() {
      return stopped;
    },
  };
}

test("CameraSessionController stops late-resolving getUserMedia tracks after exit", async () => {
  const ctrl = new CameraSessionController();
  const pendingStream = deferred();
  const fake = makeFakeStream();
  let extractorCreated = 0;

  const startPromise = ctrl.start({
    requestStream: () => pendingStream.promise,
    createExtractor: () => {
      extractorCreated += 1;
      return { init: async () => {}, close: () => {} };
    },
  });

  // User exits / unmounts before camera permission resolves
  ctrl.dispose();
  pendingStream.resolve(fake.stream);

  const result = await startPromise;
  assert.equal(result.status, "cancelled");
  assert.equal(fake.stoppedCount, 1, "Late-resolving stream track MUST be stopped immediately");
  assert.equal(extractorCreated, 0, "Extractor must not be created after cancellation");
  assert.equal(ctrl.stream, null);
});

test("CameraSessionController closes late-resolving extractor and stops stream tracks after exit", async () => {
  const ctrl = new CameraSessionController();
  const fake = makeFakeStream();
  const pendingInit = deferred();
  let closedCount = 0;

  const startPromise = ctrl.start({
    requestStream: async () => fake.stream,
    createExtractor: () => ({
      init: () => pendingInit.promise,
      close: () => {
        closedCount += 1;
      },
    }),
  });

  // Allow requestStream microtask to finish so extractor.init is in-flight
  await new Promise((r) => setTimeout(r, 10));
  ctrl.dispose();
  pendingInit.resolve();

  const result = await startPromise;
  assert.equal(result.status, "cancelled");
  assert.ok(fake.stoppedCount >= 1, "Stream track must be stopped when disposed during init");
  assert.equal(closedCount, 1, "Late-resolving extractor must be closed immediately");
  assert.equal(ctrl.extractor, null);
});

test("CameraSessionController retry invalidates stale pending start and prevents stale callbacks", async () => {
  const ctrl = new CameraSessionController();
  const firstPending = deferred();
  const firstFake = makeFakeStream();
  const secondFake = makeFakeStream();
  let secondClosed = 0;

  const firstStart = ctrl.start({
    requestStream: () => firstPending.promise,
    createExtractor: () => ({ init: async () => {}, close: () => {} }),
  });

  // User retries before first getUserMedia resolves
  const secondStart = ctrl.start({
    requestStream: async () => secondFake.stream,
    createExtractor: () => ({
      init: async () => {},
      close: () => {
        secondClosed += 1;
      },
    }),
  });

  const secondResult = await secondStart;
  assert.equal(secondResult.status, "ready");
  assert.equal(ctrl.isCurrent(secondResult.token), true);

  // Now the first (stale) getUserMedia finally resolves
  firstPending.resolve(firstFake.stream);
  const firstResult = await firstStart;

  assert.equal(firstResult.status, "cancelled");
  assert.equal(ctrl.isCurrent(firstResult.token), false);
  assert.equal(firstFake.stoppedCount, 1, "Stale stream track must be stopped");
  assert.equal(secondFake.stoppedCount, 0, "Active retry stream must remain alive");
  assert.equal(ctrl.stream, secondFake.stream);

  // Cleanup final active session
  ctrl.dispose();
  assert.equal(secondFake.stoppedCount, 1);
  assert.equal(secondClosed, 1);
});

test("neighborhood place filter, camera-pilot filter, and bilingual search open the same hello entry", async () => {
  const db = connect("", ":memory:");
  await db.script(fs.readFileSync(path.join(__dirname, "..", "db", "001.sql"), "utf8"));
  await db.script(fs.readFileSync(path.join(__dirname, "..", "db", "demo.sql"), "utf8"));

  assert.equal(NEIGHBORHOOD_PLACES.length, 6);

  const fromPlasa = await search(db, "", "", "", 1, { place: "plasa" });
  const fromPilotOnly = await search(db, "", "", "", 1, { practiceOnly: true });
  const fromSearch = await search(db, "Kumusta", "", "", 1);

  assert.ok(fromPlasa.some((r) => r.id === "hello"));
  assert.deepEqual(
    fromPilotOnly.map((r) => r.id),
    ["hello"],
  );
  assert.ok(fromSearch.some((r) => r.id === "hello"));

  const entry = await detail(db, "hello");
  assert.equal(entry.id, "hello");
  assert.equal(entry.placeId, "plasa");
  assert.equal(entry.pilotPractice, true);
  assert.equal(entry.pilot.watch.privatePilotEnabled, true);
  assert.equal(entry.pilot.watch.publicEnabled, false);

  await db.close();
});

test("invalid palm geometry and missing confidence cannot earn a movement verdict", () => {
  for (const fault of ["palm", "confidence", "time"]) {
    const frames = makeWaveSequence();
    for (const f of frames) {
      if (fault === "palm") f.rightHand[9] = f.rightHand[0];
      if (fault === "confidence") f.confidence.right = NaN;
      if (fault === "time") f.t = 0;
    }
    const result = evaluatePracticeAttempt("hello", frames);
    assert.equal(result.outcome, "unclear", fault);
    assert.deepEqual(result.checkedFeatures, []);
  }
});

test("a tracking gap cannot connect two partial waves", () => {
  const frames = makeWaveSequence();
  for (const frame of frames.slice(12)) frame.t += 1;
  assert.equal(evaluatePracticeAttempt("hello", frames).outcome, "unclear");
});
