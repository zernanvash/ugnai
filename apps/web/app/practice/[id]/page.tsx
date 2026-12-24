import { redirect } from "next/navigation";
import { SiteHeader } from "../../components/SiteHeader";
import { PracticeStudio } from "../../components/PracticeStudio";
import { navigation, type SignRoute } from "../../navigation";
import { contentDatabase } from "../../../lib/preview.mjs";
import { detail } from "../../../lib/dictionary.mjs";

export const metadata = { title: "Camera practice | UGN.AI" };

export default async function PracticePage({ params, searchParams }: SignRoute) {
  const { id } = await params;
  const { preview, auth, suffix } = navigation(await searchParams);
  const back = "/dictionary/" + encodeURIComponent(id) + suffix;
  if (process.env.NODE_ENV === "production") redirect(back);
  const entry = await detail(await contentDatabase(preview ? "1" : undefined), id);
  if (!entry?.pilotPractice || !entry.pilot?.watch?.privatePilotEnabled) redirect(back);
  return <>
    <SiteHeader active="Practice" preview={preview} auth={auth} />
    <main className="wrap practice-page" id="main-content">
      <PracticeStudio conceptId={id} english={entry.english} filipino={entry.filipino} back={back} />
    </main>
  </>;
}
