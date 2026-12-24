import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SiteHeader } from "../../components/SiteHeader";
import { EntryDetail } from "../../components/EntryDetail";
import { navigation, type SignRoute } from "../../navigation";
import { contentDatabase } from "../../../lib/preview.mjs";
import { isLabLibraryEnabled, loadManifestWithNotes, resolveHabiLibraryDir } from "../../../lib/signLibrary";
import { adjacentInFilteredSet, detail } from "../../../lib/dictionary.mjs";

export async function generateMetadata({ params }: SignRoute) {
  const { id } = await params;
  return { title: id.replaceAll("-", " ") + " | Sign dictionary | UGN.AI" };
}

export default async function EntryPage({ params, searchParams }: SignRoute) {
  const { id } = await params;
  const rawQuery = await searchParams;
  const { preview, auth, filters, back, label, suffix } = navigation(rawQuery);
  const db = await contentDatabase(preview ? "1" : undefined);
  const [entry, adjacent] = await Promise.all([
    detail(db, id),
    adjacentInFilteredSet(db, id, {
      q: filters.get("q") ?? "",
      place: filters.get("place") ?? "",
      category: filters.get("category") ?? "",
      tag: filters.get("tag") ?? "",
      practiceOnly: process.env.NODE_ENV !== "production" && filters.get("practiceOnly") === "1",
    }),
  ]);
  if (entry && preview) {
    for (const clip of entry.clips) {
      clip.playbackUrl = "/api/demonstrations/" + encodeURIComponent(clip.id) + "/playback?fixture=1";
    }
  }
  const library = entry && isLabLibraryEnabled() ? resolveHabiLibraryDir() : null;
  const reference = library && loadManifestWithNotes(library).entries.find(({ dictionaryMapping: m }) =>
    m?.status === "exact_match" && m.matchedConceptIds.length === 1 && m.matchedConceptIds[0] === id
      && m.english?.toLowerCase() === entry.english.toLowerCase());
  const target = back.startsWith("/dictionary") ? back + "#entry-" + encodeURIComponent(id) : back;
  const wordHref = (wordId: string) => "/dictionary/" + encodeURIComponent(wordId) + suffix;
  return <>
    <SiteHeader active="Dictionary" preview={preview} auth={auth} />
    <main className="wrap entry-page" id="main-content">
      <Link href={target} className="trail learn-return-link"><ArrowLeft size={17} />{label}</Link>
      {entry ? (
        <>
          <EntryDetail entry={entry} suffix={suffix} auth={auth} preview={preview} />
          {reference && <Link prefetch={false} className="trail" href={"/lab/dictionary?sign="+encodeURIComponent(reference.id)}>
            View unverified Habi references in the private library
          </Link>}
          {adjacent.total > 1 && adjacent.index >= 0 && (
            <nav className="entry-stepper" aria-label="More words in this set">
              {adjacent.prev ? (
                <Link prefetch={false} href={wordHref(adjacent.prev.id)} className="btn-secondary">
                  <ArrowLeft size={16} aria-hidden />
                  <span>{adjacent.prev.english}</span>
                </Link>
              ) : (
                <span />
              )}
              <span className="entry-stepper-pos">
                Word {adjacent.index + 1} of {adjacent.total}
              </span>
              {adjacent.next ? (
                <Link prefetch={false} href={wordHref(adjacent.next.id)} className="btn-secondary">
                  <span>Next: {adjacent.next.english}</span>
                  <ArrowRight size={16} aria-hidden />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      ) : (
        <div className="empty-state">
          <h1>Entry not found</h1>
          <p className="sample-note">This word may have been removed or the link may be out of date.</p>
          <Link href={preview ? "/dictionary?fixture=1" : "/dictionary"} className="btn-secondary">
            Browse all signs
          </Link>
        </div>
      )}
    </main>
  </>;
}
