import fs from "node:fs";
import path from "node:path";
import { PILOT_ENTRIES } from "../../../../../lib/neighborhood.mjs";

type PackSign = {
  L?: Array<Array<[number, number, number]> | null>;
  R?: Array<Array<[number, number, number]> | null>;
  pose?: Array<Array<[number, number, number]> | null>;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ conceptId: string }> },
) {
  // Never serve private research motion previews in production builds
  if (process.env.NODE_ENV === "production") {
    return Response.json(
      {
        available: false,
        reason:
          "Private pilot previews are disabled in production until rights, animation fidelity, and Deaf FSL expert reviews are completed.",
      },
      { status: 403 },
    );
  }

  const { conceptId } = await params;
  const pilot = (PILOT_ENTRIES as Record<string, any>)[conceptId];
  if (!pilot || !pilot.watch?.privatePilotEnabled) {
    return Response.json(
      {
        available: false,
        reason: "No private Habi pilot preview is prepared for this concept yet.",
      },
      { status: 404 },
    );
  }

  // Locate research/experiments/schoolboy-7signs-smooth.json outside apps/web/public
  const candidates = [
    path.resolve(process.cwd(), "..", "..", "research", "experiments", "schoolboy-7signs-smooth.json"),
    path.resolve(process.cwd(), "research", "experiments", "schoolboy-7signs-smooth.json"),
  ];
  const packPath = candidates.find((p) => fs.existsSync(p));
  if (!packPath) {
    return Response.json(
      {
        available: false,
        reason: "Local private motion preview file is not present on this machine.",
      },
      { status: 404 },
    );
  }

  const rawPack = JSON.parse(fs.readFileSync(packPath, "utf8")) as Record<string, PackSign>;
  const signKey = pilot.watch.habiClipKey as string;
  const sign = rawPack[signKey];
  if (!sign || !Array.isArray(sign.pose)) {
    return Response.json(
      {
        available: false,
        reason: `Private motion clip '${signKey}' not found in local research pack.`,
      },
      { status: 404 },
    );
  }

  const fps = 24;
  const frameCount = sign.pose.length;
  let leftTracked = 0;
  let rightTracked = 0;
  let poseTracked = 0;

  const frames = [];
  for (let i = 0; i < frameCount; i++) {
    const pose = sign.pose[i] ?? null;
    const leftHand = sign.L?.[i] ?? null;
    const rightHand = sign.R?.[i] ?? null;
    if (pose) poseTracked++;
    if (leftHand) leftTracked++;
    if (rightHand) rightTracked++;
    frames.push({
      t: Number((i / fps).toFixed(4)),
      pose,
      leftHand,
      rightHand,
      face: null,
      confidence: {
        pose: pose ? 0.95 : 0,
        left: leftHand ? 0.95 : 0,
        right: rightHand ? 0.95 : 0,
        face: 0,
      },
    });
  }

  return Response.json({
    available: true,
    conceptId,
    pilotStatus: "Private Pilot Preview · Pending Deaf FSL & Fidelity Review",
    sourceLabel: pilot.watch.sourceLabel,
    missingApprovals: pilot.watch.missingApprovals,
    clip: {
      version: "ugnai-motion-v1",
      fps,
      mirrored: false,
      source: "upload",
      frames,
      summary: {
        frameCount,
        leftTrackedFrames: leftTracked,
        rightTrackedFrames: rightTracked,
        poseTrackedFrames: poseTracked,
        faceTrackedFrames: 0,
      },
    },
  });
}
