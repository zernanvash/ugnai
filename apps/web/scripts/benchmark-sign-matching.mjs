// Private diagnostic only. No fitted model, learner data or file writes.
// Source credits, versions and archive checksums are in research/ATTRIBUTION.md.
import os from "node:os";
import { performance } from "node:perf_hooks";
import { assessmentCandidates, measureHand } from "../lib/motion/measureHand.ts";
import { loadManifestWithNotes, readSafeClipFromLibrary, resolveHabiLibraryDir } from "../lib/signLibrary.ts";
import { clipContentHash, distance, sequence, sha256Hex } from "./sign-sequence.mjs";
import {
  RECOGNITION_V3_CONFIG,
  buildConfusionMatrix,
  canonicalizeConfig,
  isExcludedTemplate,
  percentile,
  predictFromRanked,
  rankConcepts,
  summarizeRecords,
  sweepThresholds,
} from "./sign-matcher.mjs";

const args = new Set(process.argv.slice(2));
const v3Mode = args.has("--v3");
const multiMode = args.has("--multi");
const temporal = args.has("--sequence");
const dir = resolveHabiLibraryDir();
if (!dir) throw Error("Local Habi reference library required");
const { entries } = loadManifestWithNotes(dir);

function label(entry) {
  const mapping = entry.dictionaryMapping;
  if (mapping?.status !== "exact_match" || mapping.matchedConceptIds.length !== 1) return null;
  const id = mapping.matchedConceptIds[0];
  return assessmentCandidates.includes(id) ? id : null;
}

// ============================================================================
// Historical baseline & --sequence modes (preserved unchanged)
// ============================================================================
if (!multiMode && !v3Mode) {
  function profile(file) {
    const clip = readSafeClipFromLibrary(dir, file);
    if (!clip) return null;
    if (temporal) return sequence(clip.frames);
    const hands = ["left", "right"]
      .map((side) => measureHand(clip.frames, side))
      .filter(Boolean)
      .sort((a, b) => b.observed - a.observed);
    const h = hands[0];
    return h
      ? [h.horizontalSpan, h.verticalSpan, h.height, ...h.fingerBend.map((angle) => angle / 180)]
      : null;
  }

  // Heuristic distance and separation thresholds are uncalibrated. Count both
  // abstentions and false accepts so a forced five-way guess never looks reliable.
  function match(query, templates) {
    if (!query) return null;
    const ranked = templates
      .map(({ id, vector }) => ({
        id,
        distance: temporal
          ? distance(vector, query)
          : Math.hypot(...vector.map((v, i) => v - query[i])),
      }))
      .sort((a, b) => a.distance - b.distance);
    const [first, next] = ranked;
    if (first.distance > 0.35 || first.distance >= 0.8 * next.distance) return null;
    return first.id;
  }

  for (const dataset of ["transactional-fsl", "fsl-105"]) {
    const source = entries.filter((e) => e.sourceDataset === dataset);
    const templates = source
      .filter((e) => label(e) && e.outputLocation)
      .map((e) => ({
        id: label(e),
        vector: profile(e.outputLocation),
      }));
    if (
      templates.length !== 5 ||
      new Set(templates.map((t) => t.id)).size !== 5 ||
      templates.some((t) => !t.vector)
    ) {
      throw Error("Missing or ambiguous reference for " + dataset);
    }

    const outcomes = {};
    const errors = {};
    for (const entry of source) {
      const expected = label(entry);
      // Only converted alternatives are queries. Never use the primary as its own test.
      const row = (outcomes[expected ?? "other labels"] ??= {
        total: 0,
        insufficient: 0,
        abstained: 0,
        matched: 0,
        wrong: 0,
      });
      for (const alt of entry.alternateSamples) {
        if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
        const query = profile(alt.outputLocation);
        row.total++;
        if (!query) {
          row.insufficient++;
          continue;
        }
        const predicted = match(query, templates);
        if (!predicted) row.abstained++;
        else if (expected === predicted) row.matched++;
        else {
          row.wrong++;
          const pair = (expected ?? "other") + " -> " + predicted;
          errors[pair] = (errors[pair] ?? 0) + 1;
        }
      }
    }
    console.log(
      temporal ? "sequence" : "baseline",
      dataset,
      "development comparisons only, no signer-independent validation",
    );
    console.table(outcomes);
    console.log(errors);
  }
  process.exit(0);
}

// ============================================================================
// V3 Paired Comparison Mode (--v3): V2-5C (single & multi) vs V3 (single & multi)
// ============================================================================
if (v3Mode) {
  const maxDistance = RECOGNITION_V3_CONFIG.matching.maxDistance;
  const ratioLimit = RECOGNITION_V3_CONFIG.matching.ratioLimit;
  const multiK = RECOGNITION_V3_CONFIG.matching.k;
  const configSha256 = sha256Hex(canonicalizeConfig(RECOGNITION_V3_CONFIG));

  const v2SeqOpts = {
    handSelection: "active",
    thumbFeature: true,
    twoHandFlag: true,
  };
  const v3SeqOpts = {
    ...RECOGNITION_V3_CONFIG.features,
    weights: RECOGNITION_V3_CONFIG.weights,
    preprocessing: RECOGNITION_V3_CONFIG.preprocessing,
  };

  // Load clips once, measure feature extraction separately for V2 and V3.
  const rawClipCache = new Map();
  function loadClipOnce(relPath) {
    if (!rawClipCache.has(relPath)) {
      const clip = readSafeClipFromLibrary(dir, relPath);
      rawClipCache.set(relPath, { clip, contentHash: clip ? clipContentHash(clip) : null });
    }
    return rawClipCache.get(relPath);
  }

  function makeExtractor(seqOpts) {
    const cache = new Map();
    let extractionMs = 0;
    let clipsExtracted = 0;
    return {
      get(relPath) {
        if (cache.has(relPath)) return cache.get(relPath);
        const raw = loadClipOnce(relPath);
        const t0 = performance.now();
        const vector = raw.clip ? sequence(raw.clip.frames, seqOpts) : null;
        extractionMs += performance.now() - t0;
        clipsExtracted++;
        const entry = { vector, contentHash: raw.contentHash };
        cache.set(relPath, entry);
        return entry;
      },
      stats() {
        return { extractionMs, clipsExtracted };
      },
    };
  }

  const v2Ext = makeExtractor(v2SeqOpts);
  const v3Ext = makeExtractor(v3SeqOpts);

  function evaluateArm(source, ext) {
    const primaryPool = [];
    const multiPool = [];
    for (const entry of source) {
      const conceptId = label(entry);
      if (!conceptId || !entry.outputLocation) continue;
      const pFeat = ext.get(entry.outputLocation);
      const pTpl = {
        conceptId,
        sourceId: entry.selectedSample ?? entry.outputLocation,
        path: entry.outputLocation,
        contentHash: pFeat.contentHash,
        signerId: null,
        vector: pFeat.vector,
      };
      primaryPool.push(pTpl);
      multiPool.push(pTpl);
      for (const alt of entry.alternateSamples) {
        if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
        const aFeat = ext.get(alt.outputLocation);
        multiPool.push({
          conceptId,
          sourceId: alt.sample ?? alt.outputLocation,
          path: alt.outputLocation,
          contentHash: aFeat.contentHash,
          signerId: null,
          vector: aFeat.vector,
        });
      }
    }

    const queries = [];
    for (const entry of source) {
      const expected = label(entry);
      for (const alt of entry.alternateSamples) {
        if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
        const feat = ext.get(alt.outputLocation);
        queries.push({
          expected,
          sourceLabel: entry.sourceLabel,
          sourceId: alt.sample ?? alt.outputLocation,
          path: alt.outputLocation,
          contentHash: feat.contentHash,
          signerId: null,
          vector: feat.vector,
        });
      }
    }

    const singleRecs = [];
    const multiRecs = [];
    const singleRanked = [];
    const multiRanked = [];
    const singleTimes = [];
    const multiTimes = [];
    let unavailablePairs = 0;
    let fallbacksTotal = 0;

    for (const q of queries) {
      if (primaryPool.some((tpl) => isExcludedTemplate(tpl, q))) {
        unavailablePairs++;
        continue;
      }
      const t0s = performance.now();
      const sR = rankConcepts(q, primaryPool, { k: 1 });
      const sD = predictFromRanked(sR, { maxDistance, ratioLimit });
      singleTimes.push(performance.now() - t0s);
      singleRanked.push({ expected: q.expected, rankedResult: sR });
      singleRecs.push({ expected: q.expected, sourceId: q.sourceId, sourceLabel: q.sourceLabel, ...sD });

      const t0m = performance.now();
      const mR = rankConcepts(q, multiPool, { k: multiK });
      const mD = predictFromRanked(mR, { maxDistance, ratioLimit });
      multiTimes.push(performance.now() - t0m);
      fallbacksTotal += mR.fallbacksUsed;
      multiRanked.push({ expected: q.expected, rankedResult: mR });
      multiRecs.push({ expected: q.expected, sourceId: q.sourceId, sourceLabel: q.sourceLabel, ...mD });
    }

    return {
      totalQueries: queries.length,
      unavailablePairs,
      fallbacksTotal,
      singleRecs,
      multiRecs,
      singleRanked,
      multiRanked,
      singleTimes,
      multiTimes,
    };
  }

  function abstentionReasons(recs) {
    const counts = {};
    for (const r of recs) {
      if (!r.expected) continue;
      if (r.outcome === "abstained" || r.outcome === "insufficient") {
        const key = r.reason ?? r.outcome;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }

  function perClassRecall(recs) {
    const out = {};
    for (const cid of assessmentCandidates) {
      const sub = recs.filter((r) => r.expected === cid);
      const hit = sub.filter((r) => r.prediction === cid).length;
      out[cid] = `${hit}/${sub.length}`;
    }
    return out;
  }

  function findMatchedRecall(sweepPts, desired) {
    const exact = sweepPts.filter((p) => p.targetCorrect === desired);
    if (exact.length > 0) {
      exact.sort((a, b) => a.controlFalseAccept - b.controlFalseAccept || a.targetWrong - b.targetWrong || a.maxDistance - b.maxDistance);
      const p = exact[0];
      return `d<=${p.maxDistance} -> ${p.targetCorrect}/${p.targetTotal} (W:${p.targetWrong}, FA:${p.controlFalseAccept}/${p.controlTotal})`;
    }
    const below = [...sweepPts].filter((p) => p.targetCorrect < desired).pop();
    const above = sweepPts.find((p) => p.targetCorrect > desired);
    return `exact unreachable (below=${below ? `${below.targetCorrect}@FA=${below.controlFalseAccept}` : "none"}, above=${above ? `${above.targetCorrect}@FA=${above.controlFalseAccept}` : "none"})`;
  }

  console.log("Recognition V3 vs V2-5C paired comparison (clip-level exploratory; no signer IDs available in manifests)");
  console.log(`Machine: Node ${process.version} | ${os.platform()} ${os.arch()} | ${os.cpus().length} logical CPUs`);
  console.log(`Fixed limits: k=${multiK}, maxDistance=${maxDistance}, ratioLimit=${ratioLimit}`);
  console.log(`Frozen config: ${RECOGNITION_V3_CONFIG.version} | sha256=${configSha256}`);
  console.log("V2-5C features: active-hand + thumbFeature + twoHandFlag");
  console.log("V3 features:    V2-5C + bodyNorm (bounded tanh 0.45 + median-relative trajectory 0.65) + thumbOpposition (palm-frame oppW/oppN/thumbMcp)");

  const totals = {
    v2Single: { c: 0, w: 0, a: 0, i: 0, t: 0, fa: 0, ct: 0 },
    v2Multi: { c: 0, w: 0, a: 0, i: 0, t: 0, fa: 0, ct: 0 },
    v3Single: { c: 0, w: 0, a: 0, i: 0, t: 0, fa: 0, ct: 0 },
    v3Multi: { c: 0, w: 0, a: 0, i: 0, t: 0, fa: 0, ct: 0 },
  };
  let maxV3P95 = 0;

  for (const dataset of ["transactional-fsl", "fsl-105"]) {
    const source = entries.filter((e) => e.sourceDataset === dataset);
    const v2 = evaluateArm(source, v2Ext);
    const v3 = evaluateArm(source, v3Ext);

    const arms = [
      ["V2-5C single", v2.singleRecs, v2.singleTimes, totals.v2Single],
      ["V2-5C multi (k=2)", v2.multiRecs, v2.multiTimes, totals.v2Multi],
      ["V3 single", v3.singleRecs, v3.singleTimes, totals.v3Single],
      ["V3 multi (k=2)", v3.multiRecs, v3.multiTimes, totals.v3Multi],
    ];

    const summaryTable = {};
    for (const [name, recs, times, acc] of arms) {
      const s = summarizeRecords(recs);
      const p95 = percentile(times, 0.95);
      if (name === "V3 multi (k=2)" && p95 > maxV3P95) maxV3P95 = p95;
      acc.c += s.targetCorrect;
      acc.w += s.targetWrong;
      acc.a += s.targetAbstained;
      acc.i += s.targetInsufficient;
      acc.t += s.targetTotal;
      acc.fa += s.controlFalseAccept;
      acc.ct += s.controlTotal;
      summaryTable[name] = {
        targets: `${s.targetCorrect}/${s.targetTotal}`,
        wrong: s.targetWrong,
        abstained: s.targetAbstained,
        insufficient: s.targetInsufficient,
        falseAccepts: `${s.controlFalseAccept}/${s.controlTotal}`,
        p50ms: +percentile(times, 0.5).toFixed(3),
        p95ms: +p95.toFixed(3),
      };
    }

    console.log(`\n==================== ${dataset} ====================`);
    console.log(
      `Coverage: ${v3.totalQueries - v3.unavailablePairs}/${v3.totalQueries} (unavailable=${v3.unavailablePairs}) | V3 k<2 fallbacks=${v3.fallbacksTotal}`,
    );
    console.table(summaryTable);
    console.log("Per-class recall (V2-5C multi):", perClassRecall(v2.multiRecs));
    console.log("Per-class recall (V3 multi):   ", perClassRecall(v3.multiRecs));
    console.log("Target abstentions by reason (V2-5C multi):", abstentionReasons(v2.multiRecs));
    console.log("Target abstentions by reason (V3 multi):   ", abstentionReasons(v3.multiRecs));

    console.log(`Confusion matrix — V3 multi k=${multiK} (${dataset}):`);
    console.table(buildConfusionMatrix(v3.multiRecs, assessmentCandidates));

    // Query-level changes from V2-5C multi to V3 multi on identical queries
    const changes = [];
    for (let idx = 0; idx < v2.multiRecs.length; idx++) {
      const a = v2.multiRecs[idx];
      const b = v3.multiRecs[idx];
      if (a.prediction !== b.prediction) {
        changes.push(
          `  ${a.expected ? `[TARGET ${a.expected}]` : `[CTRL ${a.sourceLabel}]`} ${a.sourceId}: ${a.prediction ?? a.outcome} -> ${b.prediction ?? b.outcome}`,
        );
      }
    }
    console.log(`Changes from V2-5C multi -> V3 multi (${changes.length} queries changed):`);
    for (const line of changes) console.log(line);

    // Matched-recall sweep comparing V2-5C multi vs V3 multi
    const v2Sweep = sweepThresholds(v2.multiRanked, { ratioLimit });
    const v3Sweep = sweepThresholds(v3.multiRanked, { ratioLimit });
    const v2Sum = summarizeRecords(v2.multiRecs);
    const v3Sum = summarizeRecords(v3.multiRecs);
    const levels = [...new Set([v2Sum.targetCorrect, v3Sum.targetCorrect])].sort((a, b) => a - b);
    console.log(`Matched-recall threshold sweep (${dataset}, ratioLimit=${ratioLimit}):`);
    for (const lvl of levels) {
      console.log(`  Recall ${lvl}/${v3Sum.targetTotal}:`);
      console.log(`    V2-5C multi: ${findMatchedRecall(v2Sweep, lvl)}`);
      console.log(`    V3 multi:    ${findMatchedRecall(v3Sweep, lvl)}`);
    }
  }

  const v2e = v2Ext.stats();
  const v3e = v3Ext.stats();
  console.log("\n==================== COMBINED V3 vs V2-5C SUMMARY ====================");
  console.log(
    `Extraction (cached once): V2=${v2e.clipsExtracted} clips in ${v2e.extractionMs.toFixed(1)} ms (${(v2e.extractionMs / v2e.clipsExtracted).toFixed(2)} ms/clip) | V3=${v3e.clipsExtracted} clips in ${v3e.extractionMs.toFixed(1)} ms (${(v3e.extractionMs / v3e.clipsExtracted).toFixed(2)} ms/clip)`,
  );
  console.table({
    "V2-5C single": { targets: `${totals.v2Single.c}/${totals.v2Single.t}`, wrong: totals.v2Single.w, abstained: totals.v2Single.a, falseAccepts: `${totals.v2Single.fa}/${totals.v2Single.ct}` },
    "V2-5C multi": { targets: `${totals.v2Multi.c}/${totals.v2Multi.t}`, wrong: totals.v2Multi.w, abstained: totals.v2Multi.a, falseAccepts: `${totals.v2Multi.fa}/${totals.v2Multi.ct}` },
    "V3 single": { targets: `${totals.v3Single.c}/${totals.v3Single.t}`, wrong: totals.v3Single.w, abstained: totals.v3Single.a, falseAccepts: `${totals.v3Single.fa}/${totals.v3Single.ct}` },
    "V3 multi": { targets: `${totals.v3Multi.c}/${totals.v3Multi.t}`, wrong: totals.v3Multi.w, abstained: totals.v3Multi.a, falseAccepts: `${totals.v3Multi.fa}/${totals.v3Multi.ct}` },
  });
  console.log("V3 stretch criteria check (V3 multi):");
  console.log(`  Target recall >= 29/34 (85%): ${totals.v3Multi.c}/${totals.v3Multi.t} (${((100 * totals.v3Multi.c) / totals.v3Multi.t).toFixed(1)}%) -> ${totals.v3Multi.c >= 29 ? "PASS" : "FAIL"}`);
  console.log(`  Zero wrong targets:           ${totals.v3Multi.w} -> ${totals.v3Multi.w === 0 ? "PASS" : "FAIL"}`);
  console.log(`  False accepts <= 8/422 (2%):  ${totals.v3Multi.fa}/${totals.v3Multi.ct} (${((100 * totals.v3Multi.fa) / totals.v3Multi.ct).toFixed(2)}%) -> ${totals.v3Multi.fa <= 8 ? "PASS" : "FAIL"}`);
  console.log(`  p95 latency <= 50 ms:         max=${maxV3P95.toFixed(2)} ms -> ${maxV3P95 <= 50 ? "PASS" : "FAIL"}`);
  process.exit(0);
}

// ============================================================================
// V2 Paired Single vs Multi-Reference Evaluation (--multi)
// ============================================================================
const featureOptions = {
  handSelection: args.has("--active-hand") ? "active" : "longest",
  thumbFeature: args.has("--thumb"),
  twoHandFlag: args.has("--two-hand"),
  bodyNorm: args.has("--body-norm"),
  thumbOpposition: args.has("--thumb-opp"),
  temporalTrim: args.has("--trim"),
};
const kArg = [...args].find((a) => a.startsWith("--k="));
const multiK = kArg ? Math.max(1, Number.parseInt(kArg.slice(4), 10) || 2) : 2;
const maxDistance = 0.35;
const ratioLimit = 0.8;
const showSweep = args.has("--sweep") || true;

// Cache extracted features + content hashes once per clip path in memory.
const featureCache = new Map();
let extractionTotalMs = 0;
let clipsLoaded = 0;

function getClipFeature(relPath) {
  if (featureCache.has(relPath)) return featureCache.get(relPath);
  const t0 = performance.now();
  const clip = readSafeClipFromLibrary(dir, relPath);
  const result = clip
    ? {
        vector: sequence(clip.frames, featureOptions),
        contentHash: clipContentHash(clip),
      }
    : { vector: null, contentHash: null };
  extractionTotalMs += performance.now() - t0;
  clipsLoaded++;
  featureCache.set(relPath, result);
  return result;
}

console.log(
  `Recognition V2 paired comparison (clip-level exploratory; no signer IDs available in manifests)`,
);
console.log(
  `Machine: Node ${process.version} | ${os.platform()} ${os.arch()} | ${os.cpus().length} logical CPUs`,
);
console.log(
  `Config: k=${multiK}, maxDistance=${maxDistance}, ratioLimit=${ratioLimit}, handSelection=${featureOptions.handSelection}, thumbFeature=${featureOptions.thumbFeature}, twoHandFlag=${featureOptions.twoHandFlag}`,
);

function findMatchedRecallPoints(sweepPoints, targetRecalls) {
  const rows = [];
  for (const desired of targetRecalls) {
    const exact = sweepPoints.filter((p) => p.targetCorrect === desired);
    if (exact.length > 0) {
      // Best (lowest false accepts, then lowest wrong) at exact matched recall
      exact.sort(
        (a, b) =>
          a.controlFalseAccept - b.controlFalseAccept ||
          a.targetWrong - b.targetWrong ||
          a.maxDistance - b.maxDistance,
      );
      rows.push({ desiredRecall: desired, exact: true, point: exact[0] });
    } else {
      const below = [...sweepPoints].filter((p) => p.targetCorrect < desired).pop() ?? null;
      const above = sweepPoints.find((p) => p.targetCorrect > desired) ?? null;
      rows.push({ desiredRecall: desired, exact: false, below, above });
    }
  }
  return rows;
}

const combined = {
  single: { targetCorrect: 0, targetTotal: 0, targetWrong: 0, targetAbstained: 0, targetInsufficient: 0, controlFalseAccept: 0, controlTotal: 0 },
  multi: { targetCorrect: 0, targetTotal: 0, targetWrong: 0, targetAbstained: 0, targetInsufficient: 0, controlFalseAccept: 0, controlTotal: 0 },
};

for (const dataset of ["transactional-fsl", "fsl-105"]) {
  const source = entries.filter((e) => e.sourceDataset === dataset);

  // Build single-primary and multi-reference (primary + eligible alternates) pools
  // strictly from the 5 target concepts; controls never enter template pools.
  const primaryPool = [];
  const multiPool = [];
  for (const entry of source) {
    const conceptId = label(entry);
    if (!conceptId || !entry.outputLocation) continue;
    const pFeat = getClipFeature(entry.outputLocation);
    const pTpl = {
      conceptId,
      sourceId: entry.selectedSample ?? entry.outputLocation,
      path: entry.outputLocation,
      contentHash: pFeat.contentHash,
      signerId: null,
      vector: pFeat.vector,
      isPrimary: true,
    };
    primaryPool.push(pTpl);
    multiPool.push(pTpl);

    for (const alt of entry.alternateSamples) {
      if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
      const aFeat = getClipFeature(alt.outputLocation);
      multiPool.push({
        conceptId,
        sourceId: alt.sample ?? alt.outputLocation,
        path: alt.outputLocation,
        contentHash: aFeat.contentHash,
        signerId: null,
        vector: aFeat.vector,
        isPrimary: false,
      });
    }
  }

  if (
    primaryPool.length !== 5 ||
    new Set(primaryPool.map((t) => t.conceptId)).size !== 5 ||
    primaryPool.some((t) => !t.vector)
  ) {
    throw Error("Missing or ambiguous primary reference for " + dataset);
  }

  // Pre-extract all alternate queries so query timing excludes I/O and feature extraction.
  const queries = [];
  for (const entry of source) {
    const expected = label(entry);
    for (const alt of entry.alternateSamples) {
      if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
      const feat = getClipFeature(alt.outputLocation);
      queries.push({
        expected,
        sourceLabel: entry.sourceLabel,
        sourceId: alt.sample ?? alt.outputLocation,
        path: alt.outputLocation,
        contentHash: feat.contentHash,
        signerId: null,
        vector: feat.vector,
      });
    }
  }

  // Evaluate both arms on identical queries under identical exclusions.
  const singleRankedRecords = [];
  const multiRankedRecords = [];
  const singleDecisions = [];
  const multiDecisions = [];
  const singleTimesMs = [];
  const multiTimesMs = [];
  let unavailablePairs = 0;
  let multiFallbacksTotal = 0;
  let multiQueriesWithFallback = 0;

  for (const q of queries) {
    // Check if any primary is excluded by this query (pair availability / coverage).
    const excludedPrimary = primaryPool.some((tpl) => isExcludedTemplate(tpl, q));
    if (excludedPrimary) {
      unavailablePairs++;
      continue;
    }

    const t0s = performance.now();
    const sRanked = rankConcepts(q, primaryPool, { k: 1 });
    const sDec = predictFromRanked(sRanked, { maxDistance, ratioLimit });
    singleTimesMs.push(performance.now() - t0s);
    singleRankedRecords.push({ expected: q.expected, rankedResult: sRanked });
    singleDecisions.push({ expected: q.expected, sourceLabel: q.sourceLabel, ...sDec });

    const t0m = performance.now();
    const mRanked = rankConcepts(q, multiPool, { k: multiK });
    const mDec = predictFromRanked(mRanked, { maxDistance, ratioLimit });
    multiTimesMs.push(performance.now() - t0m);
    if (mRanked.fallbacksUsed > 0) {
      multiFallbacksTotal += mRanked.fallbacksUsed;
      multiQueriesWithFallback++;
    }
    multiRankedRecords.push({ expected: q.expected, rankedResult: mRanked });
    multiDecisions.push({ expected: q.expected, sourceLabel: q.sourceLabel, ...mDec });
  }

  const sSum = summarizeRecords(singleDecisions);
  const mSum = summarizeRecords(multiDecisions);
  const sMatrix = buildConfusionMatrix(singleDecisions, assessmentCandidates);
  const mMatrix = buildConfusionMatrix(multiDecisions, assessmentCandidates);

  for (const key of ["targetCorrect", "targetTotal", "targetWrong", "targetAbstained", "targetInsufficient", "controlFalseAccept", "controlTotal"]) {
    combined.single[key] += sSum[key];
    combined.multi[key] += mSum[key];
  }

  const coverage = `${queries.length - unavailablePairs}/${queries.length}`;
  console.log(`\n==================== ${dataset} ====================`);
  console.log(
    `Templates: primary=${primaryPool.length}, multi=${multiPool.length} | Paired queries: ${coverage} (unavailable=${unavailablePairs}) | multi k<${multiK} fallbacks: ${multiFallbacksTotal} across ${multiQueriesWithFallback} queries`,
  );

  console.table({
    "single (primary)": {
      targets: `${sSum.targetCorrect}/${sSum.targetTotal}`,
      wrong: sSum.targetWrong,
      abstained: sSum.targetAbstained,
      insufficient: sSum.targetInsufficient,
      falseAccepts: `${sSum.controlFalseAccept}/${sSum.controlTotal}`,
      p50ms: +percentile(singleTimesMs, 0.5).toFixed(3),
      p95ms: +percentile(singleTimesMs, 0.95).toFixed(3),
    },
    [`multi (k=${multiK})`]: {
      targets: `${mSum.targetCorrect}/${mSum.targetTotal}`,
      wrong: mSum.targetWrong,
      abstained: mSum.targetAbstained,
      insufficient: mSum.targetInsufficient,
      falseAccepts: `${mSum.controlFalseAccept}/${mSum.controlTotal}`,
      p50ms: +percentile(multiTimesMs, 0.5).toFixed(3),
      p95ms: +percentile(multiTimesMs, 0.95).toFixed(3),
    },
  });

  console.log(`Confusion matrix — single (${dataset}):`);
  console.table(sMatrix);
  console.log(`Confusion matrix — multi k=${multiK} (${dataset}):`);
  console.table(mMatrix);

  const errorPairs = (decisions) => {
    const out = {};
    for (const d of decisions) {
      if (!d.prediction) continue;
      if (d.expected !== d.prediction) {
        const key = `${d.expected ?? "other"} -> ${d.prediction}`;
        out[key] = (out[key] ?? 0) + 1;
      }
    }
    return out;
  };
  console.log("Errors (single):", errorPairs(singleDecisions));
  console.log("Errors (multi): ", errorPairs(multiDecisions));

  if (showSweep) {
    const sSweep = sweepThresholds(singleRankedRecords, { ratioLimit });
    const mSweep = sweepThresholds(multiRankedRecords, { ratioLimit });
    const recallTargets = [...new Set([sSum.targetCorrect, mSum.targetCorrect, Math.max(sSum.targetCorrect, mSum.targetCorrect)])].sort((a, b) => a - b);
    console.log(`Threshold sweep — false accepts at matched target recall (${dataset}, ratioLimit=${ratioLimit}):`);
    for (const desired of recallTargets) {
      const [sMatch] = findMatchedRecallPoints(sSweep, [desired]);
      const [mMatch] = findMatchedRecallPoints(mSweep, [desired]);
      const fmt = (m) =>
        m.exact
          ? `d<=${m.point.maxDistance} -> correct=${m.point.targetCorrect}/${m.point.targetTotal}, wrong=${m.point.targetWrong}, FA=${m.point.controlFalseAccept}/${m.point.controlTotal}`
          : `exact unreachable; below=${m.below ? `d<=${m.below.maxDistance}(${m.below.targetCorrect},FA=${m.below.controlFalseAccept})` : "none"}, above=${m.above ? `d<=${m.above.maxDistance}(${m.above.targetCorrect},FA=${m.above.controlFalseAccept})` : "none"}`;
      console.log(`  Recall ${desired}/${sSum.targetTotal}:`);
      console.log(`    single: ${fmt(sMatch)}`);
      console.log(`    multi:  ${fmt(mMatch)}`);
    }
  }
}

console.log("\n==================== COMBINED SUMMARY ====================");
console.log(
  `Feature extraction (cached once per clip): ${clipsLoaded} clips in ${extractionTotalMs.toFixed(1)} ms (${(extractionTotalMs / Math.max(1, clipsLoaded)).toFixed(2)} ms/clip)`,
);
console.table({
  "single (combined)": {
    targets: `${combined.single.targetCorrect}/${combined.single.targetTotal}`,
    wrong: combined.single.targetWrong,
    abstained: combined.single.targetAbstained,
    insufficient: combined.single.targetInsufficient,
    falseAccepts: `${combined.single.controlFalseAccept}/${combined.single.controlTotal}`,
  },
  [`multi k=${multiK} (combined)`]: {
    targets: `${combined.multi.targetCorrect}/${combined.multi.targetTotal}`,
    wrong: combined.multi.targetWrong,
    abstained: combined.multi.targetAbstained,
    insufficient: combined.multi.targetInsufficient,
    falseAccepts: `${combined.multi.controlFalseAccept}/${combined.multi.controlTotal}`,
  },
});
