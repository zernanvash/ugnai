import {
  isLabLibraryEnabled,
  loadManifestWithNotes,
  resolveHabiLibraryDir,
  saveReviewNote,
} from "../../../../lib/signLibrary";

const VALID_REVIEW_STATUSES = new Set([
  "unreviewed",
  "fidelity_ready",
  "needs_adjustment",
  "rejected",
]);

const VALID_CANDIDATE_FLAGS = new Set([
  "handshape",
  "contact",
  "tracking_gap",
  "framing",
  "variant_check",
]);

export async function GET() {
  if (!isLabLibraryEnabled()) {
    return Response.json(
      { error: "Private sign review gallery is disabled in production." },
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
  const { summary, entries } = loadManifestWithNotes(libDir);
  return Response.json({ summary, entries });
}

export async function PATCH(request: Request) {
  if (!isLabLibraryEnabled()) {
    return Response.json(
      { error: "Private sign review gallery is disabled in production." },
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
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    manualReviewStatus?: string;
    manualReviewNotes?: string;
    candidatePath?: string;
    flags?: string[];
    proposedPreferredPath?: string | null;
    isPrimaryCandidate?: boolean;
  } | null;

  if (!body || typeof body.id !== "string" || !body.id.trim()) {
    return Response.json({ error: "Missing sign entry id." }, { status: 400 });
  }
  const status = String(body.manualReviewStatus || "unreviewed");
  if (!VALID_REVIEW_STATUSES.has(status)) {
    return Response.json({ error: "Invalid review status." }, { status: 400 });
  }
  const notes = String(body.manualReviewNotes ?? "").slice(0, 1000);
  const candidatePath =
    typeof body.candidatePath === "string" && body.candidatePath.trim()
      ? body.candidatePath.trim().slice(0, 260)
      : undefined;
  const flags = Array.isArray(body.flags)
    ? body.flags.filter((f) => typeof f === "string" && VALID_CANDIDATE_FLAGS.has(f))
    : undefined;
  const hasProposed = "proposedPreferredPath" in body;
  const proposedPreferredPath =
    hasProposed && typeof body.proposedPreferredPath === "string" && body.proposedPreferredPath.trim()
      ? body.proposedPreferredPath.trim().slice(0, 260)
      : null;

  const saved = saveReviewNote(libDir, body.id.trim(), status, notes, {
    candidatePath,
    flags,
    isPrimaryCandidate: body.isPrimaryCandidate,
    ...(hasProposed ? { proposedPreferredPath } : {}),
  });
  return Response.json({ ok: true, id: body.id.trim(), ...saved });
}
