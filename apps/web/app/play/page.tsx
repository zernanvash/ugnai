import { SiteHeader } from "../components/SiteHeader";
import { navigation, type Query } from "../navigation";
import { contentDatabase } from "../../lib/preview.mjs";
import { listConceptsWithEligibleClips } from "../../lib/dictionary.mjs";
import { getPlaceById } from "../../lib/neighborhood.mjs";
import { PlayClient } from "./PlayClient";

export const metadata = { title: "Short vocabulary activity | UGN.AI" };

function safeReturnPath(raw: string | string[] | undefined, fallback: string): string {
  if (typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return fallback;
}

export default async function PlayPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { preview, auth } = navigation(query);
  const db = await contentDatabase(preview ? "1" : undefined);

  const placeId = typeof query.place === "string" ? query.place.trim() : "";
  const category = typeof query.category === "string" ? query.category.trim() : "";
  const source = query.source === "saved" || query.source === "review" ? query.source : "catalog";
  const place = getPlaceById(placeId);

  const allConcepts = await listConceptsWithEligibleClips(db, { preview });
  const scopedConcepts =
    source === "catalog" && (placeId || category)
      ? await listConceptsWithEligibleClips(db, { placeId, category, preview })
      : allConcepts;

  const defaultBack =
    source === "saved" || source === "review"
      ? preview
        ? "/my-words?fixture=1"
        : "/my-words"
      : preview
        ? "/dictionary?fixture=1"
        : "/dictionary";
  const backHref = safeReturnPath(query.back, defaultBack);

  const title =
    source === "saved"
      ? "Practice saved words"
      : source === "review"
        ? "Review words"
        : category
          ? `${category} round`
          : place
            ? `${place.nameFil} round`
            : "Quick vocabulary round";

  return (
    <>
      <SiteHeader active={source === "catalog" ? "Dictionary" : "My words"} preview={preview} auth={auth} />
      <main id="main-content" className="wrap play-page">
        <PlayClient
          title={title}
          source={source}
          backHref={backHref}
          scopedConcepts={scopedConcepts}
          allConcepts={allConcepts}
          auth={auth}
          preview={preview}
          roundSeed={`${source}:${placeId}:${category}`}
        />
      </main>
    </>
  );
}
