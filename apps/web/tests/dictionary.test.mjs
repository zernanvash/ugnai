import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../lib/db.mjs";
import { detail, playback, search } from "../lib/dictionary.mjs";

function fixture(t) {
  const db = connect(null, ":memory:");
  t.after(() => db.close());
  for (const path of ["db/001.sql", "db/demo.sql", "db/demo.sql"])
    db.script(readFileSync(path, "utf8"));
  return db;
}

test("bilingual search, shared labels, literal wildcards, combined filters", async (t) => {
  const db = fixture(t);
  assert.equal((await search(db)).length, 24);
  assert.equal((await db.query("SELECT count(*) AS total FROM concepts"))[0].total, 53);
  assert.equal((await search(db, "KUMUSTA"))[0].id, "hello");
  assert.equal((await search(db, "Light")).length, 2);
  assert.equal((await search(db, "%")).length, 0);
  assert.deepEqual(
    (await search(db, "", "People", "Home")).map((r) => r.id),
    ["family"],
  );
  assert.equal(await detail(db, "missing"), null);
});

test("proposed edit leaves the displayed version and its review intact", async (t) => {
  const db = fixture(t);
  db.script(
    "INSERT INTO demo_versions VALUES ('a',2,'clip-b','new','edit','sample','change',0,CURRENT_TIMESTAMP)",
  );
  const { clips } = await detail(db, "hello");
  assert.deepEqual(
    clips.map((c) => c.status),
    ["Expert Validated", "Community Submitted"],
  );
  assert.equal(await playback(db, "a"), "sample-a.webm");
  assert.throws(
    () =>
      db.script(
        "UPDATE demo_versions SET displayed=1 WHERE demo_id='a' AND revision=2",
      ),
    /UNIQUE/,
  );
  db.script(
    "UPDATE demo_versions SET displayed=0 WHERE demo_id='a'; UPDATE demo_versions SET displayed=1 WHERE demo_id='a' AND revision=2",
  );
  assert.equal(
    (await detail(db, "hello")).clips[0].status,
    "Community Submitted",
  );
});

test("withdrawal blocks one clip across playback, search and details", async (t) => {
  const db = fixture(t);
  assert.equal(
    (await db.query("SELECT * FROM permissions WHERE purpose='train'")).length,
    0,
  );
  db.script(
    "UPDATE permissions SET withdrawn_at=CURRENT_TIMESTAMP WHERE media_id='clip-a' AND purpose='publish'",
  );
  assert.equal(await playback(db, "a"), undefined);
  assert.equal(await playback(db, "b"), "sample-b.webm");
  assert.equal((await detail(db, "hello")).clips.length, 1);
  assert.equal(Number((await search(db, "hello"))[0].clips), 1);
});

test("compact dictionary pages preserve each entry once and count filtered results", async t => {
  const db = fixture(t);
  const browse = (page, q = "") => search(db, q, "", "", page, { compact: true });
  const pages = await Promise.all([1, 2, 3, 4, 5].map(page => browse(page)));
  assert.deepEqual(pages.map(rows => rows.length), [12, 12, 12, 12, 5]);
  assert.equal(new Set(pages.flat().map(row => row.id)).size, 53);
  assert.equal(pages[4][0].total, 53);
  assert.equal((await browse(1, "Kumusta"))[0].total, 1);
  assert.equal(Object.getPrototypeOf((await detail(db, "hello")).clips[0]), Object.prototype);
});
