import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera, ChevronRight, Sparkles, X } from "lucide-react";
import DictionaryFilters from "../dictionary";
import { SiteHeader } from "../components/SiteHeader";
import { navigation, type Query } from "../navigation";
import { contentDatabase } from "../../lib/preview.mjs";
import { BROWSE_PAGE_SIZE, search } from "../../lib/dictionary.mjs";
import { getPlaceById } from "../../lib/neighborhood.mjs";

export const metadata = { title: "Sign dictionary | UGN.AI" };

export default async function Browse({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { preview, auth, filters } = navigation(query);
  const db = await contentDatabase(preview ? "1" : undefined);
  const pilot = process.env.NODE_ENV !== "production";
  if (!pilot) filters.delete("practiceOnly");
  const place = getPlaceById(filters.get("place"));
  const activeCategory = filters.get("category") ?? "";
  const raw = Number(filters.get("page"));
  const page = Number.isSafeInteger(raw) && raw > 0 && raw <= 100000 ? raw : 1;
  const [rows, categories, tags] = await Promise.all([
    search(db, filters.get("q") ?? "", activeCategory, filters.get("tag") ?? "", page,
      { place: filters.get("place"), practiceOnly: filters.get("practiceOnly") === "1", compact: true }),
    db.query("SELECT DISTINCT category FROM concept_versions WHERE displayed=1 ORDER BY category"),
    db.query("SELECT DISTINCT tag FROM tags JOIN concept_versions USING(concept_id,revision) WHERE displayed=1 ORDER BY tag"),
  ]);
  const total = Number(rows[0]?.total ?? 0);
  const clear = preview ? "/dictionary?fixture=1" : "/dictionary";
  const home = new URLSearchParams();
  if (preview) home.set("fixture", "1");
  if (filters.get("view") === "list") home.set("view", "list");

  function link(key: string, value?: string) {
    const next = new URLSearchParams(filters);
    next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    return "/dictionary" + (next.size ? "?" + next : "");
  }

  const playParams = new URLSearchParams();
  if (place) playParams.set("place", place.id);
  if (activeCategory) playParams.set("category", activeCategory);
  if (preview) playParams.set("fixture", "1");
  const returnPath = "/dictionary" + (filters.size ? "?" + filters : "");
  playParams.set("back", returnPath);
  const canPlay = total >= 2 && (Boolean(place) || Boolean(activeCategory) || !filters.get("q"));
  const playHref = "/play?" + playParams.toString();

  const chips = ["place", "category", "tag", "practiceOnly"].filter(k => filters.get(k));
  return <>
    <SiteHeader active="Dictionary" auth={auth} preview={preview} />
    <main className="wrap browse-page" id="main-content">
      <Link className="trail" href={home.size ? "/?" + home : "/"}><ArrowLeft size={16} />Explore</Link>
      <div className="browse-title">
        <h1>{place?.nameFil ?? "Dictionary"}</h1>
        <span>{place?.categoryEn ?? "Filipino Sign Language"}</span>
        {pilot && <Link prefetch={false} className="trail" href="/lab/dictionary">Private sign library</Link>}
      </div>
      {place && place.categories.length > 0 && (
        <div className="place-categories" role="group" aria-label={`Categories in ${place.nameFil}`}>
          <Link
            href={link("category")}
            className={!activeCategory ? "cat-pill is-active" : "cat-pill"}
            aria-current={!activeCategory ? "true" : undefined}
          >
            All in {place.nameFil}
          </Link>
          {place.categories.map((cat: string) => (
            <Link
              key={cat}
              href={link("category", cat)}
              className={activeCategory === cat ? "cat-pill is-active" : "cat-pill"}
              aria-current={activeCategory === cat ? "true" : undefined}
            >
              {cat}
            </Link>
          ))}
        </div>
      )}
      {place?.id === "bakuran" && (
        <p className="sample-note">
          Animal signs require separate verified FSL examples and are not yet in this dictionary.
        </p>
      )}
      <DictionaryFilters key={filters.get("place") ?? "all"} query={filters.toString()} pilot={pilot}
        categories={categories.map((r: {category: string}) => r.category)}
        tags={tags.map((r: {tag: string}) => r.tag)} />
      {chips.length > 0 && <div className="filter-links">{chips.map(k => {
        const label = k === "place" ? place?.nameFil : k === "practiceOnly" ? "Camera pilot" : filters.get(k);
        return <Link key={k} href={link(k)} aria-label={"Remove " + label}>{label}<X size={14} /></Link>;
      })}</div>}
      <div className="browse-meta">
        <span role="status">{total} {total === 1 ? "entry" : "entries"}</span>
        <div className="browse-meta-actions">
          {canPlay && (
            <Link href={playHref} className="btn-secondary play-pill-btn">
              <Sparkles size={16} aria-hidden />
              <span>Play {activeCategory || place?.nameFil || "quick"} round</span>
            </Link>
          )}
          <span>Sample entries &middot; Simulated reviews</span>
        </div>
      </div>
      <ul className="sign-index">
        {rows.map((row: {id: string; english: string; filipino: string; category: string; pilotPractice: boolean}) =>
          <li key={row.id}>
            <Link prefetch={false} id={"entry-" + row.id} className="row"
              href={"/dictionary/" + encodeURIComponent(row.id) + (filters.size ? "?" + filters : "")}>
              <span className="row-body">
                <span className="row-terms"><strong>{row.english}</strong>
                  <span lang="fil">{row.filipino}</span></span>
                <small>{row.category}</small>
              </span>
              {pilot && row.pilotPractice && <Camera size={17} aria-label="Camera pilot" />}
              <ChevronRight size={17} aria-hidden />
            </Link>
          </li>)}
      </ul>
      {!rows.length && <div className="empty-state">
        <h2>{page > 1 ? "No entries on this page" : filters.get("q") ? `No matches for “${filters.get("q")}”` : "No matching signs"}</h2>
        <Link href={clear} className="btn-secondary">Reset filters &amp; show all signs</Link>
      </div>}
      {(page > 1 || total > BROWSE_PAGE_SIZE) && <nav aria-label="Dictionary pages" className="browse-pages">
        {page > 1 && <Link className="btn-secondary" href={link("page", String(page-1))}><ArrowLeft size={16} />Previous</Link>}
        <span>Page {page}{total ? " of " + Math.ceil(total / BROWSE_PAGE_SIZE) : ""}</span>
        {page * BROWSE_PAGE_SIZE < total && <Link className="btn-secondary" href={link("page", String(page+1))}>Next<ArrowRight size={16} /></Link>}
      </nav>}
    </main>
  </>;
}
