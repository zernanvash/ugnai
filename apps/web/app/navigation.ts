import { previewEnabled } from "../lib/preview.mjs";

export type Query = Record<string, string | string[] | undefined>;
export type SignRoute = { params: Promise<{ id: string }>; searchParams: Promise<Query> };

export function navigation(query: Query) {
  const preview = previewEnabled(query.fixture);
  const auth = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
  const filters = new URLSearchParams();
  for (const key of ["q", "place", "category", "tag", "practiceOnly", "page", "view"]) {
    const value = query[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  if (preview) filters.set("fixture", "1");
  const browse = "/dictionary" + (filters.size ? "?" + filters : "");
  const context = new URLSearchParams(filters);
  let back = browse;
  let label = "Back to results";
  if (query.from === "learn") {
    const lesson = new URLSearchParams();
    if (typeof query.lesson === "string") lesson.set("lesson", query.lesson);
    if (preview) lesson.set("fixture", "1");
    back = "/learn" + (lesson.size ? "?" + lesson : "");
    label = "Back to Lesson";
    context.set("from", "learn");
    if (lesson.has("lesson")) context.set("lesson", lesson.get("lesson")!);
  } else if (query.from === "my-words") {
    context.set("from", "my-words");
    back = preview ? "/my-words?fixture=1" : "/my-words";
    label = "Back to My words";
  } else if (query.from === "explore") {
    context.set("from", "explore");
    back = preview ? "/?fixture=1" : "/";
    label = "Back to Explore";
  }
  const suffix = context.size ? "?" + context : "";
  return { preview, auth, filters, back, label, suffix };
}
