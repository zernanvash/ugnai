import { lessonCatalog } from "../../../lib/studio.mjs";
import { database } from "../../../lib/db.mjs";
import { buildBeginnerLesson, BEGINNER_LESSON_ID, lessons } from "../../../lib/learning.mjs";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("lesson") ?? BEGINNER_LESSON_ID;
  if (!lessons.some(l => l.id === id)) return new Response(null, { status: 404 });
  try {
    const db = database();
    const lesson = await buildBeginnerLesson(db, id, await lessonCatalog(db));
    return Response.json(lesson, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Unable to load lesson content right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
