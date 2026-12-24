import test from "node:test";
import assert from "node:assert/strict";
import { RECOGNITION_V3_CONFIG } from "../lib/motion/recognitionV3.mjs";
import {
  computeReferenceInventoryDigest,
  loadFreezeExpectations,
  verifyAggregateDataset,
  verifyConfigFreeze,
  verifyReferenceInventoryMatch,
} from "../scripts/verify-v3-freeze.mjs";

test("frozen V3 config matches checked-in expectations and rejects mutations visibly", () => {
  const expectations = loadFreezeExpectations();
  const baseCheck = verifyConfigFreeze(RECOGNITION_V3_CONFIG, expectations);
  assert.equal(baseCheck.ok, true);
  assert.equal(baseCheck.mismatches.length, 0);

  // Changing a feature weight must trigger a visible configSha256 mismatch
  const mutatedWeight = structuredClone(RECOGNITION_V3_CONFIG);
  mutatedWeight.weights.thumbOppW = 0.5;
  const weightCheck = verifyConfigFreeze(mutatedWeight, expectations);
  assert.equal(weightCheck.ok, false);
  assert.ok(weightCheck.mismatches.some((m) => m.includes("configSha256 mismatch")));

  // Changing a threshold must trigger a visible configSha256 mismatch
  const mutatedThreshold = structuredClone(RECOGNITION_V3_CONFIG);
  mutatedThreshold.matching.maxDistance = 0.36;
  const thresholdCheck = verifyConfigFreeze(mutatedThreshold, expectations);
  assert.equal(thresholdCheck.ok, false);
  assert.ok(thresholdCheck.mismatches.some((m) => m.includes("configSha256 mismatch")));

  // Enabling temporalTrim or consistentRef must trigger a visible mismatch
  const mutatedTrim = structuredClone(RECOGNITION_V3_CONFIG);
  mutatedTrim.features.temporalTrim = true;
  assert.equal(verifyConfigFreeze(mutatedTrim, expectations).ok, false);
});

test("reference inventory digest and aggregate verification detect any drift", () => {
  const bankA = [
    { conceptId: "hello", contentHash: "aaa" },
    { conceptId: "thanks", contentHash: "bbb" },
  ];
  const bankB = [
    { conceptId: "hello", contentHash: "aaa" },
    { conceptId: "thanks", contentHash: "ccc" },
  ];
  const dA = computeReferenceInventoryDigest(bankA);
  const dA2 = computeReferenceInventoryDigest([...bankA].reverse());
  const dB = computeReferenceInventoryDigest(bankB);

  assert.equal(dA, dA2, "Inventory digest must be order-independent");
  assert.equal(verifyReferenceInventoryMatch(dA, dA2).ok, true);
  const drift = verifyReferenceInventoryMatch(dB, dA);
  assert.equal(drift.ok, false);
  assert.ok(drift.mismatches[0].includes("referenceInventoryDigest mismatch"));

  const exp = loadFreezeExpectations().aggregateExpectations["fsl-105"];
  const mutatedAgg = structuredClone(exp);
  mutatedAgg.controlFalseAccept = 2;
  const aggCheck = verifyAggregateDataset("fsl-105", mutatedAgg, exp);
  assert.equal(aggCheck.ok, false);
  assert.ok(aggCheck.mismatches[0].includes("controlFalseAccept"));
});
