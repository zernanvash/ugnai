import { contentDatabase, previewEnabled } from "../../../../lib/preview.mjs";
import { detail } from "../../../../lib/dictionary.mjs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const flag = new URL(request.url).searchParams.get("fixture");
  const concept = await detail(await contentDatabase(flag), (await params).id);
  if (concept && previewEnabled(flag)) {
    for (const clip of concept.clips) {
      clip.playbackUrl = `/api/demonstrations/${clip.id}/playback?fixture=1`;
    }
  }
  return concept ? Response.json(concept) : new Response(null, { status: 404 });
}
