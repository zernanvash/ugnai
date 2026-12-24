import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStudio, submit, decide, history, published } from "../lib/studio.mjs";

test("studio keeps reviewed copy through corrections, stale edits and restoration", t => {
  const db = openStudio(":memory:");
  t.after(() => db.close());
  const lesson = "people";
  const copy = { title: "Introducing people", filipinoTitle: "Mga Tao", intro: "Learn three words.",
    notes: ["Family context", "Friend context", "Teacher context"] };
  const propose = (base, changes = {}) => submit(db, lesson, base, { ...copy, ...changes }, "Edit lesson");
  const review = (n, status = "Approved") => decide(db, lesson, n, status, "Review note");
  assert.throws(() => propose(0, { title: " " }));
  assert.throws(() => propose(0, { notes: ["missing"] }));
  propose(0);
  assert.throws(() => propose(0));
  assert.throws(() => review(1, "invalid"));
  assert.equal(published(db).size, 0);
  review(1);
  assert.throws(() => review(1));
  propose(1, { title: "Replace" });
  assert.deepEqual(published(db).get(lesson), copy);
  review(2, "Needs correction");
  assert.deepEqual(published(db).get(lesson), copy);
  propose(2, { title: "Latest" });
  review(3);
  submit(db, lesson, 3, history(db, lesson)[2].copy, "Restore revision 1");
  assert.equal(published(db).get(lesson).title, "Latest");
  review(4);
  assert.deepEqual(published(db).get(lesson), copy);
  assert.equal(history(db, lesson).length, 4);
  assert.equal(published(db).has("alphabet"), false);
});

test("account reviews require an independent current expert and the same displayed vocabulary", t => {
  const db = openStudio(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync("db/001.sql", "utf8"));
  db.exec(readFileSync("db/demo.sql", "utf8"));
  db.exec(`INSERT INTO profiles VALUES ('author','Writer'), ('expert','Reviewer'), ('admin','Admin');
    INSERT INTO user_roles VALUES ('expert','expert'), ('admin','admin'), ('author','expert')`);
  const copy = { title: "Social ties", filipinoTitle: "Mga Tao", intro: "Introduction", notes: ["A","B","C"] };
  const propose = (base, actor, versions = "family:1,friend:1,teacher:1") =>
    submit(db, "people", base, copy, "Edit", { actor, versions });
  const review = (revision, actor) => decide(db, "people", revision, "Approved", "Checked", { actor });
  assert.throws(() => submit(db, "people", 0, copy, "Missing session"));
  assert.throws(() => propose(0, "unknown"));
  assert.throws(() => propose(0, "author", "obsolete"));
  propose(0, "author");
  assert.throws(() => decide(db, "people", 1, "Approved", "Missing session"));
  assert.throws(() => review(1, "author"));
  assert.throws(() => review(1, "admin"));
  assert.throws(() => review(1, "sample"));
  review(1, "expert");
  assert.equal(history(db, "people")[0].reviewer, "expert");
  assert.equal(published(db).get("people").title, copy.title);
  propose(1, "author");
  db.exec("DELETE FROM user_roles WHERE profile_id='expert'");
  assert.throws(() => review(2, "expert"));
  assert.equal(published(db).size, 0);
  db.exec("INSERT INTO user_roles VALUES ('expert','expert')");
  db.exec(`UPDATE concept_versions SET displayed=0 WHERE concept_id='friend';
    INSERT INTO concept_versions(concept_id,revision,english,filipino,definition,category,editor,summary,displayed)
    VALUES ('friend',2,'Friend','Kaibigan','Changed','People','author','Update',1)`);
  assert.throws(() => review(2, "expert"));
  assert.equal(published(db).size, 0);
  propose(2, "author", "family:1,friend:2,teacher:1");
  review(3, "expert");
  assert.equal(published(db).size, 1);
});
