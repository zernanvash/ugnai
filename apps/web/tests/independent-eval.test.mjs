import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runSyntheticDryRun,
  validateEvaluationManifest,
} from "../scripts/evaluate-independent.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

test("independent evaluation runner passes synthetic dry-run and rejects all 10 refusal cases", () => {
  const res = runSyntheticDryRun();
  assert.equal(res.ok, true);
  assert.equal(res.report.summary.targetCorrect, 5);
  assert.equal(res.report.summary.targetTotal, 5);
  assert.equal(res.report.summary.targetWrong, 0);
  assert.equal(res.report.summary.controlFalseAccept, 0);
  assert.equal(res.report.summary.controlTotal, 3);
  assert.equal(res.report.distinctEvaluationSignerGroups, 2);
  assert.ok(res.report.perSignerSummary.eval_cohort_A);
  assert.ok(res.report.perSignerSummary.eval_cohort_B);
  assert.equal(res.report.perSignerSummary.eval_cohort_A.targetCorrect, 5);
  assert.equal(res.report.perSignerSummary.eval_cohort_B.controlAbstained, 3);
  assert.equal(res.report.variantReviewBreakdown.expert_reviewed, 5);
  assert.equal(res.report.variantReviewBreakdown.control_verified, 3);

  const expectedRefusals = [
    "synthetic_as_holdout",
    "missing_consent",
    "withdrawn_permission",
    "path_escape",
    "forbidden_pii",
    "missing_control_category",
    "unproven_cohort_separation",
    "signer_split_overlap",
    "duplicate_content_across_split",
    "repeat_scoring_guard",
  ];
  for (const name of expectedRefusals) {
    assert.ok(res.refusals[name], `Missing refusal check "${name}"`);
    assert.equal(res.refusals[name].rejected, true, `Expected refusal check "${name}" to be rejected`);
  }
  assert.equal(res.refusals.synthetic_as_holdout.blocked, true);
  assert.equal(res.refusals.unproven_cohort_separation.blocked, true);
});

test("fictional example manifest is deterministically refused as non-holdout data", () => {
  const manifestPath = path.join(repoRoot, "docs/evaluation/example-fictional-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const res = validateEvaluationManifest(manifest, path.dirname(manifestPath));
  assert.equal(res.ok, false);
  assert.equal(res.blocked, true);
  assert.ok(
    res.blockers.some((b) => b.includes("synthetic_as_holdout")),
    `Expected synthetic_as_holdout blocker, got: ${res.blockers.join("; ")}`,
  );
});
