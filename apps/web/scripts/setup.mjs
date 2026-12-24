import { readFileSync, existsSync } from "node:fs";
import { openStudio } from "../lib/studio.mjs";
import { connect } from "../lib/db.mjs";

if (process.env.DATABASE_URL !== "" && existsSync(".env.local")) process.loadEnvFile(".env.local");
const db = connect(process.env.DATABASE_URL);
try {
  await db.script(readFileSync("db/001.sql", "utf8"));
  if (!process.env.DATABASE_URL) {
    openStudio("ugnai.sqlite").close();
    await db.script(readFileSync("db/003_learning.sql", "utf8"));
    const columns = await db.query("PRAGMA table_info(learner_progress)");
    if (!columns.some((column) => column.name === "practice_json")) {
      await db.script("ALTER TABLE learner_progress ADD COLUMN practice_json TEXT");
    }
  }
  if (!process.env.DATABASE_URL || process.argv.includes("--fixtures")) {
    await db.script(readFileSync("db/demo.sql", "utf8"));
    console.log("Loaded synthetic examples.");
  }
  console.log(process.env.DATABASE_URL ? "PostgreSQL ready" : "SQLite ready");
} finally {
  await db.close();
}
