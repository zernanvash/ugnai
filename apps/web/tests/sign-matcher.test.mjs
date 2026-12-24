import test from "node:test";
import assert from "node:assert/strict";
import {
  clipContentHash,
  computeThumbOpposition,
  distance,
  selectHandTrack,
  sequence,
  trimLeadingTrailingRest,
} from "../scripts/sign-sequence.mjs";
import {
  buildConfusionMatrix,
  filterConsistentPeers,
  isExcludedTemplate,
  matchMultiReference,
  rankConcepts,
  summarizeRecords,
  sweepThresholds,
} from "../scripts/sign-matcher.mjs";

function makeHand({ x = 0, z = 0, thumbExtended = true, indexExtended = true, middleExtended = true, ringExtended = false, pinkyExtended = false } = {}) {
  const hand = Array.from({ length: 21 }, () => [x, 0, z]);
  // Wrist (0), MCPs (5,9,13,17)
  hand[0] = [x, 0, z];
  hand[5] = [x - 0.3, 0, z + 1.0];
  hand[9] = [x, 0, z + 1.0];
  hand[13] = [x + 0.3, 0, z + 1.0];
  hand[17] = [x + 0.6, 0, z + 1.0];

  // Thumb (1-2-3-4)
  hand[1] = [x - 0.3, 0, z + 0.3];
  hand[2] = [x - 0.5, 0, z + 0.6];
  if (thumbExtended) {
    hand[3] = [x - 0.8, 0, z + 0.95];
    hand[4] = [x - 1.1, 0, z + 1.3];
  } else {
    // Folded across palm
    hand[3] = [x - 0.35, 0, z + 0.75];
    hand[4] = [x + 0.1, 0, z + 0.65];
  }

  const setFinger = (mcpIdx, extended) => {
    const [mx, , mz] = hand[mcpIdx];
    if (extended) {
      hand[mcpIdx + 1] = [mx, 0, mz + 0.45];
      hand[mcpIdx + 2] = [mx, 0, mz + 0.85];
      hand[mcpIdx + 3] = [mx, 0, mz + 1.2];
    } else {
      hand[mcpIdx + 1] = [mx, 0.25, mz + 0.15];
      hand[mcpIdx + 2] = [mx, 0.2, mz - 0.2];
      hand[mcpIdx + 3] = [mx, 0.05, mz - 0.45];
    }
  };
  setFinger(5, indexExtended);
  setFinger(9, middleExtended);
  setFinger(13, ringExtended);
  setFinger(17, pinkyExtended);
  return hand;
}

function makeClip(length, frameFn) {
  const frames = [];
  for (let i = 0; i < length; i++) {
    const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
    pose[11] = [-5, 0, 0];
    pose[12] = [5, 0, 0];
    const spec = frameFn(i, length);
    frames.push({
      t: i / 24,
      pose,
      leftHand: spec.leftHand ?? null,
      rightHand: spec.rightHand ?? null,
      confidence: {
        pose: spec.poseConf ?? 1,
        left: spec.leftHand ? (spec.leftConf ?? 1) : 0,
        right: spec.rightHand ? (spec.rightConf ?? 1) : 0,
      },
    });
  }
  return { frames };
}

test("duplicate exclusion blocks matching sourceId, path, contentHash, and signerId", () => {
  const clip = makeClip(12, (i) => ({ rightHand: makeHand({ x: i * 0.1, z: 1 }) }));
  const vec = sequence(clip.frames);
  const hash = clipContentHash(clip);

  const query = {
    sourceId: "clips/1/a.mov",
    path: "fsl-105/1__a.json",
    contentHash: hash,
    signerId: "signer-07",
    vector: vec,
  };

  assert.equal(isExcludedTemplate({ sourceId: "CLIPS/1/A.MOV", path: "other.json", contentHash: "x" }, query), true);
  assert.equal(isExcludedTemplate({ sourceId: "other.mov", path: "fsl-105\\1__a.json", contentHash: "x" }, query), true);
  assert.equal(isExcludedTemplate({ sourceId: "renamed.mov", path: "renamed.json", contentHash: hash }, query), true);
  assert.equal(isExcludedTemplate({ sourceId: "diff.mov", path: "diff.json", contentHash: "y", signerId: "SIGNER-07" }, query), true);
  assert.equal(isExcludedTemplate({ sourceId: "diff.mov", path: "diff.json", contentHash: "y", signerId: "signer-08" }, query), false);
});

test("deterministic ranking, k=2 fallback counting, tie rejection, and missing competing classes", () => {
  const vA1 = [[0, 0], [0, 0]];
  const vA2 = [[0.04, 0], [0.04, 0]];
  const vB1 = [[0.5, 0], [0.5, 0]];
  const query = { sourceId: "q", path: "q", contentHash: "hq", vector: [[0.01, 0], [0.01, 0]] };

  const templates = [
    { conceptId: "beta", sourceId: "b1", path: "b1", contentHash: "hb1", vector: vB1 },
    { conceptId: "alpha", sourceId: "a2", path: "a2", contentHash: "ha2", vector: vA2 },
    { conceptId: "alpha", sourceId: "a1", path: "a1", contentHash: "ha1", vector: vA1 },
  ];

  const r1 = matchMultiReference(query, templates, { k: 2 });
  const r2 = matchMultiReference(query, [...templates].reverse(), { k: 2 });
  assert.equal(r1.prediction, "alpha");
  assert.equal(r2.prediction, "alpha");
  assert.deepEqual(r1.ranked, r2.ranked);
  assert.equal(r1.fallbacksUsed, 1); // beta only has 1 template -> fallback counted

  // Exact tie between two distinct concepts must abstain
  const tieQuery = { sourceId: "qt", path: "qt", contentHash: "hqt", vector: [[0.25, 0], [0.25, 0]] };
  const tieTemplates = [
    { conceptId: "alpha", sourceId: "a1", path: "a1", contentHash: "ha1", vector: [[0.15, 0], [0.15, 0]] },
    { conceptId: "beta", sourceId: "b1", path: "b1", contentHash: "hb1", vector: [[0.35, 0], [0.35, 0]] },
  ];
  const tieRes = matchMultiReference(tieQuery, tieTemplates, { k: 2, maxDistance: 0.35, ratioLimit: 0.8 });
  assert.equal(tieRes.prediction, null);
  assert.equal(tieRes.outcome, "abstained");
  assert.equal(tieRes.reason, "tie");

  // Only one competing class left after exclusion -> insufficient
  const singleClass = matchMultiReference(
    { sourceId: "a1", path: "a1", contentHash: "ha1", vector: vA1 },
    [
      { conceptId: "alpha", sourceId: "a1", path: "a1", contentHash: "ha1", vector: vA1 },
      { conceptId: "beta", sourceId: "b1", path: "b1", contentHash: "hb1", vector: vB1 },
    ],
    { k: 2 },
  );
  assert.equal(singleClass.prediction, null);
  assert.equal(singleClass.outcome, "insufficient");
  assert.equal(singleClass.reason, "missing_competing_classes");
});

test("two neighbors sharing a label still reject an unrelated motion", () => {
  // Two templates for "hello" sit near [0, 0] and [0.05, 0]; "thanks" sits at [2.0, 0].
  // An unrelated motion at [0.8, 0] is closest to both "hello" neighbors (and passes ratio 0.8/1.2 = 0.67 < 0.8),
  // so it MUST be rejected by maxDistance (0.35), NOT accepted just because two neighbors agree.
  const templates = [
    { conceptId: "hello", sourceId: "h1", path: "h1", contentHash: "hh1", vector: [[0.0, 0], [0.0, 0]] },
    { conceptId: "hello", sourceId: "h2", path: "h2", contentHash: "hh2", vector: [[0.05, 0], [0.05, 0]] },
    { conceptId: "thanks", sourceId: "t1", path: "t1", contentHash: "ht1", vector: [[2.0, 0], [2.0, 0]] },
    { conceptId: "thanks", sourceId: "t2", path: "t2", contentHash: "ht2", vector: [[2.05, 0], [2.05, 0]] },
  ];
  const unrelatedQuery = { sourceId: "u1", path: "u1", contentHash: "hu1", vector: [[0.8, 0], [0.8, 0]] };
  const res = matchMultiReference(unrelatedQuery, templates, { k: 2, maxDistance: 0.35, ratioLimit: 0.8 });
  assert.equal(res.prediction, null);
  assert.equal(res.outcome, "abstained");
  assert.equal(res.reason, "max_distance");
});

test("invalid input, low confidence, and tracking gaps return insufficient", () => {
  const validTpl = [
    { conceptId: "a", sourceId: "a1", path: "a1", contentHash: "ha1", vector: [[0, 0], [0, 0]] },
    { conceptId: "b", sourceId: "b1", path: "b1", contentHash: "hb1", vector: [[1, 0], [1, 0]] },
  ];
  for (const badVec of [null, [], [[NaN, 0]], [[0, 0, 0]]]) {
    const res = matchMultiReference({ sourceId: "q", path: "q", contentHash: "hq", vector: badVec }, validTpl);
    assert.equal(res.outcome, "insufficient");
    assert.equal(res.prediction, null);
  }

  // Low confidence and mid-clip gap break the continuous track -> sequence returns null
  const lowConf = makeClip(12, () => ({ rightHand: makeHand(), rightConf: 0.2 }));
  assert.equal(sequence(lowConf.frames), null);

  const gapped = makeClip(13, (i) => ({ rightHand: i === 6 ? null : makeHand() }));
  assert.equal(sequence(gapped.frames), null);
});

test("mirrored hands and different signing speeds preserve match fidelity", () => {
  const rightWave = makeClip(16, (i) => ({
    rightHand: makeHand({ x: 2 + Math.sin((i / 15) * Math.PI * 2) * 1.2, z: 2 }),
  }));
  const leftMirroredWave = makeClip(16, (i) => ({
    leftHand: makeHand({ x: 2 + Math.sin((i / 15) * Math.PI * 2) * 1.2, z: 2 }).map(([x, y, z]) => [-x, y, z]),
  }));
  const slowWave = makeClip(32, (i) => ({
    rightHand: makeHand({ x: 2 + Math.sin((Math.floor(i / 2) / 15) * Math.PI * 2) * 1.2, z: 2 }),
  }));

  const sRight = sequence(rightWave.frames, { thumbFeature: true });
  const sLeft = sequence(leftMirroredWave.frames, { thumbFeature: true });
  const sSlow = sequence(slowWave.frames, { thumbFeature: true });

  assert.ok(sRight && sLeft && sSlow);
  assert.ok(distance(sRight, sLeft) < 1e-6);
  assert.ok(distance(sRight, sSlow) < 1e-6);
});

test("thumb feature separates distinct Two-like vs Three-like finger patterns", () => {
  const twoClip = makeClip(12, () => ({
    rightHand: makeHand({ x: 1, z: 1, thumbExtended: false, indexExtended: true, middleExtended: true }),
  }));
  const threeClip = makeClip(12, () => ({
    rightHand: makeHand({ x: 1, z: 1, thumbExtended: true, indexExtended: true, middleExtended: true }),
  }));

  const dWithoutThumb = distance(
    sequence(twoClip.frames, { thumbFeature: false }),
    sequence(threeClip.frames, { thumbFeature: false }),
  );
  const dWithThumb = distance(
    sequence(twoClip.frames, { thumbFeature: true }),
    sequence(threeClip.frames, { thumbFeature: true }),
  );
  assert.ok(dWithThumb > dWithoutThumb * 1.8, `Expected thumb feature to clearly widen separation (${dWithThumb} vs ${dWithoutThumb})`);
});

test("active-hand selection chooses moving raised hand over longer static base hand", () => {
  // Left hand visible 20 frames, low & static. Right hand visible 12 frames, higher & actively moving.
  const clip = makeClip(20, (i) => ({
    leftHand: makeHand({ x: -2, z: -4, indexExtended: true, middleExtended: false }),
    rightHand: i >= 4 && i < 16 ? makeHand({ x: 2 + (i - 4) * 0.6, z: 2 }) : null,
  }));

  assert.equal(selectHandTrack(clip.frames, "longest")?.side, "left");
  assert.equal(selectHandTrack(clip.frames, "active")?.side, "right");
});

test("confusion matrix reconciles row totals and separates abstained vs insufficient", () => {
  const concepts = ["hello", "thanks"];
  const records = [
    { expected: "hello", prediction: "hello", outcome: "predicted" },
    { expected: "hello", prediction: null, outcome: "abstained" },
    { expected: "thanks", prediction: null, outcome: "insufficient" },
    { expected: null, prediction: "hello", outcome: "predicted" },
    { expected: null, prediction: null, outcome: "abstained" },
  ];
  const matrix = buildConfusionMatrix(records, concepts);
  assert.equal(matrix.hello.hello, 1);
  assert.equal(matrix.hello.abstained, 1);
  assert.equal(matrix.hello.total, 2);
  assert.equal(matrix.thanks.insufficient, 1);
  assert.equal(matrix.thanks.total, 1);
  assert.equal(matrix.other.hello, 1);
  assert.equal(matrix.other.abstained, 1);
  assert.equal(matrix.other.total, 2);

  const summary = summarizeRecords(records);
  assert.equal(summary.targetCorrect, 1);
  assert.equal(summary.targetTotal, 3);
  assert.equal(summary.controlFalseAccept, 1);
  assert.equal(summary.controlTotal, 2);

  // Threshold sweep returns sorted points
  const rankedRecords = [
    {
      expected: "hello",
      rankedResult: rankConcepts(
        { sourceId: "q1", path: "q1", contentHash: "h1", vector: [[0, 0]] },
        [
          { conceptId: "hello", sourceId: "t1", path: "t1", contentHash: "ht1", vector: [[0.1, 0]] },
          { conceptId: "thanks", sourceId: "t2", path: "t2", contentHash: "ht2", vector: [[0.5, 0]] },
        ],
      ),
    },
  ];
  const sweep = sweepThresholds(rankedRecords, { ratioLimit: 0.8 });
  assert.ok(sweep.length >= 1);
  assert.ok(sweep.some((p) => p.targetCorrect === 1));
});

test("V3 bodyNorm bounds extreme height offsets while preserving location and real vertical motion", () => {
  // Static holds at z=+0.5 vs z=+7.5 (extreme shoulder-width height shift)
  const lowHold = makeClip(12, () => ({ rightHand: makeHand({ x: 1, z: 0.5 }) }));
  const highHold = makeClip(12, () => ({ rightHand: makeHand({ x: 1, z: 7.5 }) }));
  const sweep = makeClip(12, (i) => ({ rightHand: makeHand({ x: 1, z: -2.0 + (i / 11) * 5.0 }) }));

  const dRaw = distance(sequence(lowHold.frames), sequence(highHold.frames));
  const dNorm = distance(
    sequence(lowHold.frames, { bodyNorm: true }),
    sequence(highHold.frames, { bodyNorm: true }),
  );
  assert.ok(dNorm < dRaw, `Expected bounded bodyNorm to reduce extreme static offset (${dNorm} vs ${dRaw})`);
  // Location-sensitive control: low (-4) vs high (+4) still separated cleanly
  const veryLow = makeClip(12, () => ({ rightHand: makeHand({ x: 1, z: -4.0 }) }));
  const veryHigh = makeClip(12, () => ({ rightHand: makeHand({ x: 1, z: 4.0 }) }));
  const dLoc = distance(
    sequence(veryLow.frames, { bodyNorm: true }),
    sequence(veryHigh.frames, { bodyNorm: true }),
  );
  assert.ok(dLoc > 0.25, `Expected bodyNorm to preserve high vs low signing space (${dLoc})`);

  // Real vertical motion must remain clearly separated from a static hold at the same median height
  const midStatic = makeClip(12, () => ({ rightHand: makeHand({ x: 1, z: 0.5 }) }));
  const dMotion = distance(
    sequence(midStatic.frames, { bodyNorm: true }),
    sequence(sweep.frames, { bodyNorm: true }),
  );
  assert.ok(dMotion > 0.05, `Expected real vertical sweep to differ from static hold (${dMotion})`);
});

test("V3 thumbOpposition separates Two vs Three, preserves mirror symmetry, and rejects degenerate palms", () => {
  const twoR = makeClip(12, () => ({
    rightHand: makeHand({ x: 2, z: 1, thumbExtended: false, indexExtended: true, middleExtended: true }),
  }));
  const twoL = makeClip(12, () => ({
    leftHand: makeHand({ x: 2, z: 1, thumbExtended: false, indexExtended: true, middleExtended: true }).map(([x, y, z]) => [-x, y, z]),
  }));
  const threeR = makeClip(12, () => ({
    rightHand: makeHand({ x: 2, z: 1, thumbExtended: true, indexExtended: true, middleExtended: true }),
  }));

  const v3Opts = { handSelection: "active", thumbFeature: true, twoHandFlag: true, bodyNorm: true, thumbOpposition: true };
  const sTwoR = sequence(twoR.frames, v3Opts);
  const sTwoL = sequence(twoL.frames, v3Opts);
  const sThreeR = sequence(threeR.frames, v3Opts);

  assert.ok(sTwoR && sTwoL && sThreeR);
  assert.ok(distance(sTwoR, sTwoL) < 1e-6, "Mirrored left/right hands must match under V3 features");

  const dV2 = distance(
    sequence(twoR.frames, { handSelection: "active", thumbFeature: true, twoHandFlag: true }),
    sequence(threeR.frames, { handSelection: "active", thumbFeature: true, twoHandFlag: true }),
  );
  const dV3 = distance(sTwoR, sThreeR);
  assert.ok(dV3 > dV2 * 1.25, `Expected V3 thumbOpposition to clearly widen Two vs Three (${dV3} vs ${dV2})`);

  // Degenerate palm (collinear 0->9 and 5->17) must be rejected cleanly
  const degenHand = makeHand();
  degenHand[17] = [...degenHand[5]];
  assert.equal(computeThumbOpposition(degenHand, 1), null);
});

test("V3 temporal trimming removes sustained leading/trailing rest but preserves static holds", () => {
  // Static hold: 24 identical frames -> must NOT be trimmed
  const staticRows = Array.from({ length: 24 }, (_, i) => [0.2, 0.3, 5, 5, 120, 120, i]);
  assert.equal(trimLeadingTrailingRest(staticRows).length, 24);

  // Dynamic clip with 5 leading low rest frames, 12 active raised moving frames, 5 trailing low rest frames
  const dynamicRows = [];
  for (let i = 0; i < 22; i++) {
    if (i < 5 || i >= 17) {
      dynamicRows.push([0.1, -0.5, 10, 10, 10, 10, i]);
    } else {
      dynamicRows.push([0.1 + Math.sin(i) * 0.25, 0.4, 10, 10, 10, 10, i]);
    }
  }
  const trimmed = trimLeadingTrailingRest(dynamicRows);
  assert.ok(trimmed.length < dynamicRows.length && trimmed.length >= 12);
});

test("V3 consistent peer filtering drops a clear intra-class outlier without leaking labels", () => {
  const peers = [
    { cacheKey: "a1", vector: [[0.0, 0], [0.0, 0]] },
    { cacheKey: "a2", vector: [[0.02, 0], [0.02, 0]] },
    { cacheKey: "a3", vector: [[0.03, 0], [0.03, 0]] },
    { cacheKey: "outlier", vector: [[2.5, 0], [2.5, 0]] },
  ];
  const kept = filterConsistentPeers(peers, 2, distance, new Map());
  assert.equal(kept.length, 3);
  assert.ok(!kept.some((p) => p.cacheKey === "outlier"));
});
