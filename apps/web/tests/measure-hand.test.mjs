import test from "node:test";
import assert from "node:assert/strict";
import { sequence, distance } from "../scripts/sign-sequence.mjs";
import { measureHand } from "../lib/motion/measureHand.ts";

function sample(i, scale = 1) {
  const point = (x,z) => [scale*x,0,scale*z];
  const hand = Array.from({length:21}, (_,j) => point(i,j));
  const pose = Array(17).fill(point(0,0));
  pose[12] = point(10,0);
  return { t:i/24, pose, rightHand:hand, confidence:{pose:1,right:1} };
}

test("measurement is scale independent and accounts for an untracked lead-in", () => {
  const frames = Array.from({length:12}, (_,i) => sample(i));
  const m = measureHand(frames,"right");
  assert.ok(m.horizontalSpan > 0);
  assert.deepEqual(m.fingerBend,[0,0,0,0]);
  assert.deepEqual(measureHand(frames.map((_,i)=>sample(i,5)),"right"),m);
  assert.equal(measureHand(frames,"left"), null);
  assert.deepEqual(measureHand([...Array(30).fill({}),...frames],"right"),m);
});

test("occluded or degenerate frames cannot join unrelated partial observations", () => {
  for (const change of [f => f.confidence.right = 0.2, f => f.pose[11] = f.pose[12],
    f => f.rightHand[6] = f.rightHand[5], f => f.rightHand = null]) {
    const frames = Array.from({length:13}, (_,i) => sample(i));
    change(frames[6]);
    assert.equal(measureHand(frames,"right"),null);
  }
});

test("sequence matching preserves order, tolerates repeated samples and rejects broken tracks", () => {
  const frames = Array.from({length:12}, (_,i) => sample(i));
  const path = sequence(frames);
  assert.equal(distance(path, path.flatMap(row => [row, row])), 0);
  assert.ok(distance(path, [...path].reverse()) > .1);
  assert.deepEqual(sequence(frames.map((_,i) => sample(i, 2))), path);
  const mirrored = frames.map(f => ({
    ...f, confidence:{pose:1,left:1}, rightHand:null,
    leftHand:f.rightHand.map(([x,y,z]) => [10-x,y,z]),
  }));
  assert.equal(distance(path, sequence(mirrored)), 0);
  frames[5].rightHand[4][0] = NaN;
  assert.equal(sequence(frames), null);
  frames[5].rightHand = null;
  assert.equal(sequence(frames), null);
});
