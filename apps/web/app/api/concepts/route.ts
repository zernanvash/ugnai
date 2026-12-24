import { contentDatabase } from "../../../lib/preview.mjs";
import { search } from "../../../lib/dictionary.mjs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
    return Response.json({ error: "Invalid page" }, { status: 400 });
  return Response.json(
    await search(
      await contentDatabase(params.get("fixture")),
      params.get("q") ?? "",
      params.get("category") ?? "",
      params.get("tag") ?? "",
      page,
      {
        place: params.get("place") ?? "",
        practiceOnly: params.get("practiceOnly") === "1",
      },
    ),
  );
}
