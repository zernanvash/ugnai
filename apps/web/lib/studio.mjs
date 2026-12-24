import { DatabaseSync } from "node:sqlite";
import { lessonInventory, lessons } from "./learning.mjs";

// The simulation file has no dictionary tables. Account edits live with local profiles.
let accounts;
export function accountStudio() {
  if (process.env.NODE_ENV !== "development" || process.env.DATABASE_URL)
    throw new StudioError("Account review requires local SQLite development.");
  if (!accounts) {
    const db = new DatabaseSync("ugnai.sqlite");
    if (!usesAccounts(db) || !db.prepare("SELECT 1 FROM sqlite_master WHERE name='lesson_edits'").get()) {
      db.close();
      throw new StudioError("Initialize the local SQLite database first.");
    }
    accounts = db;
  }
  return accounts;
}

function usesAccounts(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='profiles'").get());
}

export function member(db, actor) {
  return db.prepare(`SELECT display_name, EXISTS (
    SELECT 1 FROM user_roles WHERE profile_id=profiles.id AND role='expert'
  ) AS expert FROM profiles WHERE id=?`).get(actor);
}

export function vocabularyVersion(db, id) {
  const lesson = lessons.find(l => l.id === id);
  const lookup = db.prepare("SELECT revision FROM concept_versions WHERE concept_id=? AND displayed=1");
  return lesson?.ids.map(key => {
    const row = lookup.get(key);
    if (!row) return key + ":missing";
    return key + ":" + row.revision;
  }).join(",");
}

// Keep the role and revision checks in the same SQLite write transaction.
function write(db, session, action) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const account = usesAccounts(db);
    const profile = account && session?.actor && member(db, session.actor);
    if (account && !profile) throw new StudioError("A signed-in local profile is required.");
    action(profile);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

let local;
export function studio() {
  if (process.env.NODE_ENV !== "development") throw new Error("Development only");
  return local ??= openStudio("lesson-studio.sqlite");
}

export function openStudio(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS lesson_edits (
      lesson TEXT NOT NULL, revision INTEGER NOT NULL, copy TEXT NOT NULL,
      summary TEXT NOT NULL, author TEXT NOT NULL DEFAULT 'Preview author',
      created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (lesson, revision)
    );
    CREATE TABLE IF NOT EXISTS lesson_decisions (
      lesson TEXT NOT NULL, revision INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Approved','Needs correction','Rejected')),
      feedback TEXT NOT NULL, reviewer TEXT NOT NULL DEFAULT 'Preview reviewer',
      reviewed TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (lesson, revision),
      FOREIGN KEY (lesson, revision) REFERENCES lesson_edits
    );
  `);
  return db;
}

export class StudioError extends Error {}
function field(value, length = 400) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > length)
    throw new StudioError("Complete all fields within the character limits.");
  return value.trim();
}

export function submit(db, id, base, copy, summary, session) {
  const lesson = lessons.find(l => l.id === id);
  if (!lesson || !Array.isArray(copy.notes) || copy.notes.length !== lesson.ids.length)
    throw new StudioError("Check the lesson and its context notes.");
  const data = { title: field(copy.title, 80), filipinoTitle: field(copy.filipinoTitle, 80),
    intro: field(copy.intro), notes: copy.notes.map(n => field(n)) };
  write(db, session, profile => {
    if (profile) {
      data.versions = vocabularyVersion(db, id);
      if (data.versions.includes(":missing") || session.versions !== data.versions) throw new StudioError("Vocabulary changed. Refresh before submitting.");
    }
    const result = db.prepare(`INSERT INTO lesson_edits(lesson,revision,copy,summary,author)
      SELECT ?, ?, ?, ?, ? WHERE ? = (SELECT COALESCE(MAX(revision),0) FROM lesson_edits WHERE lesson=?)`)
      .run(id, base + 1, JSON.stringify(data), field(summary, 180), profile ? session.actor : "Preview author", base, id);
    if (!result.changes) throw new StudioError("A newer revision exists. Reload before submitting.");
  });
}

export function decide(db, id, revision, status, feedback, session) {
  if (!["Approved", "Needs correction", "Rejected"].includes(status))
    throw new StudioError("Choose a review decision.");
  write(db, session, profile => {
    if (profile) {
      const edit = db.prepare("SELECT author,copy FROM lesson_edits WHERE lesson=? AND revision=?").get(id, revision);
      if (!profile.expert || !edit || edit.author === session.actor)
        throw new StudioError("An independent expert must review this revision.");
      if (JSON.parse(edit.copy).versions !== vocabularyVersion(db, id))
        throw new StudioError("Vocabulary changed. Submit a new revision.");
    }
    const result = db.prepare(`INSERT INTO lesson_decisions(lesson,revision,status,feedback,reviewer)
      SELECT lesson,revision,?,?,? FROM lesson_edits
      WHERE lesson=? AND revision=? AND revision=(SELECT MAX(revision) FROM lesson_edits WHERE lesson=?)
      ON CONFLICT DO NOTHING`).run(status, field(feedback), profile ? session.actor : "Preview reviewer", id, revision, id);
    if (!result.changes) throw new StudioError("This revision is no longer awaiting review.");
  });
}

export function history(db, id) {
  return db.prepare(`SELECT * FROM lesson_edits LEFT JOIN lesson_decisions USING(lesson,revision)
    WHERE lesson=? ORDER BY revision DESC`).all(id).map(row => ({ ...row, copy: JSON.parse(row.copy) }));
}

export function published(db) {
  const rows = db.prepare(`SELECT lesson,copy,reviewer FROM lesson_edits JOIN lesson_decisions USING(lesson,revision) JOIN
    (SELECT lesson, MAX(revision) AS revision FROM lesson_decisions WHERE status='Approved' GROUP BY lesson)
    USING(lesson,revision)`).all();
  const result = new Map();
  const account = usesAccounts(db);
  for (const row of rows) {
    const copy = JSON.parse(row.copy);
    if (account && (!member(db, row.reviewer)?.expert || copy.versions !== vocabularyVersion(db, row.lesson))) continue;
    result.set(row.lesson, copy);
  }
  return result;
}

export async function lessonCatalog(db, preview = false) {
  const catalog = await lessonInventory(db, { allowFixtures: process.env.NODE_ENV !== "production" });
  if (process.env.NODE_ENV === "development") {
    const local = !preview && !process.env.DATABASE_URL &&
      (await db.query("SELECT 1 FROM sqlite_master WHERE name='lesson_edits'")).length > 0;
    if (preview || local) {
      const approved = published(preview ? studio() : accountStudio());
      for (const item of catalog) {
        const copy = approved.get(item.id);
        if (copy && item.available) Object.assign(item, copy);
      }
    }
  }
  return catalog;
}
