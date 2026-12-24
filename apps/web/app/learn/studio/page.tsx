import type { LessonData } from "../LearnClient";
import { cookies } from "next/headers";
import { verifiedAccount } from "../../../lib/account-identity.mjs";
import { accountStudio, member, vocabularyVersion } from "../../../lib/studio.mjs";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { buildBeginnerLesson, lessons } from "../../../lib/learning.mjs";
import { contentDatabase } from "../../../lib/preview.mjs";
import { studio, history, published, submit, decide, StudioError } from "../../../lib/studio.mjs";

export const dynamic = "force-dynamic";

type Copy = { versions?: string; title: string; filipinoTitle: string; intro: string; notes: string[] };
type Edit = {
  revision: number; copy: Copy; summary: string; status: string | null;
  author: string; created: string; reviewer: string; reviewed: string; feedback: string;
};

async function actorId() {
  const token = (await cookies()).get("ugnai_access_token")?.value;
  return token ? verifiedAccount("Bearer " + token) : null;
}

async function save(account: boolean, form: FormData) {
  "use server";
  if (process.env.NODE_ENV !== "development") notFound();
  const id = String(form.get("lesson"));
  if (!lessons.some(l => l.id === id)) notFound();
  const base = Number(form.get("revision"));
  const url = "/learn/studio?lesson=" + id + (account ? "&workspace=account" : "");
  try {
    const db = account ? accountStudio() : studio();
    const session = account ? { actor: await actorId(), versions: form.get("versions") } : undefined;
    if (form.has("decision")) {
      decide(db, id, base, form.get("decision"), form.get("feedback"), session);
    } else {
      submit(db, id, base, {
        title: form.get("title"), filipinoTitle: form.get("filipinoTitle"),
        intro: form.get("intro"), notes: form.getAll("note"),
      }, form.get("summary"), session);
    }
  } catch (error) {
    if (!(error instanceof StudioError)) throw error;
    redirect(url + "&error=" + encodeURIComponent(error.message));
  }
  redirect(url + "&saved=1");
}

export default async function StudioPage({ searchParams }: {
  searchParams: Promise<{ lesson?: string; workspace?: string; restore?: string; saved?: string; error?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const params = await searchParams;
  const id = params.lesson ?? lessons[0].id;
  if (!lessons.some(l => l.id === id)) notFound();
  const account = params.workspace === "account";
  const suffix = account ? "&workspace=account" : "";
  const actor = account && !process.env.DATABASE_URL ? await actorId() : null;
  if (account && (!actor || process.env.DATABASE_URL)) {
    return <main className="wrap studio"><h1>Account studio</h1>
      <p>This workspace requires local SQLite and a signed-in profile.</p>
      <Link href="/learn">Return to Learn</Link></main>;
  }
  let db;
  try {
    db = account ? accountStudio() : studio();
  } catch (error) {
    if (!(error instanceof StudioError)) throw error;
    return <main className="wrap studio"><p>{error.message}</p></main>;
  }
  const profile = account ? member(db, actor) : null;
  if (account && !profile) return <main className="wrap studio"><p>Save your local profile before editing.</p></main>;
  const versions = account ? vocabularyVersion(db, id) : "";
  const lesson: LessonData = await buildBeginnerLesson(await contentDatabase(account ? undefined : "1"), id);
  const picker = (
    <form>
      {account && <input type="hidden" name="workspace" value="account" />}
      <label>Choose lesson
        <select name="lesson" key={id} defaultValue={id}>
          {lessons.map(l => <option key={l.id} value={l.id}>{l.unit}. {l.title}</option>)}
        </select>
      </label>
      <button className="btn-secondary">Open lesson</button>
    </form>
  );
  if (!lesson.available) return <main className="wrap studio"><p>This lesson needs a complete set of eligible vocabulary.</p>
    {picker}<Link href="/learn">Back to Learn</Link></main>;
  const action = save.bind(null, account);
  const edits: Edit[] = history(db, id);
  const latest = edits[0];
  const stale = account && latest && latest.copy.versions !== versions;
  const canReview = !account || (profile?.expert && latest?.author !== actor && !stale);
  const name = (id: string) => account ? String(member(db, id)?.display_name ?? "Former member") : id;
  const restored = edits.find(e => e.revision === Number(params.restore));
  const original: Copy = {
    title: lesson.title, filipinoTitle: lesson.filipinoTitle,
    intro: "Explore the vocabulary, then try the quiz.",
    notes: lesson.concepts.map(c => c.usageContext),
  };
  const current: Copy = published(db).get(id) ?? original;
  const draft = restored?.copy ?? latest?.copy ?? current;
  const pending: { lesson: string }[] = db.prepare(`SELECT lesson FROM lesson_edits e LEFT JOIN lesson_decisions USING(lesson,revision)
    WHERE status IS NULL AND revision=(SELECT MAX(revision) FROM lesson_edits WHERE lesson=e.lesson)`).all();
  const revision = latest?.revision ?? 0;
  const identity = <>
    <input type="hidden" name="versions" value={versions} />
    <input type="hidden" name="lesson" value={id} />
    <input type="hidden" name="revision" value={revision} />
  </>;
  const fields = (copy: Copy) => [copy.title, copy.filipinoTitle, copy.intro, ...copy.notes];
  const labels = ["English title", "Filipino title", "Introduction", ...lesson.concepts.map(c => c.english)];
  return <main className="wrap studio">
    <Link href={`/learn?lesson=${id}${account ? "" : "&fixture=1"}`}>Back to learner preview</Link>
    <h1>Lesson studio</h1>
    {account ? <p role="note">Local account workspace for {String(profile?.display_name)}.
      An independent expert must approve your edits. Lesson decisions do not validate dictionary entries.</p>
      : <p role="note">Local simulation. Anyone using this development server can try both roles.
      Decisions affect only the sample preview. Use fictional content. <Link href="/learn/studio?workspace=account">Account studio</Link></p>}
    {params.error && <p role="alert">{params.error}</p>}
    {params.saved && <p role="status">Saved locally.</p>}
    <div className="unit-layout">
      <nav className="unit-map" aria-label="Lesson studio">
        <div className="unit-intro">
          <h2>Review queue ({pending.length})</h2>
          {pending.map(row => <Link key={String(row.lesson)} href={`?lesson=${row.lesson}${suffix}#review`}>
            {lessons.find(l => l.id === row.lesson)?.title}
          </Link>)}
          {picker}
        </div>
      </nav>
      <div className="unit-lesson">
        <section className="learn-panel" id="review">
          <p className="eyebrow">{account ? "Expert review" : "Preview reviewer"}</p>
          <h2>{current.title}</h2>
          {account && lesson.concepts.map(c => <p key={c.id}>
            <strong>{c.english}</strong> <span lang="fil">{c.filipino}</span> &middot; {c.definition}
          </p>)}
          {latest && !latest.status ? <>
            <p>Revision {revision} by {name(latest.author)} &middot; {latest.summary}</p>
            {fields(latest.copy).map((text, i) => {
              const before = fields(current)[i];
              return <div key={i} className="studio-change">
                <strong>{labels[i]}</strong>
                {before !== text ? <><del>{before}</del><ins>{text}</ins></> : <p>{text}</p>}
              </div>;
            })}
            {canReview ? <form action={action}>
              {identity}
              <label>Review feedback<textarea required maxLength={400} name="feedback" /></label>
              <button name="decision" value="Approved" className="btn-primary">{account ? "Approve local lesson" : "Approve for preview"}</button>
              <button name="decision" value="Needs correction" className="btn-secondary">Request corrections</button>
              <button name="decision" value="Rejected" className="btn-secondary">Reject</button>
            </form> : <p role="status">{stale ? "Vocabulary changed. Submit a new revision." : "Awaiting an independent expert."}</p>}
          </> : <p>No pending review for this lesson.</p>}
        </section>
        <section className="learn-panel">
          <p className="eyebrow">{account ? "Lesson author" : "Preview author"}</p>
          <h2>{restored ? "Restore revision " + restored.revision : "Edit lesson"}</h2>
          <p>Submitting a revision replaces any pending proposal. The learner preview keeps its approved version until review.</p>
          <form action={action} key={id + "-" + revision + "-" + params.restore}>
            {identity}
            <label>English title<input name="title" required maxLength={80} defaultValue={draft.title} /></label>
            <label>Filipino title<input name="filipinoTitle" lang="fil" required maxLength={80} defaultValue={draft.filipinoTitle} /></label>
            <label>Introduction<textarea name="intro" required maxLength={400} defaultValue={draft.intro} /></label>
            {lesson.concepts.map((c, i) => <label key={c.id}>{c.english} context
              <textarea name="note" required maxLength={400} defaultValue={draft.notes[i]} />
            </label>)}
            <label>Edit summary<input name="summary" maxLength={180} required
              defaultValue={restored ? "Restore revision " + restored.revision : ""} /></label>
            <button className="btn-primary">Submit for review</button>
          </form>
        </section>
        <section className="learn-panel">
          <h2>Revision history</h2>
          {!edits.length && <p>No revisions yet.</p>}
          {edits.map(e => <details key={e.revision}>
            <summary>Revision {e.revision} &middot; {e.status ?? (e === latest ? "Pending" : "Superseded")}</summary>
            {e.copy.versions && <p>Vocabulary revisions &middot; {e.copy.versions}</p>}
            <p>{e.created} UTC &middot; {name(e.author)} &middot; {e.summary}</p>
            {fields(e.copy).map((text, i) => <p key={i}><strong>{labels[i]}</strong> {text}</p>)}
            {e.status && <p>{e.reviewed} UTC &middot; {name(e.reviewer)} &middot; {e.feedback}</p>}
            <Link href={`?lesson=${id}${suffix}&restore=${e.revision}`}>Restore as a proposal</Link>
          </details>)}
        </section>
      </div>
    </div>
  </main>;
}
