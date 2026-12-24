import { readFile } from "node:fs/promises";
import { contentDatabase } from "../../../../../lib/preview.mjs";
import { playback } from "../../../../../lib/dictionary.mjs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(request.url);
  const key = await playback(await contentDatabase(url.searchParams.get("fixture")), id);
  if (!["sample-a.webm", "sample-b.webm"].includes(key))
    return new Response(null, { status: 404 });
  const file = await readFile("samples/" + key);
  const headers = new Headers({
    "Content-Type": "video/webm",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
  });
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (!range) return new Response(new Uint8Array(file), { headers });
  const start = Number(range[1]);
  const end = Math.min(file.length - 1, Number(range[2] || file.length - 1));
  if (start > end)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + file.length },
    });
  headers.set("Content-Range", `bytes ${start}-${end}/${file.length}`);
  return new Response(new Uint8Array(file.subarray(start, end + 1)), {
    status: 206,
    headers,
  });
}
