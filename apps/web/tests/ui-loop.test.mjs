import assert from "node:assert/strict";
import test from "node:test";
import { iterate } from "../scripts/ui-loop.mjs";

test("UI loop reviews, edits and verifies before reviewing again", () => {
  const steps = [];
  const replies = ["FIX layout", "DONE layout", "PASS"];
  iterate(mode => { steps.push(mode); return replies.shift(); }, () => steps.push("check"));
  assert.deepEqual(steps, ["plan", "accept-edits", "check", "plan"]);
});

test("UI loop stops on blockers, check failure and the edit limit", () => {
  assert.throws(() => iterate(() => "BLOCKED", assert.fail), /paused/);
  assert.throws(() => iterate(mode => mode === "plan" ? "FIX layout" : "BLOCKED", assert.fail), /blocked/);
  assert.throws(() => iterate(() => "PASS", () => { throw Error("type errors"); }), /type errors/);
  let checks = 0;
  assert.throws(() => iterate(mode => mode === "plan" ? "FIX layout " + checks : "DONE", () => checks++), /paused/);
  assert.equal(checks, 3);
});

test("until-pass continues beyond three edits but stops on repeated findings", () => {
  let checks = 0;
  iterate(mode => mode !== "plan" ? "DONE" : checks === 4 ? "PASS" : "FIX item " + checks,
    () => checks++, Infinity);
  assert.equal(checks, 4);
  assert.throws(() => iterate(mode => mode === "plan" ? "FIX stuck" : "DONE",
    () => checks++, Infinity), /paused/);
  assert.equal(checks, 5);
});
