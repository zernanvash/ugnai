import assert from "node:assert/strict";

const base = "http://127.0.0.1:" + (process.env.PORT || "3210");
async function request(path, expected, options) {
  const response = await fetch(base + "/api/" + path, options);
  assert.equal(response.status, expected, path);
  return response;
}

const matches = await (await request("concepts?q=kumusta", 200)).json();
assert.equal(matches[0].id, "hello");
assert.equal((await (await request("concepts?q=Light", 200)).json()).length, 2);
const hello = await (await request("concepts/hello", 200)).json();
assert.equal(hello.clips.length, 2);
assert.equal(hello.clips[1].status, "Community Submitted");
await request("concepts?page=-1", 400);
await request("concepts/missing", 404);
await request("me", 401);
await request("me", 401, { method: "PATCH", body: "{}" });
await request("demonstrations/missing/playback", 404);
const part = await request("demonstrations/a/playback", 206, {
  headers: { Range: "bytes=0-9" },
});
assert.equal((await part.arrayBuffer()).byteLength, 10);
console.log("Dictionary, playback, and anonymous access checks passed.");
