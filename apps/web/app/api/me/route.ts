import { database } from "../../../lib/db.mjs";

const COOKIE_NAME = "ugnai_access_token";

function resolveAuthorization(request: Request): string {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header;
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === COOKIE_NAME) {
      const token = decodeURIComponent(rest.join("=")).trim();
      if (token) return "Bearer " + token;
    }
  }
  return "";
}

async function profile(request: Request) {
  const base = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const authorization = resolveAuthorization(request);
  if (!authorization.startsWith("Bearer "))
    return new Response(null, { status: 401 });
  if (!base || !apikey) return new Response(null, { status: 503 });
  const result = await fetch(base + "/auth/v1/user", {
    headers: { authorization, apikey },
    cache: "no-store",
  });
  if (!result.ok) return new Response(null, { status: 401 });
  const user = await result.json();
  if (!user.id) return new Response(null, { status: 401 });
  const id = base + "/" + user.id;
  const db = database();
  if (request.method === "PATCH") {
    const data = await request.json().catch(() => null);
    const name = data?.display_name;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 60 ||
      Object.keys(data).length !== 1
    )
      return new Response(null, { status: 400 });
    await db.query(
      "INSERT INTO profiles VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name",
      [id, name.trim()],
    );
  }
  const [row] = await db.query(
    "SELECT display_name FROM profiles WHERE id=$1",
    [id],
  );
  return Response.json(row ?? { display_name: "" }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export { profile as GET, profile as PATCH };
