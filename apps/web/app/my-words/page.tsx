import { SiteHeader } from "../components/SiteHeader";
import { navigation, type Query } from "../navigation";
import { contentDatabase } from "../../lib/preview.mjs";
import { listConceptsWithEligibleClips } from "../../lib/dictionary.mjs";
import { MyWordsClient } from "./MyWordsClient";

export const metadata = { title: "My words | UGN.AI" };

export default async function MyWordsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { preview, auth } = navigation(query);
  const db = await contentDatabase(preview ? "1" : undefined);
  const concepts = await listConceptsWithEligibleClips(db, { preview });
  return (
    <>
      <SiteHeader active="My words" preview={preview} auth={auth} />
      <main id="main-content" className="wrap my-words-page">
        <MyWordsClient concepts={concepts} auth={auth} preview={preview} />
      </main>
    </>
  );
}
