const COOKIE_NAME = "ugnai_access_token";

function readCookieToken(request: Request): string {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === COOKIE_NAME) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function sessionCookie(request: Request, token: string, maxAge: number): string {
  const secure = request.url.startsWith("https://") ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

export async function POST(request: Request) {
  const base = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!base || !apikey) return new Response(null, { status: 503 });

  const authorization = request.headers.get("authorization");
  const cookieToken = readCookieToken(request);
  const headers = new Headers({ apikey, "Content-Type": "application/json" });

  const data = await request.json().catch(() => null);
  const isLogout = Boolean(authorization) || data?.action === "logout";

  if (isLogout) {
    const bearer = authorization || (cookieToken ? "Bearer " + cookieToken : "");
    let status = 200;
    if (bearer) {
      headers.set("Authorization", bearer);
      const res = await fetch(base + "/auth/v1/logout?scope=local", {
        method: "POST",
        headers,
      });
      status = res.status;
    }
    return new Response(null, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": sessionCookie(request, "", 0),
      },
    });
  }

  if (
    typeof data?.email !== "string" ||
    typeof data?.password !== "string" ||
    !["login", "signup"].includes(data.action)
  )
    return new Response(null, { status: 400 });

  const path = data.action === "login" ? "token?grant_type=password" : "signup";
  const res = await fetch(base + "/auth/v1/" + path, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: data.email, password: data.password }),
    cache: "no-store",
  });
  if (!res.ok) return new Response(null, { status: res.status });
  const { access_token } = await res.json();
  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  if (access_token) {
    responseHeaders.set("Set-Cookie", sessionCookie(request, access_token, 3600));
  }
  return Response.json({ access_token }, { headers: responseHeaders });
}
