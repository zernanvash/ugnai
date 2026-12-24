import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GET, PATCH } from "../app/api/me/route.ts";
import { POST as ACCOUNT_POST } from "../app/api/account/route.ts";
import { database } from "../lib/db.mjs";

test("profile writes use the confirmed identity and accept only a display name", async (t) => {
  const sql = readFileSync("db/001.sql", "utf8");
  const cwd = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "ugnai-test-"));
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
  db.script(sql);
  t.mock.method(globalThis, "fetch", async (url, { headers }) => {
    if (String(url).includes("/auth/v1/token")) {
      return Response.json({ access_token: "cookie-tok-one" });
    }
    if (String(url).includes("/auth/v1/logout")) {
      return new Response(null, { status: 204 });
    }
    assert.equal(url, "https://identity.invalid/auth/v1/user");
    const auth = headers.authorization;
    if (auth === "Bearer invalid") return new Response(null, { status: 401 });
    return Response.json({ id: auth.slice(7) });
  });

  const req = (token, data) =>
    new Request("http://localhost/api/me", {
      method: data ? "PATCH" : "GET",
      headers: token ? { authorization: "Bearer " + token } : {},
      body: data ? JSON.stringify(data) : undefined,
    });

  // Anonymous access denied
  assert.equal((await GET(req(""))).status, 401);
  assert.equal((await PATCH(req("", { display_name: "Anon" }))).status, 401);
  assert.equal((await GET(req("invalid"))).status, 401);

  // Invalid payloads & privilege/cross-user escalation rejected
  for (const data of [
    { display_name: "  " },
    { display_name: "x".repeat(61) },
    { display_name: "A", role: "expert" },
    { display_name: "A", id: "other" },
    { display_name: "A", profile_id: "one" },
  ])
    assert.equal((await PATCH(req("one", data))).status, 400);

  // Authorized write & cross-user isolation
  assert.equal((await PATCH(req("one", { display_name: "Ada" }))).status, 200);
  assert.deepEqual(await (await GET(req("two"))).json(), { display_name: "" });
  assert.deepEqual(await (await GET(req("one"))).json(), {
    display_name: "Ada",
  });

  // HttpOnly session cookie persistence on login -> /api/me -> logout
  const loginRes = await ACCOUNT_POST(
    new Request("http://localhost/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ada@example.com", password: "pw", action: "login" }),
    }),
  );
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get("set-cookie") || "";
  assert.match(setCookie, /ugnai_access_token=cookie-tok-one/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);

  // Use cookie alone (no Authorization header) to update & read profile
  const cookiePatch = await PATCH(
    new Request("http://localhost/api/me", {
      method: "PATCH",
      headers: { cookie: "ugnai_access_token=cookie-tok-one" },
      body: JSON.stringify({ display_name: "Ada Lovelace" }),
    }),
  );
  assert.equal(cookiePatch.status, 200);
  assert.deepEqual(await cookiePatch.json(), { display_name: "Ada Lovelace" });

  // Logout clears cookie
  const logoutRes = await ACCOUNT_POST(
    new Request("http://localhost/api/account", {
      method: "POST",
      headers: { cookie: "ugnai_access_token=cookie-tok-one", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }),
  );
  assert.equal(logoutRes.status, 204);
  assert.match(logoutRes.headers.get("set-cookie") || "", /Max-Age=0/);
});
