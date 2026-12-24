import { readFileSync } from "node:fs";
import { connect } from "../lib/db.mjs";
import { lessons, lessonInventory } from "../lib/learning.mjs";

// This report never opens a configured database or reads media objects.
const db = connect(undefined, ":memory:");
try {
  for (const file of ["001", "002_contributions", "demo"]) {
    await db.script(readFileSync("db/" + file + ".sql", "utf8"));
  }
  const catalog = await lessonInventory(db);
  const rows = await db.query(`
    SELECT c.concept_id, c.summary, v.demo_id,
      (SELECT decision FROM reviews WHERE demo_id=v.demo_id AND revision=v.revision
        ORDER BY created_at DESC, id DESC LIMIT 1) AS review,
      (SELECT group_concat(DISTINCT purpose) FROM permissions
        WHERE media_id=v.media_id AND withdrawn_at IS NULL
        AND purpose IN ('record','store','publish')) AS active,
      r.presenter_id, r.fidelity_status
    FROM concept_versions c
    LEFT JOIN demonstrations d ON d.concept_id=c.concept_id
    LEFT JOIN demo_versions v ON v.demo_id=d.id AND v.displayed=1
    LEFT JOIN renditions r ON r.demo_id=v.demo_id AND r.revision=v.revision
      AND r.source_media_id=v.media_id
    WHERE c.displayed=1 ORDER BY v.demo_id, r.presenter_id`);
  console.log("Synthetic examples only. All review and consent labels are simulated.");
  console.table(lessons.flatMap(lesson => lesson.ids.flatMap(id => {
    const matches = rows.filter(row => row.concept_id === id);
    return (matches.length ? matches : [{}]).map(row => ({
      concept: id, version: row.summary ?? "missing", demo: row.demo_id ?? "-",
      review: row.review ?? "-", active: row.active ?? "-",
      presenter: row.presenter_id ?? "-", fidelity: row.fidelity_status ?? "-"
    }));
  })));
  console.log("Lessons eligible without fixtures:", catalog.filter(l => l.available).length);
} finally {
  await db.close();
}
