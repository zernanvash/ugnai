import {
  isLabLibraryEnabled,
  readSafeClipFromLibrary,
  resolveHabiLibraryDir,
} from "../../../../../lib/signLibrary";

export async function GET(request: Request) {
  if (!isLabLibraryEnabled()) {
    return Response.json(
      { error: "Private sign clips are disabled in production." },
      { status: 403 },
    );
  }
  const libDir = resolveHabiLibraryDir();
  if (!libDir) {
    return Response.json(
      { error: "Local research/experiments/habi-library directory not found." },
      { status: 404 },
    );
  }
  const url = new URL(request.url);
  const relPath = url.searchParams.get("path") || "";
  if (!relPath) {
    return Response.json({ error: "Missing clip path parameter." }, { status: 400 });
  }
  const clip = readSafeClipFromLibrary(libDir, relPath);
  if (!clip) {
    return Response.json({ error: "Requested motion clip not found." }, { status: 404 });
  }
  return Response.json(
    { clip },
    {
      headers: {
        "Cache-Control": "private, max-age=300",
      },
    },
  );
}
