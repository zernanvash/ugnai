import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { connect } from "../lib/db.mjs";
import { search, detail, playback } from "../lib/dictionary.mjs";

const url = process.env.TEST_DATABASE_URL;
test(
  "PostgreSQL schema, fixtures and consent checks",
  { skip: !url },
  async () => {
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    const schema = "test_" + randomUUID().replaceAll("-", "");
    try {
      await admin.query("CREATE SCHEMA " + schema);
      const scoped = new URL(url);
      scoped.searchParams.set("options", "-c search_path=" + schema);
      const db = connect(scoped.toString());
      try {
        for (const file of ["001.sql", "demo.sql", "demo.sql"])
          await db.script(readFileSync("db/" + file, "utf8"));
        assert.equal(
          (await search(db, "liwanag", "Everyday", "Home"))[0].id,
          "light-glow",
        );
        assert.equal((await detail(db, "hello")).clips.length, 2);
        await db.query(
          "UPDATE permissions SET withdrawn_at=CURRENT_TIMESTAMP WHERE purpose='publish'",
        );
        assert.equal(await playback(db, "a"), undefined);
      } finally {
        await db.close();
      }
    } finally {
      try {
        await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      } finally {
        await admin.end();
      }
    }
  },
);
