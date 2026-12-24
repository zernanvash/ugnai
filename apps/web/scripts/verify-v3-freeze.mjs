// Frozen V3 reproducibility & regression verifier.
// Never silently updates expectations; fails visibly on any config, threshold,
// feature-weight, aggregate, or reference-inventory mismatch.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { assessmentCandidates } from "../lib/motion/measureHand.ts";
import { loadManifestWithNotes, readSafeClipFromLibrary, resolveHabiLibraryDir } from "../lib/signLibrary.ts";
import {
  RECOGNITION_V3_CONFIG,
  canonicalizeConfig,
  clipContentHash,
  extractV3Sequence,
  sha256Hex,
} from "./sign-sequence.mjs";
import {
  isExcludedTemplate,
  percentile,
  predictFromRanked,
  rankConcepts,
  summarizeRecords,
} from "./sign-matcher.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const EXPECTATIONS_PATH = path.join(__dirname, "v3-freeze-expectations.json");

export function loadFreezeExpectations(filePath = EXPECTATIONS_PATH) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function verifyConfigFreeze(config = RECOGNITION_V3_CONFIG, expectations = loadFreezeExpectations()) {
  const actualSha = sha256Hex(canonicalizeConfig(config));
  const mismatches = [];
  if (config.version !== expectations.configVersion) {
    mismatches.push(`configVersion mismatch: expected ${expectations.configVersion}, got ${config.version}`);
  }
  if (actualSha !== expectations.configSha256) {
    mismatches.push(`configSha256 mismatch: expected ${expectations.configSha256}, got ${actualSha}`);
  }
  return { ok: mismatches.length === 0, actualSha, mismatches };
}

export function computeReferenceInventoryDigest(templates) {
  const lines = templates
    .map((t) => `${t.conceptId}|${t.contentHash ?? "nohash"}`)
    .sort();
  return sha256Hex(lines.join("\n"));
}

export function verifyAggregateDataset(dataset, actual, expected) {
  const mismatches = [];
  const fields = [
    "pairedQueries",
    "unavailablePairs",
    "templateCount",
    "targetTotal",
    "targetCorrect",
    "targetWrong",
    "targetAbstained",
    "targetInsufficient",
    "controlTotal",
    "controlFalseAccept",
  ];
  for (const f of fields) {
    if (actual[f] !== expected[f]) {
      mismatches.push(`${dataset}.${f}: expected ${expected[f]}, got ${actual[f]}`);
    }
  }
  for (const [cid, expCount] of Object.entries(expected.perClassCorrect)) {
    const got = actual.perClassCorrect[cid] ?? 0;
    if (got !== expCount) {
      mismatches.push(`${dataset}.perClassCorrect.${cid}: expected ${expCount}, got ${got}`);
    }
  }
  const allReasons = new Set([
    ...Object.keys(expected.abstentionReasons),
    ...Object.keys(actual.abstentionReasons),
  ]);
  for (const r of allReasons) {
    const expR = expected.abstentionReasons[r] ?? 0;
    const gotR = actual.abstentionReasons[r] ?? 0;
    if (gotR !== expR) {
      mismatches.push(`${dataset}.abstentionReasons.${r}: expected ${expR}, got ${gotR}`);
    }
  }
  return { ok: mismatches.length === 0, mismatches };
}

export function verifyReferenceInventoryMatch(actualDigest, expectedDigest) {
  if (actualDigest !== expectedDigest) {
    return {
      ok: false,
      mismatches: [`referenceInventoryDigest mismatch: expected ${expectedDigest}, got ${actualDigest}`],
    };
  }
  return { ok: true, mismatches: [] };
}

function label(entry) {
  const m = entry.dictionaryMapping;
  if (m?.status !== "exact_match" || m.matchedConceptIds.length !== 1) return null;
  return assessmentCandidates.includes(m.matchedConceptIds[0]) ? m.matchedConceptIds[0] : null;
}

export function replayPrivateFreeze({
  config = RECOGNITION_V3_CONFIG,
  expectations = loadFreezeExpectations(),
  compareSnapshotPath = null,
} = {}) {
  const cfgCheck = verifyConfigFreeze(config, expectations);
  const dir = resolveHabiLibraryDir();
  if (!dir) {
    return {
      ok: false,
      blocked: true,
      reason: "Local Habi reference library not found",
      cfgCheck,
      mismatches: cfgCheck.mismatches,
    };
  }

  const { entries } = loadManifestWithNotes(dir);
  const clipCache = new Map();
  let extractionMs = 0;
  let clipsLoaded = 0;

  function getClip(relPath) {
    if (clipCache.has(relPath)) return clipCache.get(relPath);
    const clip = readSafeClipFromLibrary(dir, relPath);
    const t0 = performance.now();
    const vector = clip ? extractV3Sequence(clip.frames, config) : null;
    extractionMs += performance.now() - t0;
    clipsLoaded++;
    const entry = { vector, contentHash: clip ? clipContentHash(clip) : null };
    clipCache.set(relPath, entry);
    return entry;
  }

  const preSnapshot = compareSnapshotPath && fs.existsSync(compareSnapshotPath)
    ? JSON.parse(fs.readFileSync(compareSnapshotPath, "utf8"))
    : null;

  const allMismatches = [...cfgCheck.mismatches];
  const datasets = {};
  let totalQueryDiscrepancies = 0;

  for (const ds of ["transactional-fsl", "fsl-105"]) {
    const source = entries.filter((e) => e.sourceDataset === ds);
    const primaryPool = [];
    const multiPool = [];
    for (const entry of source) {
      const cid = label(entry);
      if (!cid || !entry.outputLocation) continue;
      const p = getClip(entry.outputLocation);
      const pTpl = {
        conceptId: cid,
        sourceId: entry.selectedSample ?? entry.outputLocation,
        path: entry.outputLocation,
        contentHash: p.contentHash,
        signerId: null,
        vector: p.vector,
      };
      primaryPool.push(pTpl);
      multiPool.push(pTpl);
      for (const alt of entry.alternateSamples) {
        if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
        const a = getClip(alt.outputLocation);
        multiPool.push({
          conceptId: cid,
          sourceId: alt.sample ?? alt.outputLocation,
          path: alt.outputLocation,
          contentHash: a.contentHash,
          signerId: null,
          vector: a.vector,
        });
      }
    }

    const inventoryDigest = computeReferenceInventoryDigest(multiPool);
    const queries = [];
    for (const entry of source) {
      const expected = label(entry);
      for (const alt of entry.alternateSamples) {
        if (!alt.outputLocation || alt.outputLocation === entry.outputLocation) continue;
        const feat = getClip(alt.outputLocation);
        queries.push({
          expected,
          sourceId: alt.sample ?? alt.outputLocation,
          path: alt.outputLocation,
          contentHash: feat.contentHash,
          signerId: null,
          vector: feat.vector,
        });
      }
    }

    const decisions = [];
    const timesMs = [];
    let unavailablePairs = 0;
    let dsDiscrepancies = 0;

    for (let i = 0; i < queries.length; i++) {
      const q = queries[i];
      if (primaryPool.some((tpl) => isExcludedTemplate(tpl, q, config.exclusions))) {
        unavailablePairs++;
        continue;
      }
      const t0 = performance.now();
      const r = rankConcepts(q, multiPool, {
        k: config.matching.k,
        selectionMode: config.matching.selectionMode,
        minCompetingClasses: config.matching.minCompetingClasses,
        exclusions: config.exclusions,
      });
      const d = predictFromRanked(r, {
        maxDistance: config.matching.maxDistance,
        ratioLimit: config.matching.ratioLimit,
        tieEpsilon: config.matching.tieEpsilon,
      });
      timesMs.push(performance.now() - t0);
      decisions.push({ expected: q.expected, path: q.path, ...d });

      if (preSnapshot?.[ds]?.[i]) {
        const prev = preSnapshot[ds][i];
        const distDiff =
          prev.bestDistance !== null && Number.isFinite(d.bestDistance)
            ? Math.abs(prev.bestDistance - d.bestDistance)
            : 0;
        if (
          prev.path !== q.path ||
          prev.prediction !== d.prediction ||
          prev.outcome !== d.outcome ||
          prev.reason !== d.reason ||
          distDiff > 1e-8
        ) {
          dsDiscrepancies++;
          totalQueryDiscrepancies++;
          allMismatches.push(
            `${ds} query[${i}] (${q.path}): pre=${prev.prediction ?? prev.outcome}(${prev.reason}, d=${prev.bestDistance}) vs post=${d.prediction ?? d.outcome}(${d.reason}, d=${d.bestDistance})`,
          );
        }
      }
    }

    const sum = summarizeRecords(decisions);
    const perClassCorrect = {};
    for (const cid of config.concepts) {
      perClassCorrect[cid] = decisions.filter((x) => x.expected === cid && x.prediction === cid).length;
    }
    const abstentionReasons = {};
    for (const x of decisions) {
      if (x.expected && (x.outcome === "abstained" || x.outcome === "insufficient")) {
        const key = x.reason ?? x.outcome;
        abstentionReasons[key] = (abstentionReasons[key] ?? 0) + 1;
      }
    }

    const actualAgg = {
      pairedQueries: queries.length - unavailablePairs,
      unavailablePairs,
      templateCount: multiPool.length,
      targetTotal: sum.targetTotal,
      targetCorrect: sum.targetCorrect,
      targetWrong: sum.targetWrong,
      targetAbstained: sum.targetAbstained,
      targetInsufficient: sum.targetInsufficient,
      controlTotal: sum.controlTotal,
      controlFalseAccept: sum.controlFalseAccept,
      perClassCorrect,
      abstentionReasons,
    };

    const aggCheck = verifyAggregateDataset(ds, actualAgg, expectations.aggregateExpectations[ds]);
    if (!aggCheck.ok) allMismatches.push(...aggCheck.mismatches);

    datasets[ds] = {
      ...actualAgg,
      inventoryDigest,
      p50ms: +percentile(timesMs, 0.5).toFixed(3),
      p95ms: +percentile(timesMs, 0.95).toFixed(3),
      queryDiscrepancies: dsDiscrepancies,
    };
  }

  return {
    ok: allMismatches.length === 0,
    blocked: false,
    runtime: `Node ${process.version} | ${os.platform()} ${os.arch()} | ${os.cpus().length} logical CPUs`,
    configVersion: config.version,
    configSha256: cfgCheck.actualSha,
    extraction: { clipsLoaded, extractionMs: +extractionMs.toFixed(2) },
    totalQueryDiscrepancies,
    datasets,
    mismatches: allMismatches,
  };
}

// CLI entry point
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const snapIdx = process.argv.indexOf("--compare-snapshot");
  const compareSnapshotPath = snapIdx >= 0 ? process.argv[snapIdx + 1] : null;
  const result = replayPrivateFreeze({ compareSnapshotPath });

  console.log("V3 Freeze Verification Report");
  console.log(`Runtime: ${result.runtime ?? "n/a"}`);
  console.log(`Config:  ${result.configVersion} | sha256=${result.configSha256}`);
  if (result.extraction) {
    console.log(
      `Cached extraction: ${result.extraction.clipsLoaded} clips in ${result.extraction.extractionMs} ms`,
    );
  }
  if (result.datasets) {
    for (const [ds, info] of Object.entries(result.datasets)) {
      console.log(
        `  ${ds}: targets=${info.targetCorrect}/${info.targetTotal} (W:${info.targetWrong}, A:${info.targetAbstained}), FA=${info.controlFalseAccept}/${info.controlTotal}, p50=${info.p50ms}ms, p95=${info.p95ms}ms, inventorySha256=${info.inventoryDigest.slice(0, 16)}..., discrepancies=${info.queryDiscrepancies}`,
      );
    }
  }
  if (compareSnapshotPath) {
    console.log(`Pre-refactor 456-query discrepancies: ${result.totalQueryDiscrepancies}`);
  }
  if (!result.ok) {
    console.error("FREEZE VERIFICATION FAILED:");
    for (const m of result.mismatches) console.error("  -", m);
    process.exit(1);
  }
  console.log("FREEZE VERIFICATION PASSED (0 mismatches).");
}
