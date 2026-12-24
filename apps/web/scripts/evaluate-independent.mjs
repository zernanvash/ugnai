// Local offline independent evaluation runner for UGN.AI Recognition V3.
// Supports --validate <manifest>, --dry-run (synthetic fixtures), and
// --evaluate <manifest> --confirm-independent-holdout (guarded single-shot scoring).
// Never infers signer identity from filenames or biometrics; never stores PII.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import {
  RECOGNITION_V3_CONFIG,
  canonicalizeConfig,
  clipContentHash,
  extractV3Sequence,
  sha256Hex,
} from "./sign-sequence.mjs";
import {
  buildConfusionMatrix,
  percentile,
  predictFromRanked,
  rankConcepts,
  summarizeRecords,
} from "./sign-matcher.mjs";
import { computeReferenceInventoryDigest, loadFreezeExpectations, verifyConfigFreeze } from "./verify-v3-freeze.mjs";

const ALLOWED_SEPARATION_METHODS = new Set(["documented_disjoint_cohorts", "verifiable_signer_ids"]);
const ALLOWED_VARIANT_STATUSES = new Set(["expert_reviewed", "variant_flagged_for_review", "control_verified"]);
const REQUIRED_CONTROL_CATEGORIES = ["static_palm", "similar_number", "two_handed"];
const FORBIDDEN_PII_KEYS = new Set(["name", "fullName", "email", "phone", "signerName", "participantName", "faceEmbedding"]);
const SYNTHETIC_PROVENANCE_RE = /\b(synthetic|fictional|example|dry[-_]?run)\b/i;

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function resolveSafeClipPath(baseDir, relPath) {
  if (!isNonEmptyString(relPath)) return null;
  if (path.isAbsolute(relPath) || relPath.includes("\0")) return null;
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.split("/").includes("..")) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalized);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep) || !resolvedTarget.endsWith(".json")) {
    return null;
  }
  return resolvedTarget;
}

function readPreIkClip(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, error: "clip file not found" };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return { ok: false, error: "invalid JSON in clip file" };
  }
  if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length === 0) {
    return { ok: false, error: "clip missing non-empty pre-IK frames array" };
  }
  return { ok: true, clip: parsed };
}

function checkNoPiiKeys(obj, ctx, errors) {
  if (!obj || typeof obj !== "object") return;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_PII_KEYS.has(key)) {
      errors.push(`${ctx}: forbidden identifying field "${key}" (keep identities outside repository)`);
    }
  }
}

/**
 * Validate an independent evaluation manifest and its referenced pre-IK clip files
 * BEFORE running any recognition inference.
 */
export function validateEvaluationManifest(
  manifest,
  baseDir,
  config = RECOGNITION_V3_CONFIG,
  { allowSynthetic = false } = {},
) {
  const errors = [];
  const blockers = [];

  if (!manifest || typeof manifest !== "object") {
    return { ok: false, blocked: false, errors: ["Manifest must be a JSON object"], blockers: [] };
  }
  checkNoPiiKeys(manifest, "manifest", errors);

  if (!allowSynthetic) {
    if (manifest.syntheticExample === true || manifest.isSynthetic === true) {
      blockers.push("BLOCKED: synthetic_as_holdout — manifest is marked as a synthetic/fictional example and cannot be scored as approved holdout data");
    }
    if (isNonEmptyString(manifest.protocol?.referenceBankId) && SYNTHETIC_PROVENANCE_RE.test(manifest.protocol.referenceBankId)) {
      blockers.push(`BLOCKED: synthetic_as_holdout — protocol.referenceBankId="${manifest.protocol.referenceBankId}" is synthetic/fictional`);
    }
    if (isNonEmptyString(manifest.cohortSeparation?.evidenceRef) && SYNTHETIC_PROVENANCE_RE.test(manifest.cohortSeparation.evidenceRef)) {
      blockers.push(`BLOCKED: synthetic_as_holdout — cohortSeparation.evidenceRef="${manifest.cohortSeparation.evidenceRef}" is synthetic/fictional`);
    }
  }

  if (manifest.schemaVersion !== "ugnai-eval-manifest-v1") {
    errors.push(`Unsupported schemaVersion: expected "ugnai-eval-manifest-v1", got ${JSON.stringify(manifest.schemaVersion)}`);
  }

  // Verify frozen V3 config match
  const cfgCheck = verifyConfigFreeze(config, loadFreezeExpectations());
  if (!cfgCheck.ok) {
    errors.push(...cfgCheck.mismatches);
  }
  if (manifest.protocol?.frozenConfigVersion !== config.version) {
    errors.push(`protocol.frozenConfigVersion must be "${config.version}"`);
  }

  // Verify independent cohort / signer-group separation
  const sep = manifest.cohortSeparation;
  if (!sep || typeof sep !== "object") {
    blockers.push("BLOCKED: cohortSeparation section missing; independent signer separation is unproven");
  } else {
    if (!ALLOWED_SEPARATION_METHODS.has(sep.method)) {
      blockers.push(
        `BLOCKED: cohortSeparation.method="${sep.method ?? "missing"}" does not establish independent signer separation (require "documented_disjoint_cohorts" or "verifiable_signer_ids"; never infer from filenames or biometrics)`,
      );
    }
    if (!isNonEmptyString(sep.evidenceRef)) {
      blockers.push("BLOCKED: cohortSeparation.evidenceRef missing (must reference off-repo cohort/consent documentation)");
    }
    const refGroups = new Set(Array.isArray(sep.referenceSignerGroups) ? sep.referenceSignerGroups : []);
    const devGroups = new Set(Array.isArray(sep.developmentSignerGroups) ? sep.developmentSignerGroups : []);
    const evalGroups = new Set(Array.isArray(sep.evaluationSignerGroups) ? sep.evaluationSignerGroups : []);
    if (refGroups.size === 0 || evalGroups.size === 0) {
      blockers.push("BLOCKED: referenceSignerGroups and evaluationSignerGroups must both be non-empty");
    }
    for (const g of evalGroups) {
      if (refGroups.has(g)) errors.push(`split_overlap: evaluation signer group "${g}" overlaps referenceSignerGroups`);
      if (devGroups.has(g)) errors.push(`split_overlap: evaluation signer group "${g}" overlaps developmentSignerGroups`);
    }
  }

  const refBank = Array.isArray(manifest.referenceBank) ? manifest.referenceBank : [];
  const evalSamples = Array.isArray(manifest.evaluationSamples) ? manifest.evaluationSamples : [];
  if (refBank.length === 0) errors.push("referenceBank must be non-empty");
  if (evalSamples.length === 0) errors.push("evaluationSamples must be non-empty");

  const refSampleIds = new Set();
  const refHashes = new Set();
  const refPaths = new Set();
  const evalSampleIds = new Set();
  const evalHashes = new Set();
  const loadedReferences = [];
  const loadedEvaluations = [];
  const evalSignerGroupsSeen = new Set();
  const refSignerGroupsDeclared = new Set(sep?.referenceSignerGroups ?? []);
  const devSignerGroupsDeclared = new Set(sep?.developmentSignerGroups ?? []);
  const evalSignerGroupsDeclared = new Set(sep?.evaluationSignerGroups ?? []);

  const validateRecord = (rec, role, idx) => {
    const ctx = `${role}[${idx}]`;
    checkNoPiiKeys(rec, ctx, errors);
    if (!isNonEmptyString(rec.sampleId)) errors.push(`${ctx}: missing opaque sampleId`);
    if (!isNonEmptyString(rec.signerGroupId)) errors.push(`${ctx}: missing opaque signerGroupId`);
    if (!isNonEmptyString(rec.sourceProvenance)) errors.push(`${ctx}: missing sourceProvenance`);
    else if (!allowSynthetic && SYNTHETIC_PROVENANCE_RE.test(rec.sourceProvenance)) {
      blockers.push(`BLOCKED: ${ctx} (${rec.sampleId ?? "?"}): synthetic_as_holdout sourceProvenance="${rec.sourceProvenance}" cannot be used as approved holdout data`);
    }
    if (rec.evaluationAuthorized !== true) {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): missing evaluationAuthorized=true`);
    }
    if (rec.permissionStatus !== "active") {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): permissionStatus="${rec.permissionStatus}" (withdrawn/revoked/inactive samples are forbidden)`);
    }
    if (!ALLOWED_VARIANT_STATUSES.has(rec.variantReviewStatus)) {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): invalid variantReviewStatus="${rec.variantReviewStatus}"`);
    }
    if (rec.landmarkContract !== "pre-ik-normalized-v1") {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): landmarkContract must be "pre-ik-normalized-v1"`);
    }

    const safePath = resolveSafeClipPath(baseDir, rec.relPath);
    if (!safePath) {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): path_escape or invalid relPath "${rec.relPath}"`);
      return null;
    }
    const clipRes = readPreIkClip(safePath);
    if (!clipRes.ok) {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): ${clipRes.error}`);
      return null;
    }
    const contentHash = clipContentHash(clipRes.clip);
    if (!contentHash) {
      errors.push(`${ctx} (${rec.sampleId ?? "?"}): unable to compute motion contentHash`);
      return null;
    }
    return { clip: clipRes.clip, contentHash, safePath };
  };

  const refConceptsCovered = new Set();
  for (let i = 0; i < refBank.length; i++) {
    const rec = refBank[i];
    if (!config.concepts.includes(rec.conceptId)) {
      errors.push(`referenceBank[${i}]: unknown conceptId "${rec.conceptId}"`);
    } else {
      refConceptsCovered.add(rec.conceptId);
    }
    if (refSampleIds.has(rec.sampleId)) {
      errors.push(`referenceBank[${i}]: duplicate sampleId "${rec.sampleId}"`);
    }
    refSampleIds.add(rec.sampleId);
    if (rec.relPath) refPaths.add(rec.relPath.replace(/\\/g, "/").toLowerCase());
    if (refSignerGroupsDeclared.size > 0 && !refSignerGroupsDeclared.has(rec.signerGroupId)) {
      errors.push(`referenceBank[${i}]: signerGroupId "${rec.signerGroupId}" not declared in referenceSignerGroups`);
    }

    const loaded = validateRecord(rec, "referenceBank", i);
    if (loaded) {
      if (refHashes.has(loaded.contentHash)) {
        errors.push(`referenceBank[${i}] (${rec.sampleId}): duplicate_content within referenceBank`);
      }
      refHashes.add(loaded.contentHash);
      loadedReferences.push({ ...rec, ...loaded });
    }
  }

  for (const cid of config.concepts) {
    if (!refConceptsCovered.has(cid)) {
      errors.push(`referenceBank missing required concept "${cid}"`);
    }
  }

  const evalConceptsCovered = new Set();
  const controlCategoriesCovered = new Set();
  for (let i = 0; i < evalSamples.length; i++) {
    const rec = evalSamples[i];
    const isTarget = rec.expectedConcept !== null && rec.expectedConcept !== undefined;
    if (isTarget) {
      if (!config.concepts.includes(rec.expectedConcept)) {
        errors.push(`evaluationSamples[${i}]: unknown expectedConcept "${rec.expectedConcept}"`);
      } else {
        evalConceptsCovered.add(rec.expectedConcept);
      }
    } else {
      if (!isNonEmptyString(rec.controlCategory)) {
        errors.push(`evaluationSamples[${i}]: unrelated control missing controlCategory`);
      } else {
        controlCategoriesCovered.add(rec.controlCategory);
      }
    }

    if (evalSampleIds.has(rec.sampleId)) {
      errors.push(`evaluationSamples[${i}]: duplicate sampleId "${rec.sampleId}"`);
    }
    if (refSampleIds.has(rec.sampleId)) {
      errors.push(`evaluationSamples[${i}]: split_overlap sampleId "${rec.sampleId}" exists in referenceBank`);
    }
    evalSampleIds.add(rec.sampleId);

    const normRel = rec.relPath ? rec.relPath.replace(/\\/g, "/").toLowerCase() : "";
    if (normRel && refPaths.has(normRel)) {
      errors.push(`evaluationSamples[${i}]: split_overlap relPath "${rec.relPath}" exists in referenceBank`);
    }
    if (refSignerGroupsDeclared.has(rec.signerGroupId) || devSignerGroupsDeclared.has(rec.signerGroupId)) {
      errors.push(`evaluationSamples[${i}]: split_overlap signerGroupId "${rec.signerGroupId}" belongs to reference/development cohort`);
    }
    if (evalSignerGroupsDeclared.size > 0 && !evalSignerGroupsDeclared.has(rec.signerGroupId)) {
      errors.push(`evaluationSamples[${i}]: signerGroupId "${rec.signerGroupId}" not declared in evaluationSignerGroups`);
    }
    evalSignerGroupsSeen.add(rec.signerGroupId);

    const loaded = validateRecord(rec, "evaluationSamples", i);
    if (loaded) {
      if (refHashes.has(loaded.contentHash)) {
        errors.push(`evaluationSamples[${i}] (${rec.sampleId}): split_overlap duplicate_content matches referenceBank`);
      }
      if (evalHashes.has(loaded.contentHash)) {
        errors.push(`evaluationSamples[${i}] (${rec.sampleId}): duplicate_content within evaluationSamples`);
      }
      evalHashes.add(loaded.contentHash);
      loadedEvaluations.push({ ...rec, ...loaded });
    }
  }

  for (const cid of config.concepts) {
    if (!evalConceptsCovered.has(cid)) {
      errors.push(`evaluationSamples missing target coverage for concept "${cid}"`);
    }
  }
  for (const cat of REQUIRED_CONTROL_CATEGORIES) {
    if (!controlCategoriesCovered.has(cat)) {
      errors.push(`evaluationSamples missing required control category "${cat}"`);
    }
  }

  const inputDigest = sha256Hex(
    JSON.stringify({
      refHashes: [...refHashes].sort(),
      evalHashes: [...evalHashes].sort(),
      evalSignerGroupCount: evalSignerGroupsSeen.size,
    }),
  );

  return {
    ok: errors.length === 0 && blockers.length === 0,
    blocked: blockers.length > 0,
    errors,
    blockers,
    configSha256: cfgCheck.actualSha,
    inputDigest,
    distinctEvaluationSignerGroups: evalSignerGroupsSeen.size,
    loadedReferences,
    loadedEvaluations,
  };
}

/**
 * Score a validated independent evaluation manifest using frozen V3.
 * Separates expected labels from matcher inputs and emits aggregate-only results.
 */
export function runValidatedEvaluation(validated, { config = RECOGNITION_V3_CONFIG, ledgerPath = null, allowRescore = false } = {}) {
  if (!validated.ok) {
    throw new Error(`Cannot evaluate invalid/blocked manifest: ${[...validated.blockers, ...validated.errors].join("; ")}`);
  }

  // Guard against accidental repeated scoring of the exact same (configSha256, inputDigest)
  const runKey = `${validated.configSha256}:${validated.inputDigest}`;
  let ledger = {};
  if (ledgerPath && fs.existsSync(ledgerPath)) {
    ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
    if (ledger[runKey] && !allowRescore) {
      throw new Error(
        `Refusing repeated scoring: runKey ${runKey.slice(0, 24)}... was already scored on ${ledger[runKey].evaluatedAt}. Pass --allow-rescore only for an explicitly documented re-run.`,
      );
    }
  }

  const tExt0 = performance.now();
  const templates = validated.loadedReferences.map((r) => ({
    conceptId: r.conceptId,
    sourceId: r.sampleId,
    path: r.relPath,
    contentHash: r.contentHash,
    signerId: r.signerGroupId,
    vector: extractV3Sequence(r.clip.frames, config),
  }));
  const queryInputs = validated.loadedEvaluations.map((e) => ({
    // Expected label and variant review metadata kept strictly separate from matcher query object
    expected: e.expectedConcept ?? null,
    signerGroupId: e.signerGroupId,
    controlCategory: e.controlCategory ?? null,
    variantReviewStatus: e.variantReviewStatus,
    uncertaintyFlag: Boolean(e.uncertaintyFlag),
    query: {
      sourceId: e.sampleId,
      path: e.relPath,
      contentHash: e.contentHash,
      signerId: e.signerGroupId,
      vector: extractV3Sequence(e.clip.frames, config),
    },
  }));
  const extractionMs = performance.now() - tExt0;

  const referenceInventoryDigest = computeReferenceInventoryDigest(templates);
  const decisions = [];
  const queryTimesMs = [];
  let fallbacksTotal = 0;

  for (const item of queryInputs) {
    const t0 = performance.now();
    const ranked = rankConcepts(item.query, templates, {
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
    queryTimesMs.push(performance.now() - t0);
    fallbacksTotal += ranked.fallbacksUsed;
    decisions.push({
      expected: item.expected,
      signerGroupId: item.signerGroupId,
      controlCategory: item.controlCategory,
      variantReviewStatus: item.variantReviewStatus,
      uncertaintyFlag: item.uncertaintyFlag,
      ...decision,
    });
  }

  const summary = summarizeRecords(decisions);
  const confusionMatrix = buildConfusionMatrix(decisions, config.concepts);
  const perSignRecall = {};
  for (const cid of config.concepts) {
    const sub = decisions.filter((d) => d.expected === cid);
    const hits = sub.filter((d) => d.prediction === cid).length;
    const abstained = sub.filter((d) => d.outcome === "abstained").length;
    const insufficient = sub.filter((d) => d.outcome === "insufficient").length;
    perSignRecall[cid] = {
      correct: hits,
      total: sub.length,
      abstained,
      insufficient,
      recall: sub.length ? +(hits / sub.length).toFixed(4) : 0,
    };
  }
  const perSignerSummary = {};
  for (const groupId of [...new Set(decisions.map((d) => d.signerGroupId))].sort()) {
    perSignerSummary[groupId] = summarizeRecords(decisions.filter((d) => d.signerGroupId === groupId));
  }
  const variantReviewBreakdown = {};
  let uncertaintyFlaggedCount = 0;
  for (const d of decisions) {
    variantReviewBreakdown[d.variantReviewStatus] = (variantReviewBreakdown[d.variantReviewStatus] ?? 0) + 1;
    if (d.uncertaintyFlag) uncertaintyFlaggedCount += 1;
  }
  const abstentionsByReason = {};
  for (const d of decisions) {
    if (d.outcome === "abstained" || d.outcome === "insufficient") {
      const k = d.reason ?? d.outcome;
      abstentionsByReason[k] = (abstentionsByReason[k] ?? 0) + 1;
    }
  }

  const report = {
    evaluatedAt: new Date().toISOString(),
    runtime: `Node ${process.version} | ${os.platform()} ${os.arch()} | ${os.cpus().length} logical CPUs`,
    frozenConfigVersion: config.version,
    configSha256: validated.configSha256,
    inputDigest: validated.inputDigest,
    referenceInventoryDigest,
    distinctEvaluationSignerGroups: validated.distinctEvaluationSignerGroups,
    referenceCount: templates.length,
    evaluationCount: queryInputs.length,
    kFallbacksTotal: fallbacksTotal,
    timing: {
      extractionMs: +extractionMs.toFixed(2),
      p50QueryMs: +percentile(queryTimesMs, 0.5).toFixed(3),
      p95QueryMs: +percentile(queryTimesMs, 0.95).toFixed(3),
    },
    summary,
    perSignRecall,
    perSignerSummary,
    variantReviewBreakdown,
    uncertaintyFlaggedCount,
    abstentionsByReason,
    confusionMatrix,
  };

  if (ledgerPath) {
    ledger[runKey] = {
      evaluatedAt: report.evaluatedAt,
      frozenConfigVersion: report.frozenConfigVersion,
      inputDigest: report.inputDigest,
    };
    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2), "utf8");
  }

  return report;
}

// ============================================================================
// Synthetic Dry-Run Fixture Builder (zero private data)
// ============================================================================
import { buildSyntheticClip } from "../lib/motion/syntheticClips.mjs";
export { buildSyntheticClip };

export function runSyntheticDryRun() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-eval-dryrun-"));
  try {
    const clipsDir = path.join(tmpDir, "clips");
    fs.mkdirSync(clipsDir, { recursive: true });

    const writeClip = (name, clip) => {
      const rel = `clips/${name}.json`;
      fs.writeFileSync(path.join(tmpDir, rel), JSON.stringify(clip), "utf8");
      return rel;
    };

    const referenceBank = [];
    for (const cid of RECOGNITION_V3_CONFIG.concepts) {
      for (const idx of [1, 2]) {
        referenceBank.push({
          sampleId: `ref_${cid}_${idx}`,
          signerGroupId: `ref_cohort_${idx}`,
          conceptId: cid,
          relPath: writeClip(`ref_${cid}_${idx}`, buildSyntheticClip(cid, idx * 0.2)),
          sourceProvenance: "synthetic-dryrun-v1",
          evaluationAuthorized: true,
          permissionStatus: "active",
          variantReviewStatus: "expert_reviewed",
          landmarkContract: "pre-ik-normalized-v1",
        });
      }
    }

    const evaluationSamples = [];
    for (const cid of RECOGNITION_V3_CONFIG.concepts) {
      evaluationSamples.push({
        sampleId: `eval_${cid}_1`,
        signerGroupId: "eval_cohort_A",
        expectedConcept: cid,
        controlCategory: null,
        relPath: writeClip(`eval_${cid}_1`, buildSyntheticClip(cid, 0.35)),
        sourceProvenance: "synthetic-dryrun-v1",
        evaluationAuthorized: true,
        permissionStatus: "active",
        variantReviewStatus: "expert_reviewed",
        landmarkContract: "pre-ik-normalized-v1",
      });
    }
    for (const [kind, cat] of [
      ["ctrl_static_palm", "static_palm"],
      ["ctrl_similar_number", "similar_number"],
      ["ctrl_two_handed", "two_handed"],
    ]) {
      evaluationSamples.push({
        sampleId: `eval_${cat}_1`,
        signerGroupId: "eval_cohort_B",
        expectedConcept: null,
        controlCategory: cat,
        relPath: writeClip(`eval_${cat}_1`, buildSyntheticClip(kind, 0)),
        sourceProvenance: "synthetic-dryrun-v1",
        evaluationAuthorized: true,
        permissionStatus: "active",
        variantReviewStatus: "control_verified",
        landmarkContract: "pre-ik-normalized-v1",
      });
    }

    const baseManifest = {
      schemaVersion: "ugnai-eval-manifest-v1",
      protocol: {
        frozenConfigVersion: RECOGNITION_V3_CONFIG.version,
        referenceBankId: "synthetic-ref-v1",
        concepts: RECOGNITION_V3_CONFIG.concepts,
        requiredControls: REQUIRED_CONTROL_CATEGORIES,
      },
      cohortSeparation: {
        method: "documented_disjoint_cohorts",
        evidenceRef: "off-repo-synthetic-protocol-001",
        referenceSignerGroups: ["ref_cohort_1", "ref_cohort_2"],
        developmentSignerGroups: ["dev_cohort_1"],
        evaluationSignerGroups: ["eval_cohort_A", "eval_cohort_B"],
      },
      referenceBank,
      evaluationSamples,
    };

    const validated = validateEvaluationManifest(baseManifest, tmpDir, RECOGNITION_V3_CONFIG, { allowSynthetic: true });
    const ledgerPath = path.join(tmpDir, "eval-ledger.json");
    const report = runValidatedEvaluation(validated, { ledgerPath });

    // Refusal checks
    const refusals = {};
    const checkRefusal = (name, mutator, options = { allowSynthetic: true }) => {
      const copy = structuredClone(baseManifest);
      mutator(copy);
      const res = validateEvaluationManifest(copy, tmpDir, RECOGNITION_V3_CONFIG, options);
      refusals[name] = { rejected: !res.ok, blocked: res.blocked, detail: (res.blockers[0] ?? res.errors[0] ?? "accepted") };
    };

    checkRefusal("synthetic_as_holdout", () => {}, { allowSynthetic: false });
    checkRefusal("missing_consent", (m) => { m.evaluationSamples[0].evaluationAuthorized = false; });
    checkRefusal("withdrawn_permission", (m) => { m.evaluationSamples[0].permissionStatus = "withdrawn"; });
    checkRefusal("path_escape", (m) => { m.evaluationSamples[0].relPath = "../escape.json"; });
    checkRefusal("forbidden_pii", (m) => { m.evaluationSamples[0].signerName = "Fictional Person"; });
    checkRefusal("missing_control_category", (m) => {
      m.evaluationSamples = m.evaluationSamples.filter((s) => s.controlCategory !== "two_handed");
    });
    checkRefusal("unproven_cohort_separation", (m) => { m.cohortSeparation.method = "inferred_from_filename"; });
    checkRefusal("signer_split_overlap", (m) => { m.evaluationSamples[0].signerGroupId = "ref_cohort_1"; });
    checkRefusal("duplicate_content_across_split", (m) => {
      m.evaluationSamples[0].relPath = writeClip("dup_of_ref", buildSyntheticClip("hello", 0.2));
    });

    // Repeat-scoring guard check
    let repeatBlocked = false;
    try {
      runValidatedEvaluation(validated, { ledgerPath });
    } catch (err) {
      repeatBlocked = String(err.message).includes("Refusing repeated scoring");
    }
    refusals.repeat_scoring_guard = { rejected: repeatBlocked, blocked: false, detail: repeatBlocked ? "blocked repeat runKey" : "FAILED" };

    return { ok: validated.ok && Object.values(refusals).every((r) => r.rejected), report, refusals };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// CLI entry point
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  if (argv.includes("--dry-run")) {
    const res = runSyntheticDryRun();
    console.log("Independent Evaluation Runner — Synthetic Dry Run (no private data)");
    console.log(`Config: ${res.report.frozenConfigVersion} | sha256=${res.report.configSha256}`);
    console.log(`Input digest: ${res.report.inputDigest}`);
    console.log(`Distinct eval signer groups: ${res.report.distinctEvaluationSignerGroups}`);
    console.log("Aggregate summary:", res.report.summary);
    console.log("Confusion matrix:");
    console.table(res.report.confusionMatrix);
    console.log("Refusal checks:");
    console.table(res.refusals);
    if (!res.ok) process.exit(1);
    console.log("SYNTHETIC DRY RUN PASSED.");
    process.exit(0);
  }

  const valIdx = argv.indexOf("--validate");
  const evalIdx = argv.indexOf("--evaluate");
  const manifestPath = valIdx >= 0 ? argv[valIdx + 1] : evalIdx >= 0 ? argv[evalIdx + 1] : null;
  if (!manifestPath) {
    console.error("Usage:\n  node scripts/evaluate-independent.mjs --dry-run\n  node scripts/evaluate-independent.mjs --validate <manifest.json>\n  node scripts/evaluate-independent.mjs --evaluate <manifest.json> --confirm-independent-holdout [--ledger <ledger.json>]");
    process.exit(2);
  }

  const resolvedManifest = path.resolve(manifestPath);
  const manifest = JSON.parse(fs.readFileSync(resolvedManifest, "utf8"));
  const validated = validateEvaluationManifest(manifest, path.dirname(resolvedManifest));

  if (valIdx >= 0) {
    console.log(`Validation-only check: ${validated.ok ? "VALID" : validated.blocked ? "BLOCKED" : "INVALID"}`);
    if (validated.blockers.length) console.error("Blockers:\n  -", validated.blockers.join("\n  - "));
    if (validated.errors.length) console.error("Errors:\n  -", validated.errors.join("\n  - "));
    process.exit(validated.ok ? 0 : 1);
  }

  if (!argv.includes("--confirm-independent-holdout")) {
    console.error("Refusing to score holdout without explicit --confirm-independent-holdout flag.");
    process.exit(2);
  }
  if (!validated.ok) {
    console.error("Refusing to score invalid or blocked manifest:");
    for (const msg of [...validated.blockers, ...validated.errors]) console.error("  -", msg);
    process.exit(1);
  }
  const ledgerIdx = argv.indexOf("--ledger");
  const ledgerPath = ledgerIdx >= 0 ? path.resolve(argv[ledgerIdx + 1]) : null;
  const report = runValidatedEvaluation(validated, {
    ledgerPath,
    allowRescore: argv.includes("--allow-rescore"),
  });
  console.log(JSON.stringify(report, null, 2));
}
