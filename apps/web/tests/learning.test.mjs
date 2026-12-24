import { finishRound, practiceDay, courseSummary } from "../lib/practice.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { connect } from "../lib/db.mjs";
import {
  BEGINNER_LESSON_ID,
  lessons, lessonInventory,
  buildBeginnerLesson,
  getLearnerProgress,
  isClipEligibleForTeaching,
  saveLearnerProgress,
} from "../lib/learning.mjs";
import { GET as getProgressApi, PUT as putProgressApi } from "../app/api/learn/progress/route.ts";

const schema001 = fs.readFileSync(new URL("../db/001.sql", import.meta.url), "utf8");
const demoSql = fs.readFileSync(new URL("../db/demo.sql", import.meta.url), "utf8");

async function setupDemoDb() {
  const db = connect(undefined, ":memory:");
  await db.script(schema001);
  await db.script(fs.readFileSync(new URL("../db/003_learning.sql", import.meta.url), "utf8"));
  await db.script(demoSql);
  return db;
}

test("buildBeginnerLesson assembles 3 greetings, excludes unreviewed clips, and avoids ambiguous distractors", async () => {
  const db = await setupDemoDb();
  try {
    const lesson = await buildBeginnerLesson(db);
    assert.equal(lesson.id, BEGINNER_LESSON_ID);
    assert.equal(lesson.available, true);
    assert.equal(lesson.fixtureMode, true);
    assert.equal(lesson.concepts.length, 3);
    assert.deepEqual(
      lesson.concepts.map((c) => c.id),
      ["hello", "thanks", "morning"],
    );

    // 'hello' has 2 clips in demo.sql: 'a' (Expert Validated) and 'b' (Community Submitted).
    // Only 'a' is eligible for scored teaching content; 'b' MUST be excluded!
    const hello = lesson.concepts[0];
    assert.equal(hello.eligibleClips.length, 1);
    assert.equal(hello.eligibleClips[0].id, "a");
    assert.equal(hello.excludedClipCount, 1);
    assert.equal(isClipEligibleForTeaching({ id: "b", status: "Community Submitted" }), false);
    assert.equal(isClipEligibleForTeaching({ id: "a", status: "Expert Validated" }), true);

    // Quiz mixes sign-to-meaning (for validated clip) and text-only vocabulary-recall (for clips not yet available)
    assert.equal(lesson.questions.length, 3);
    assert.equal(lesson.questions[0].questionKind, "sign-to-meaning");
    assert.equal(lesson.questions[1].questionKind, "vocabulary-recall");
    assert.equal(lesson.questions[2].questionKind, "vocabulary-recall");

    // Never include ambiguous shared-label 'Light' as a distractor
    for (const q of lesson.questions) {
      assert.ok(q.options.length === 3);
      assert.ok(q.options.some((o) => o.id === q.correctOptionId));
      assert.ok(q.options.every((o) => o.english.toLowerCase() !== "light"));
    }
  } finally {
    db.close();
  }
});

test("buildBeginnerLesson handles withdrawn clips and empty database honestly", async () => {
  const db = await setupDemoDb();
  try {
    // Withdraw publish permission on clip-a
    await db.query(
      "UPDATE permissions SET withdrawn_at='2026-12-18 12:00:00' WHERE media_id='clip-a' AND purpose='publish'",
    );
    const afterWithdraw = await buildBeginnerLesson(db);
    assert.equal(afterWithdraw.available, true);
    const hello = afterWithdraw.concepts.find((c) => c.id === "hello");
    assert.equal(hello.eligibleClips.length, 0);
    const qHello = afterWithdraw.questions.find((q) => q.conceptId === "hello");
    assert.equal(qHello.questionKind, "vocabulary-recall");
    assert.equal(qHello.clip, null);
  } finally {
    db.close();
  }

  // Empty database -> honest unavailable state
  const emptyDb = connect(undefined, ":memory:");
  try {
    await emptyDb.script(schema001);
    const emptyLesson = await buildBeginnerLesson(emptyDb);
    assert.equal(emptyLesson.available, false);
    assert.equal(emptyLesson.concepts.length, 0);
    assert.equal(emptyLesson.questions.length, 0);
  } finally {
    emptyDb.close();
  }
});

test("learner progress persists across reloads, prevents completion double-counting, and isolates accounts", async () => {
  const db = await setupDemoDb();
  try {
    db.script = () => assert.fail("Progress requests must never execute schema scripts");
    // Learner A starts lesson, finishes quiz with 1 missed item ('morning')
    const p1 = await saveLearnerProgress(db, "https://auth.local/user-a", {
      lessonId: BEGINNER_LESSON_ID,
      phase: "complete",
      currentStep: 2,
      exploredConceptIds: ["hello", "thanks", "morning"],
      missedConceptIds: ["morning"],
      attemptedIds: ["hello", "morning", "thanks"],
      score: 2,
      totalQuestions: 3,
      completed: true,
    });
    assert.equal(p1.completionsCount, 1);
    assert.ok(p1.completedAt);
    assert.deepEqual(p1.missedConceptIds, ["morning"]);
    assert.equal(p1.bestScore, 2);
    assert.equal(p1.practice.cards.morning.level, 0);
    assert.equal(p1.practice.cards.hello.level, 1);

    // Learner A retries missed item and masters it -> completionsCount MUST stay 1 (no double counting!)
    const p2 = await saveLearnerProgress(db, "https://auth.local/user-a", {
      lessonId: BEGINNER_LESSON_ID,
      phase: "complete",
      currentStep: 2,
      exploredConceptIds: ["morning"],
      missedConceptIds: [],
      attemptedIds: ["morning"],
      score: 3,
      totalQuestions: 3,
      completed: true,
    });
    assert.equal(p2.completionsCount, 1);
    assert.equal(p2.completedAt, p1.completedAt);
    assert.equal(p2.bestScore, 3);
    assert.equal(p2.practice.streak, 1);
    assert.equal(p2.practice.cards.morning.level, 1);
    assert.deepEqual(p2.practice.cards.hello, p1.practice.cards.hello);
    assert.deepEqual(p2.missedConceptIds, []);

    // Learner B is completely isolated from Learner A
    const bBefore = await getLearnerProgress(db, "https://auth.local/user-b", BEGINNER_LESSON_ID);
    assert.equal(bBefore, null);

    // API rejects anonymous requests cleanly (401)
    const anonGet = await getProgressApi(new Request("http://127.0.0.1/api/learn/progress"));
    assert.equal(anonGet.status, 401);
    const anonPut = await putProgressApi(
      new Request("http://127.0.0.1/api/learn/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "explore", currentStep: 1 }),
      }),
    );
    assert.equal(anonPut.status, 401);
  } finally {
    db.close();
  }
});

test("practice days, spaced recall, early repeats and lost streaks", () => {
  const day = practiceDay(Date.parse("2026-01-01T15:59:59Z"));
  assert.equal(practiceDay(Date.parse("2026-01-01T16:00:00Z")), day + 1);
  const first = finishRound(null, ["hello"], [], day);
  assert.deepEqual(finishRound(first, ["hello"], [], day), first);
  const second = finishRound(first, ["hello"], [], day + 1);
  assert.equal(second.streak, 2);
  assert.equal(second.cards.hello.due, day + 4);
  const missed = finishRound(second, ["hello"], ["hello"], day + 4);
  assert.equal(missed.streak, 1);
  assert.equal(missed.longest, 2);
  assert.deepEqual(missed.cards.hello, { level: 0, due: day + 4 });
});

test("beginner path covers three distinct lessons without mixing questions or accounts", async (t) => {
  const db = await setupDemoDb();
  t.after(() => db.close());
  const all = new Set();
  for (const id of ["everyday-greetings", "people", "daily-needs"]) {
    const lesson = await buildBeginnerLesson(db, id);
    assert.equal(lesson.id, id);
    assert.equal(lesson.questions.length, 3);
    for (const q of lesson.questions) {
      all.add(q.conceptId);
      assert.equal(new Set(q.options.map(o => o.filipino)).size, 3);
      assert.ok(q.options.every(o => lesson.concepts.some(c => c.id === o.id)));
    }
  }
  assert.equal(all.size, 9);
  const data = {lessonId:"people", phase:"complete", completed:true, totalQuestions:3,
    score:2, attemptedIds:["family","friend","teacher"], missedConceptIds:["friend"]};
  const result = await saveLearnerProgress(db, "one", data);
  assert.equal(result.practice.cards.family.level, 1);
  assert.equal(result.practice.cards.friend.level, 0);
  assert.equal(await getLearnerProgress(db, "one", "daily-needs"), null);
  assert.equal(await getLearnerProgress(db, "two", "people"), null);
  await assert.rejects(saveLearnerProgress(db, "one", {...data, lessonId:"unknown"}));
  await assert.rejects(saveLearnerProgress(db, "one", {...data, attemptedIds:["hello"]}));
});

test("incomplete units and unapproved vocabulary cannot generate trivial quizzes", async (t) => {
  const db = await setupDemoDb();
  t.after(() => db.close());
  await db.query("UPDATE concept_versions SET displayed=0 WHERE concept_id='teacher'");
  assert.equal((await buildBeginnerLesson(db, "people")).available, false);
  await db.query("UPDATE concept_versions SET summary='Unreviewed' WHERE concept_id='hello'");
  assert.equal((await buildBeginnerLesson(db)).available, false);
});

test("consecutive days in different lessons share a streak but keep cards separate", async (t) => {
  const db = await setupDemoDb();
  t.after(() => db.close());
  const previous = finishRound(null, ["hello"], [], practiceDay() - 1);
  await db.query("INSERT INTO learner_progress(learner_id,lesson_id,practice_json) VALUES ($1,$2,$3)",
    ["learner", BEGINNER_LESSON_ID, JSON.stringify(previous)]);
  const result = await saveLearnerProgress(db, "learner", {
    lessonId: "people", phase: "complete", completed: true, totalQuestions: 3,
    score: 3, attemptedIds: ["family", "friend", "teacher"],
  });
  assert.equal(result.practice.streak, 2);
  assert.deepEqual(Object.keys(result.practice.cards).sort(), ["family", "friend", "teacher"]);
});

test("vocabulary requires expert review of each displayed revision and respects later corrections", async (t) => {
  const db = await setupDemoDb();
  t.after(() => db.close());
  await db.script(`
    UPDATE concept_versions SET summary='Edited';
    INSERT INTO reviews(id, concept_id, revision, reviewer, decision, feedback, created_at)
    SELECT 'check-'||concept_id, concept_id, revision, 'sample', 'Expert Validated', 'Test', '2025-01-01'
    FROM concept_versions WHERE displayed=1;
  `);
  assert.equal((await buildBeginnerLesson(db)).available, false);
  await db.query("UPDATE reviews SET reviewer='reviewer' WHERE concept_id IS NOT NULL");
  const approved = await buildBeginnerLesson(db);
  assert.equal(approved.available, true);
  assert.ok(approved.questions.every(q => !q.clip));
  await db.query(`INSERT INTO reviews(id,concept_id,revision,reviewer,decision,feedback)
    VALUES('later','hello',1,'reviewer','Needs Correction','Test')`);
  assert.equal((await buildBeginnerLesson(db)).available, false);
});

test("eight units expose complete preview lessons and no fixture approvals", async t => {
  const db = await setupDemoDb();
  t.after(() => db.close());
  assert.equal(new Set(lessons.map(l => l.unit)).size, 8);
  assert.equal(new Set(lessons.map(l => l.id)).size, 17);
  assert.equal(new Set(lessons.flatMap(l => l.ids)).size, 51);
  assert.ok((await lessonInventory(db)).every(l => !l.available));
  const catalog = await lessonInventory(db, { allowFixtures: true });
  for (const item of catalog) {
    const lesson = await buildBeginnerLesson(db, item.id, catalog);
    assert.ok(lesson.available, item.id);
    assert.equal(lesson.questions.length, 3);
    for (const q of lesson.questions) {
      assert.equal(q.options.filter(o => o.id === q.correctOptionId).length, 1);
      assert.equal(q.conceptId, q.correctOptionId);
    }
    if (item.unit !== 1) {
      assert.deepEqual(lesson.questions.map(q => q.questionKind),
        ["vocabulary-recall", "english-to-filipino", "filipino-to-english"]);
      assert.equal(lesson.questions[1].prompt, lesson.concepts[1].english);
      assert.equal(lesson.questions[2].prompt, lesson.concepts[2].filipino);
    }
  }
});

test("course recommendations prioritize overdue cards and ignore withheld lessons and repeat completions", () => {
  const path = lessons.map(l => ({ ...l, available: l.id !== "people" }));
  const done = { lessonId: "daily-needs", completionsCount: 1,
    practice: { cards: { food: { due: 3 }, water: { due: 5 } } } };
  const records = [done, done, { lessonId: "people", completionsCount: 1,
    practice: { cards: { family: { due: 1 } } } }, { lessonId: "alphabet", exploredConceptIds: ["letter"] }];
  const summary = courseSummary(path, records, 4);
  assert.equal(summary.completed, 1);
  assert.equal(summary.units, 0);
  assert.equal(summary.due, 1);
  assert.equal(summary.target.id, "daily-needs");
  assert.equal(courseSummary(path, records, 2).target.id, "alphabet");
  assert.equal(courseSummary(path, [], 1).target.id, "everyday-greetings");
  const full = courseSummary(lessons.map(l => ({ ...l, available: true })),
    lessons.map(l => ({ lessonId: l.id, completionsCount: 1 })), 5);
  assert.equal(full.units, 8);
  assert.equal(full.completed, 17);
  assert.equal(full.target, undefined);
});
