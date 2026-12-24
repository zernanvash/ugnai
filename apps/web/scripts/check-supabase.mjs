import assert from "node:assert/strict";

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
assert.ok(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY, "Missing Supabase configuration");
for (const [table, columns] of [
  ["concept_versions", "concept_id,revision,english,filipino,definition,category,displayed"],
  ["tags", "concept_id,revision,tag"],
]) {
  const url = new URL("/rest/v1/" + table, SUPABASE_URL);
  url.searchParams.set("select", columns);
  url.searchParams.set("limit", "3");
  const response = await fetch(url, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    redirect: "error",
  });
  assert.ok(response.ok, `${table} read failed (HTTP ${response.status})`);
  const rows = await response.json();
  assert.ok(Array.isArray(rows));
  if (table === "concept_versions") {
    assert.ok(rows.every(row => row.displayed === 1), "Unexpected hidden revision");
  }
  console.log(`${table} public read passed (${rows.length} rows returned).`);
}
