import { lessonCatalog } from "../../lib/studio.mjs";
import type { Metadata } from "next";
import { contentDatabase, previewEnabled } from "../../lib/preview.mjs";
import { notFound } from "next/navigation";
import { buildBeginnerLesson } from "../../lib/learning.mjs";
import LearnClient from "./LearnClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Learn · UGN.AI",
  description:
    "Camera-free Filipino Sign Language beginner lessons, interactive quizzes, and personalized review.",
};

export default async function LearnPage({
  searchParams,
}: {
  searchParams: Promise<{ fixture?: string; lesson?: string }>;
}) {
  const params = await searchParams;
  const isDev = process.env.NODE_ENV !== "production";
  const db = await contentDatabase(params.fixture);
  const catalog = await lessonCatalog(db, previewEnabled(params.fixture));
  const current = params.lesson ?? (catalog.find(l => l.available) ?? catalog[0]).id;
  if (!catalog.some(l => l.id === current)) notFound();
  const lesson = await buildBeginnerLesson(db, current, catalog);
  if (previewEnabled(params.fixture)) {
    for (const concept of lesson.concepts) {
      for (const clip of concept.eligibleClips) {
        clip.playbackUrl = `/api/demonstrations/${clip.id}/playback?fixture=1`;
      }
    }
    for (const question of lesson.questions) {
      if (question.clip) question.clip.playbackUrl = `/api/demonstrations/${question.clip.id}/playback?fixture=1`;
    }
  }

  const auth = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
  );
  return (
    <LearnClient
      key={lesson.id + (lesson.fixtureMode ? "-fixture" : "-live")}
      catalog={catalog}
      initialLesson={lesson}
      auth={auth}
      allowDevFixturePreview={isDev}
    />
  );
}
