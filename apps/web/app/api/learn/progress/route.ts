import { verifiedAccount } from "../../../../lib/account-identity.mjs";
import { database } from "../../../../lib/db.mjs";
import {
  BEGINNER_LESSON_ID,
  getUnitProgress,
  progressTag,
  lessons,
  saveLearnerProgress,
} from "../../../../lib/learning.mjs";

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

async function resolveLearnerId(request: Request): Promise<
  | { ok: true; learnerId: string }
  | { ok: false; status: number }
> {
  const base = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const authorization = resolveAuthorization(request);
  if (!authorization.startsWith("Bearer ")) {
    return { ok: false, status: 401 };
  }
  if (!base || !apikey) {
    return { ok: false, status: 503 };
  }
  const learnerId = await verifiedAccount(authorization);
  return learnerId ? { ok: true, learnerId } : { ok: false, status: 401 };
}

export async function GET(request: Request) {
  const identity = await resolveLearnerId(request);
  if (!identity.ok) {
    return new Response(null, { status: identity.status });
  }
  const url = new URL(request.url);
  const lessonId = url.searchParams.get("lessonId") || BEGINNER_LESSON_ID;
  const db = database();
  if (!lessons.some(l => l.id === lessonId)) return new Response(null, { status: 400 });
  const records = await getUnitProgress(db, identity.learnerId);
  const progress = records.find((r: { lessonId: string }) => r.lessonId === lessonId) ?? null;
  return Response.json(
    { progress, records },
    { headers: { "Cache-Control": "no-store", ETag: progressTag(identity.learnerId, lessonId, progress) } },
  );
}

export async function PUT(request: Request) {
  const identity = await resolveLearnerId(request);
  if (!identity.ok) {
    return new Response(null, { status: identity.status });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return new Response(null, { status: 400 });
  }
  // Reject attempts to spoof another learner_id in the request body
  if ("learnerId" in body || "learner_id" in body) {
    return new Response(null, { status: 400 });
  }
  const db = database();
  if (!lessons.some(l => l.id === body.lessonId)) return new Response(null, { status: 400 });
  const expected = request.headers.get("If-Match");
  if (!expected) return new Response(null, { status: 428 });
  let progress;
  try {
    progress = await saveLearnerProgress(db, identity.learnerId, body, expected);
    if (!progress) return new Response(null, { status: 412 });
  } catch (error) {
    if (error instanceof RangeError) return new Response(null, { status: 400 });
    throw error;
  }
  return Response.json(
    { progress },
    { headers: { "Cache-Control": "no-store", ETag: progressTag(identity.learnerId, body.lessonId, progress) } },
  );
}
