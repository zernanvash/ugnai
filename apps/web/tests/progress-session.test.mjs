import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GET, PUT } from "../app/api/learn/progress/route.ts";
import { database } from "../lib/db.mjs";

test("an open tab cannot overwrite another account or a newer lesson save", async t => {
  const schema = readFileSync("db/003_learning.sql", "utf8");
  const cwd = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "ugnai-progress-"));
  process.chdir(temp);
  delete process.env.DATABASE_URL;
  process.env.SUPABASE_URL = "https://identity.invalid";
  process.env.SUPABASE_PUBLISHABLE_KEY = "mock";
  const db = database();
  t.after(() => {
    db.close();
    process.chdir(cwd);
    unlinkSync(join(temp, "ugnai.sqlite"));
    rmdirSync(temp);
  });
  db.script(schema);
  t.mock.method(globalThis, "fetch", async (_, { headers }) =>
    Response.json({ id: headers.authorization.split(" ")[1] }));
  const url = "http://localhost/api/learn/progress?lessonId=people";
  const headers = id => ({ cookie: "ugnai_access_token=" + id });
  const load = id => GET(new Request(url, { headers: headers(id) }));
  const save = (id, version, currentStep) => PUT(new Request(url, {
    method: "PUT", headers: { ...headers(id), ...(version && { "If-Match": version }) },
    body: JSON.stringify({ lessonId: "people", phase: "explore", currentStep }),
  }));
  const tag = response => response.headers.get("etag");
  const initial = tag(await load("a"));
  assert.ok(initial);
  assert.equal((await save("b", initial, 1)).status, 412);
  assert.equal((await save("a", null, 1)).status, 428);
  const writes = await Promise.all([save("a", initial, 1), save("a", initial, 2)]);
  assert.deepEqual(writes.map(r => r.status).sort(), [200, 412]);
  const version = tag(writes.find(r => r.ok));
  assert.equal((await save("a", version, 2)).status, 200);
  assert.equal((await save("a", version, 0)).status, 412);
  assert.equal((await (await load("a")).json()).progress.currentStep, 2);
  assert.deepEqual((await (await load("b")).json()).records, []);
});
