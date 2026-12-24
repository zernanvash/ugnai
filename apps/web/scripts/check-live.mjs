import { database } from "../lib/db.mjs";
import { search } from "../lib/dictionary.mjs";

async function check(label, run) {
  try {
    await run();
    console.log(label + " passed.");
  } catch (error) {
    // Connection errors can include credentials. Only report a short code.
    const code = error.cause?.code ?? error.code;
    console.error(label + " failed", /^[A-Z0-9_]{3,40}$/.test(code) ? code : "");
    process.exitCode = 1;
  }
}

if (!process.env.DATABASE_URL?.trim()) {
  console.error("Missing DATABASE_URL. SQLite fallback disabled for this check.");
  process.exitCode = 1;
} else {
  await check("PostgreSQL dictionary and profile queries", async () => {
    const db = database();
    try {
      const rows = await search(db);
      await db.query("SELECT id, display_name FROM public.profiles LIMIT 0");
      console.log("Dictionary results on first page:", rows.length);
    } finally {
      await db.close();
    }
  });
}

await check("Supabase email provider", async () => {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    console.error("Missing Supabase URL or publishable key.");
    throw new Error();
  }
  const response = await fetch(new URL("/auth/v1/settings", SUPABASE_URL), {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    console.error("Auth settings HTTP status:", response.status);
    throw new Error();
  }
  const settings = await response.json();
  if (!settings.external?.email) {
    console.error("Could not confirm that email sign-in is enabled.");
    throw new Error();
  }
  if (settings.disable_signup) console.warn("New registrations are disabled.");
});
