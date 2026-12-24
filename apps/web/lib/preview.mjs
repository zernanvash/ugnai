import { readFileSync } from "node:fs";
import { connect, database } from "./db.mjs";

export function previewEnabled(flag) {
  return process.env.NODE_ENV !== "production" && flag === "1";
}

// Only dictionary and lesson content reads can opt into this isolated database.
let preview;
export async function contentDatabase(flag) {
  if (!previewEnabled(flag)) return database();
  if (!preview) {
    preview = (async () => {
      const db = connect(undefined, ":memory:");
      await db.script(readFileSync("db/001.sql", "utf8"));
      await db.script(readFileSync("db/demo.sql", "utf8"));
      return db;
    })();
  }
  return preview;
}
