import Link from "next/link";
import Form from "next/form";
import { redirect } from "next/navigation";
import { ArrowRight, Bookmark, Camera, Search } from "lucide-react";
import { SiteHeader } from "./components/SiteHeader";
import { NeighborhoodExplorer } from "./components/NeighborhoodExplorer";
import { navigation, type Query } from "./navigation";
import { contentDatabase } from "../lib/preview.mjs";
import { placeCounts } from "../lib/dictionary.mjs";

export const metadata = { title: "Explore Filipino Sign Language | UGN.AI" };

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { preview, auth, suffix } = navigation(query);
  if (typeof query.entry === "string" && query.entry) {
    redirect("/dictionary/" + encodeURIComponent(query.entry) + suffix);
  }
  const db = await contentDatabase(preview ? "1" : undefined);
  const counts = (await placeCounts(db)) as Record<string, number>;
  const fixture = preview ? "&fixture=1" : "";
  return <>
    <SiteHeader active="Explore" preview={preview} auth={auth} />
    <main id="main-content" className="wrap explore-page">
      <section className="explore-search">
        <p className="eyebrow">Filipino Sign Language</p>
        <h1>Find a sign</h1>
        <Form action="/dictionary" role="search" className="search-box">
          <Search size={21} aria-hidden />
          {preview && <input type="hidden" name="fixture" value="1" />}
          <input name="q" type="search" aria-label="Search in English or Filipino" placeholder="Try Hello or Kumusta" />
          <button className="btn-primary" aria-label="Search"><ArrowRight size={20} aria-hidden /></button>
        </Form>
      </section>
      <NeighborhoodExplorer preview={preview} counts={counts} />
      <div className="explore-actions">
        <Link className="btn-secondary" href={preview ? "/dictionary?fixture=1" : "/dictionary"}>Browse all signs <ArrowRight size={17} aria-hidden /></Link>
        <Link className="btn-secondary" href={preview ? "/my-words?fixture=1" : "/my-words"}><Bookmark size={17} aria-hidden />My words</Link>
        {process.env.NODE_ENV !== "production" &&
          <Link className="btn-primary" href={"/dictionary/hello?from=explore" + fixture}><Camera size={17} aria-hidden />Try Hello with Habi</Link>}
      </div>
      <p className="sample-note">Prototype with sample entries and simulated reviews.</p>
    </main>
  </>;
}
