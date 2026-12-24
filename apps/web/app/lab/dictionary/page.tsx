import { notFound } from "next/navigation";
import Link from "next/link";
import { HabiPlayer } from "../../components/HabiPlayer";
import { isLabLibraryEnabled, loadManifestWithNotes, readSafeClipFromLibrary, resolveHabiLibraryDir } from "../../../lib/signLibrary";
import { repairMotionClip } from "../../../lib/motion/repairMotionClip";
import { assessmentCandidates, measureHand } from "../../../lib/motion/measureHand";
import { contentDatabase } from "../../../lib/preview.mjs";
import { buildCatalog, categories, inQueue, queues } from "../../../lib/privateCatalog";
import { AnimationRound } from "./AnimationRound";
import styles from "./preview.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private sign dictionary | UGN.AI", robots: { index: false } };

type Query = { q?: string; category?: string; sign?: string; page?: string; view?: string; queue?: string };

export default async function PrivateDictionary({searchParams}: {searchParams: Promise<Query>}) {
  if (!isLabLibraryEnabled()) notFound();
  const dir = resolveHabiLibraryDir();
  const entries = dir ? loadManifestWithNotes(dir).entries : [];
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim() : "";
  const category = typeof query.category === "string" ? query.category : "";
  const review = query.view === "review";
  const queue = review && typeof query.queue === "string" ? query.queue : "";
  // The archive manifest was mapped to demo.sql IDs. Never join it to a hosted dictionary.
  const db = await contentDatabase("1");
  const items = buildCatalog(entries, await db.query(
    "SELECT concept_id, english, filipino, definition FROM concept_versions WHERE displayed=1"
  ));
  const results = items.filter(item => inQueue(item, queue) &&
    (!category || item.category === category || item.variants.some(v => v.category === category)) &&
    [item.title,item.fil,...item.variants.map(v => v.sourceLabel)].some(term =>
      term.toLowerCase().includes(q.toLowerCase())));
  const pages = Math.max(1, Math.ceil(results.length / 12));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page) || 1)));
  function href(n: number, sign?: string, view = query.view, filter = queue) {
    const params = new URLSearchParams({ page: String(n) });
    if (q) params.set("q",q);
    if (category) params.set("category",category);
    if (sign) params.set("sign",sign);
    if (view) params.set("view",view);
    if (view === "review" && filter) params.set("queue",filter);
    return "/lab/dictionary?" + params;
  }
  if (query.sign) {
    const item = items.find(x => x.variants.some(v => v.id === query.sign));
    if (!item || !dir) notFound();
    const {title,fil,concept,definition,variants} = item;
    const entry = variants.find(v => v.id === query.sign)!;
    const index = results.indexOf(item);
    const backPage = index < 0 ? page : Math.floor(index/12)+1;
    const next = results[index+1];
    const raw = entry.outputLocation ? readSafeClipFromLibrary(dir,entry.outputLocation) : null;
    return <main className="wrap browse-page">
      <a className="trail" href={href(backPage)+"#"+variants[0].id}>&larr; Back to results</a>
      <div className={styles.detail}>
        <section>
          <small>{entry.sourceDataset} &middot; {entry.sourceLabel}</small>
          <h1>{title} <span lang="fil">{fil}</span></h1>
          <p>Private reference &middot; Awaiting FSL review</p>
          <p>{categories[item.category]} &middot; {concept ? "Dictionary match" : "Draft concept"}</p>
          {definition ? <p>{definition}</p> : <p>Definition pending.</p>}
          {!concept && fil && <p>Draft Filipino translation &middot; For review</p>}
          {!fil && <p>Source label only. Translation pending.</p>}
          {variants.length > 1 && <nav className={styles.tools} aria-label="Demonstration source">
            {variants.map(v => <Link key={v.id} aria-current={entry.id === v.id ? "page" : undefined}
              prefetch={false} href={href(backPage,v.id)}>{v.sourceDataset}</Link>)}
          </nav>}
          <p>{entry.qaClassification} &middot; Motion review: {entry.manualReviewStatus}</p>
          <div className={styles.tools}>
            {concept && <Link className="trail" href={"/dictionary/"+encodeURIComponent(concept)+"?fixture=1"}>Dictionary entry &amp; save</Link>}
            {concept === "hello" && <Link className="btn-primary" href="/practice/hello">Open Hello practice pilot</Link>}
          </div>
          {raw && assessmentCandidates.includes(concept) && <details>
            <summary>Reference measurements</summary>
            <p>Longest tracked segment only. Wrist travel uses shoulder widths. Finger angles are median bends from index to pinky.</p>
            {(["left","right"] as const).map(side => {
              const m = measureHand(raw.frames,side);
              return <p key={side}><strong>{side === "left" ? "Left" : "Right"} hand</strong><br/>
                {m ? <>{m.observed}/{raw.frames.length} frames &middot; median height {m.height.toFixed(2)} relative to shoulders &middot; {m.horizontalSpan.toFixed(2)} across,
                  {" "}{m.verticalSpan.toFixed(2)} vertically<br/>{m.fingerBend.join(" / ")} degrees</> : "Insufficient tracking"}
              </p>;
            })}
          </details>}
        </section>
        {raw ? <HabiPlayer key={entry.id} conceptId={entry.id} english={title} filipino={fil}
          reference={repairMotionClip(raw).clip}/> : <p>Local animation unavailable.</p>}
      </div>
      <nav className={styles.tools} aria-label="Explore this set">
        {index > 0 && <Link prefetch={false} href={href(backPage,results[index-1].variants[0].id)}>&larr; Previous</Link>}
        {index >= 0 && next && <Link prefetch={false} href={href(backPage,next.variants[0].id)}>Next &middot; {next.title} &rarr;</Link>}
        {!review && results.length >= 2 && <Link href={href(backPage,undefined,"play")}>Try a round</Link>}
      </nav>
    </main>;
  }
  if (query.view === "play") {
    return <main className="wrap browse-page">
      <Link className="trail" href={href(page,undefined,"")}>&larr; Back to results</Link>
      <h1>Match the animation</h1>
      <p>Unverified source labels &middot; Private preview only. No learning scores are saved.</p>
      <AnimationRound key={JSON.stringify([q,category])} words={results}/>
    </main>;
  }

  return <main className="wrap browse-page">
    <Link className="trail" href="/dictionary">&larr; Dictionary</Link>
    <div className="browse-title">
      <h1>{review ? "Content review" : "Private sign library"}</h1>
      <Link className="trail" href={href(1,undefined,review ? "" : "review","")}>
        {review ? "Browse library" : "Review content"}
      </Link>
    </div>
    <p>{items.length} concepts &middot; {entries.length} source animations &middot; Private and unverified</p>
    {review && <>
      <p>Publication on hold for all references. Animation quality, rights clearance and linguistic validation require separate reviews.</p>
      <nav className={styles.tools} aria-label="Review queues">
        <Link href="?view=review" aria-current={!queue ? "page" : undefined}>All {items.length}</Link>
        {Object.entries(queues).map(([key,label]) =>
          <Link key={key} aria-current={queue === key ? "page" : undefined} href={"?view=review&queue="+key}>
            {label} &middot; {items.filter(w => inQueue(w,key)).length}
          </Link>)}
      </nav>
      <Link className="trail" prefetch={false} href="/lab/sign-library">Open animation review gallery &rarr;</Link>
    </>}
    <form className={styles.search} action="/lab/dictionary" key={JSON.stringify([q,category])}>
      {review && <input type="hidden" name="view" value="review"/>}
      {queue && <input type="hidden" name="queue" value={queue}/>}
      <input type="search" name="q" defaultValue={q} aria-label="Search signs" placeholder="English or Filipino"/>
      <select name="category" aria-label="Category" defaultValue={category}>
        <option value="">All categories</option>
        {[...new Set(entries.map(e=>e.category))].sort().map(c=>
          <option key={c} value={c}>{categories[c] || c} &middot; {c.toLowerCase()}</option>)}
      </select>
      <button className="btn-primary">Search</button>
    </form>
    <div className="browse-meta"><span>{results.length} results</span>
      {(q || category) && <Link href={review ? "?view=review" : "/lab/dictionary"}>Clear filters</Link>}
      {!review && results.length >= 2 && <Link className="btn-primary" href={href(page,undefined,"play")}>Play this set</Link>}
    </div>
    {!entries.length ? <p>Local reference library unavailable.</p> : !results.length && <p>No matching signs.</p>}
    <ul className="sign-index">
      {results.slice((page-1)*12,page*12).map(({key,variants,title,fil,category,concept,definition})=>
        <li key={key}><Link prefetch={false} className="row" id={variants[0].id} href={href(page,variants[0].id)}>
          <span className="row-body"><span className="row-terms"><strong>{title}</strong>
            <span lang="fil">{fil || "Pending"}</span></span>
            <small>{categories[category] || category} &middot; {concept ? "Mapped" : "Draft"} &middot; {variants.length === 1 ? variants[0].sourceDataset : variants.length+" sources"}</small>
            {review && <small>{!fil && "Translation needed · "}{!definition && "Definition needed · "}
              {variants.map(v => v.sourceDataset+" / "+v.qaClassification+" / "+v.manualReviewStatus).join(" · ")}</small>}
          </span></Link></li>)}
    </ul>
    {pages>1 && <nav className="browse-pages" aria-label="Reference pages">
      {page>1 && <Link href={href(page-1)}>Previous</Link>} Page {page} of {pages}
      {page<pages && <Link href={href(page+1)}>Next</Link>}
    </nav>}
  </main>;
}
