import {
  NEIGHBORHOOD_PLACES,
  PILOT_ENTRIES,
  getPlaceById,
  getPlaceForConcept,
  isCameraPilotConcept,
} from "./neighborhood.mjs";

const permitted = `(SELECT count(DISTINCT purpose) FROM permissions
  WHERE media_id=v.media_id AND withdrawn_at IS NULL
  AND purpose IN ('record','store','publish'))=3`;

const visible = `
  FROM demonstrations d
  JOIN demo_versions v ON v.demo_id=d.id AND v.displayed=1
  JOIN media m ON m.id=v.media_id
  JOIN profiles p ON p.id=d.contributor
  WHERE ${permitted}
  AND EXISTS (SELECT 1 FROM concept_versions c WHERE c.concept_id=d.concept_id AND c.displayed=1)`;

export const BROWSE_PAGE_SIZE = 12;

export async function search(
  db,
  q = "",
  category = "",
  tag = "",
  page = 1,
  options = {},
) {
  const term = "%" + q.trim().replace(/[!%_]/g, "!$&") + "%";
  const placeId = options?.place ? String(options.place).trim() : "";
  const practiceOnly = Boolean(options?.practiceOnly);

  const clauses = [
    "displayed=1",
    "(lower(english) LIKE lower($1) ESCAPE '!' OR lower(filipino) LIKE lower($1) ESCAPE '!')",
    "($2='' OR category=$2)",
    "($3='' OR EXISTS (SELECT 1 FROM tags t WHERE t.concept_id=c.concept_id AND t.revision=c.revision AND t.tag=$3))",
  ];
  const params = [term, category, tag];

  if (placeId) {
    const place = getPlaceById(placeId);
    if (!place) return [];
    const subClauses = [];
    if (place.categories && place.categories.length > 0) {
      const ph = place.categories.map((cat) => {
        params.push(cat);
        return "$" + params.length;
      });
      subClauses.push(`category IN (${ph.join(",")})`);
    }
    if (place.conceptIds && place.conceptIds.length > 0) {
      const ph = place.conceptIds.map((cid) => {
        params.push(cid);
        return "$" + params.length;
      });
      subClauses.push(`concept_id IN (${ph.join(",")})`);
    }
    if (subClauses.length > 0) {
      clauses.push(`(${subClauses.join(" OR ")})`);
    }
  }

  if (practiceOnly) {
    const pilotIds = Object.keys(PILOT_ENTRIES).filter((id) =>
      isCameraPilotConcept(id),
    );
    if (pilotIds.length === 0) return [];
    const ph = pilotIds.map((cid) => {
      params.push(cid);
      return "$" + params.length;
    });
    clauses.push(`concept_id IN (${ph.join(",")})`);
  }

  const limit = options.compact ? BROWSE_PAGE_SIZE : 24;
  params.push((page - 1) * limit);
  const offsetParam = "$" + params.length;

  const rows = await db.query(
    `SELECT concept_id AS id, english, filipino, definition, category,
    ${options.compact ? 'count(*) OVER () AS total,' : ''}
    (SELECT count(*) FROM demonstrations d JOIN demo_versions v ON d.id=v.demo_id
      WHERE v.displayed=1 AND d.concept_id=c.concept_id AND ${permitted}) AS clips
    FROM concept_versions c WHERE ${clauses.join(" AND ")}
    ORDER BY english, concept_id LIMIT ${limit} OFFSET ${offsetParam}`,
    params,
  );

  return rows.map((row) => ({
    ...row,
    placeId: getPlaceForConcept(row)?.id ?? null,
    pilotPractice: isCameraPilotConcept(row.id),
  }));
}

export async function detail(db, id) {
  const [concept] = await db.query(
    "SELECT concept_id AS id,english,filipino,definition,category FROM concept_versions WHERE displayed=1 AND concept_id=$1",
    [id],
  );
  if (!concept) return null;
  const clips = await db.query(
    `SELECT d.id,v.region,v.context,p.display_name AS credit,
    COALESCE((SELECT decision FROM reviews WHERE demo_id=d.id AND revision=v.revision
      ORDER BY created_at DESC,id DESC LIMIT 1),'Community Submitted') AS status
    ${visible} AND d.concept_id=$1 ORDER BY d.id`,
    [id],
  );
  const place = getPlaceForConcept(concept);
  const pilot = PILOT_ENTRIES[concept.id] ?? null;
  return {
    ...concept,
    placeId: place?.id ?? null,
    pilotPractice: isCameraPilotConcept(concept.id),
    pilot,
    clips: clips.map(clip => ({ ...clip })),
  };
}

export async function playback(db, id) {
  const [row] = await db.query(`SELECT m.object_key ${visible} AND d.id=$1`, [
    id,
  ]);
  return row?.object_key;
}

/**
 * Count actual displayed concepts per neighborhood place from the database
 * without inventing entries or duplicating demonstrations.
 */
export async function placeCounts(db) {
  const rows = await db.query(
    "SELECT concept_id AS id, category FROM concept_versions WHERE displayed=1",
  );
  const counts = {};
  for (const place of NEIGHBORHOOD_PLACES) {
    counts[place.id] = rows.filter((r) => {
      if (place.conceptIds && place.conceptIds.includes(r.id)) return true;
      return place.categories.includes(r.category);
    }).length;
  }
  return counts;
}

/**
 * Compute previous/next concept IDs in the active filtered dictionary set
 * so /dictionary/[id] can step smoothly without losing filters or breaking at boundaries.
 */
export async function adjacentInFilteredSet(db, currentId, options = {}) {
  const q = options.q ?? "";
  const category = options.category ?? "";
  const tag = options.tag ?? "";
  const term = "%" + q.trim().replace(/[!%_]/g, "!$&") + "%";
  const placeId = options.place ? String(options.place).trim() : "";
  const practiceOnly = Boolean(options.practiceOnly);

  const clauses = [
    "displayed=1",
    "(lower(english) LIKE lower($1) ESCAPE '!' OR lower(filipino) LIKE lower($1) ESCAPE '!')",
    "($2='' OR category=$2)",
    "($3='' OR EXISTS (SELECT 1 FROM tags t WHERE t.concept_id=c.concept_id AND t.revision=c.revision AND t.tag=$3))",
  ];
  const params = [term, category, tag];

  if (placeId) {
    const place = getPlaceById(placeId);
    if (!place) return { prev: null, next: null, index: -1, total: 0 };
    const subClauses = [];
    if (place.categories?.length) {
      const ph = place.categories.map((cat) => {
        params.push(cat);
        return "$" + params.length;
      });
      subClauses.push(`category IN (${ph.join(",")})`);
    }
    if (place.conceptIds?.length) {
      const ph = place.conceptIds.map((cid) => {
        params.push(cid);
        return "$" + params.length;
      });
      subClauses.push(`concept_id IN (${ph.join(",")})`);
    }
    if (subClauses.length) clauses.push(`(${subClauses.join(" OR ")})`);
  }

  if (practiceOnly) {
    const pilotIds = Object.keys(PILOT_ENTRIES).filter((id) => isCameraPilotConcept(id));
    if (!pilotIds.length) return { prev: null, next: null, index: -1, total: 0 };
    const ph = pilotIds.map((cid) => {
      params.push(cid);
      return "$" + params.length;
    });
    clauses.push(`concept_id IN (${ph.join(",")})`);
  }

  const rows = await db.query(
    `SELECT concept_id AS id, english, filipino FROM concept_versions c
     WHERE ${clauses.join(" AND ")} ORDER BY english, concept_id`,
    params,
  );

  const index = rows.findIndex((r) => r.id === currentId);
  if (index < 0) return { prev: null, next: null, index: -1, total: rows.length };
  return {
    prev: index > 0 ? { id: rows[index - 1].id, english: rows[index - 1].english } : null,
    next: index + 1 < rows.length ? { id: rows[index + 1].id, english: rows[index + 1].english } : null,
    index,
    total: rows.length,
  };
}

/**
 * List concepts for /my-words and /play with strictly rechecked Expert Validated + active-permission clips.
 * Never promotes unreviewed clips, withdrawn media, or private lab assets into teaching activities.
 */
export async function listConceptsWithEligibleClips(
  db,
  { placeId = "", category = "", ids = null, preview = false } = {},
) {
  const clauses = ["displayed=1"];
  const params = [];

  if (Array.isArray(ids)) {
    const cleanIds = [...new Set(ids.filter((id) => typeof id === "string" && id.trim()))];
    if (cleanIds.length === 0) return [];
    const ph = cleanIds.map((id) => {
      params.push(id);
      return "$" + params.length;
    });
    clauses.push(`concept_id IN (${ph.join(",")})`);
  }

  if (category) {
    params.push(category);
    clauses.push(`category=$${params.length}`);
  }

  if (placeId) {
    const place = getPlaceById(placeId);
    if (!place) return [];
    const subClauses = [];
    if (place.categories?.length) {
      const ph = place.categories.map((cat) => {
        params.push(cat);
        return "$" + params.length;
      });
      subClauses.push(`category IN (${ph.join(",")})`);
    }
    if (place.conceptIds?.length) {
      const ph = place.conceptIds.map((cid) => {
        params.push(cid);
        return "$" + params.length;
      });
      subClauses.push(`concept_id IN (${ph.join(",")})`);
    }
    if (subClauses.length) clauses.push(`(${subClauses.join(" OR ")})`);
  }

  const rows = await db.query(
    `SELECT concept_id AS id, english, filipino, definition, category, summary
     FROM concept_versions WHERE ${clauses.join(" AND ")} ORDER BY english, concept_id`,
    params,
  );
  if (rows.length === 0) return [];

  // Recheck Expert Validated + active 3-purpose permissions (record, store, publish) on every access
  const idPh = rows.map((_, i) => "$" + (i + 1)).join(",");
  const clipRows = await db.query(
    `SELECT d.id, d.concept_id, v.region, v.context, p.display_name AS credit,
      COALESCE((SELECT r.decision FROM reviews r
        WHERE r.demo_id=d.id AND r.revision=v.revision
        ORDER BY r.created_at DESC, r.id DESC LIMIT 1),'Community Submitted') AS status,
      COALESCE((SELECT CASE WHEN r.decision='Expert Validated' AND EXISTS (
        SELECT 1 FROM user_roles u WHERE u.profile_id=r.reviewer AND u.role='expert'
      ) THEN 1 ELSE 0 END FROM reviews r
        WHERE r.demo_id=d.id AND r.revision=v.revision
        ORDER BY r.created_at DESC, r.id DESC LIMIT 1), 0) AS expert_approved
     ${visible} AND d.concept_id IN (${idPh}) ORDER BY d.id`,
    rows.map((r) => r.id),
  );

  const clipsByConcept = new Map();
  const allowFixturePlayback = preview || process.env.NODE_ENV !== "production";
  for (const clip of clipRows) {
    if (clip.status !== "Expert Validated" || Number(clip.expert_approved) !== 1) continue;
    const concept = rows.find((r) => r.id === clip.concept_id);
    const isFixture = concept?.summary === "Fixture";
    // In production, never serve simulated fixture videos as real teaching media
    if (isFixture && !allowFixturePlayback) continue;
    const list = clipsByConcept.get(clip.concept_id) ?? [];
    list.push({
      id: String(clip.id),
      region: String(clip.region || ""),
      context: String(clip.context || ""),
      credit: String(clip.credit || ""),
      status: String(clip.status || ""),
      hasActivePermissions: true,
      eligibleForTeaching: true,
      isSimulatedFixture: isFixture,
      playbackUrl:
        "/api/demonstrations/" +
        encodeURIComponent(clip.id) +
        "/playback" +
        (preview ? "?fixture=1" : ""),
    });
    clipsByConcept.set(clip.concept_id, list);
  }

  return rows.map((row) => ({
    id: String(row.id),
    english: String(row.english),
    filipino: String(row.filipino),
    definition: String(row.definition),
    category: String(row.category),
    placeId: getPlaceForConcept(row)?.id ?? null,
    eligibleClips: clipsByConcept.get(row.id) ?? [],
  }));
}
