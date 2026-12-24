/**
 * Local contribution, permission, revision history, and dual-review governance module.
 * Enforces docs/governance.md and docs/avatars.md rules locally without touching hosted DB.
 */

export class UnauthorizedError extends Error {
  constructor(msg = "Authentication required") {
    super(msg);
    this.name = "UnauthorizedError";
    this.status = 401;
  }
}

export class ForbiddenError extends Error {
  constructor(msg = "Permission denied") {
    super(msg);
    this.name = "ForbiddenError";
    this.status = 403;
  }
}

async function requireProfile(db, actorId) {
  if (!actorId || typeof actorId !== "string") throw new UnauthorizedError();
  const [row] = await db.query("SELECT id FROM profiles WHERE id=$1", [actorId]);
  if (!row) throw new UnauthorizedError("Unknown account");
  return row.id;
}

async function getRoles(db, actorId) {
  const rows = await db.query("SELECT role FROM user_roles WHERE profile_id=$1", [actorId]);
  return new Set(rows.map((r) => r.role));
}

async function grantPermissions(db, mediaId, grantor, purposes, terms = "Local pilot terms") {
  const allowed = new Set(["record", "store", "publish", "train", "export"]);
  for (const purpose of new Set(purposes)) {
    if (!allowed.has(purpose)) throw new Error(`Invalid permission purpose: ${purpose}`);
    await db.query(
      "INSERT INTO permissions(media_id,purpose,grantor,terms,granted_at) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP)",
      [mediaId, purpose, grantor, terms],
    );
  }
}

async function hasActivePurposes(db, mediaId, requiredPurposes) {
  const rows = await db.query(
    `SELECT DISTINCT purpose FROM permissions
     WHERE media_id=$1 AND withdrawn_at IS NULL`,
    [mediaId],
  );
  const active = new Set(rows.map((r) => r.purpose));
  return requiredPurposes.every((p) => active.has(p));
}

/** Direct concept creation by any registered contributor (no voting or word-request queue). */
export async function createEntry(
  db,
  actorId,
  { id, english, filipino, definition, category, tags = [], summary = "Initial entry" },
) {
  await requireProfile(db, actorId);
  await db.query("INSERT INTO concepts(id) VALUES ($1)", [id]);
  await db.query(
    `INSERT INTO concept_versions(concept_id,revision,english,filipino,definition,category,editor,summary,displayed)
     VALUES ($1,1,$2,$3,$4,$5,$6,$7,1)`,
    [id, english, filipino, definition, category, actorId, summary],
  );
  for (const tag of new Set(tags)) {
    await db.query("INSERT INTO tags(concept_id,revision,tag) VALUES ($1,1,$2)", [id, tag]);
  }
  return { id, revision: 1 };
}

/** Propose an edit to a concept while preserving the last displayed/verified revision. */
export async function proposeConceptEdit(
  db,
  actorId,
  conceptId,
  { english, filipino, definition, category, tags = [], summary },
) {
  await requireProfile(db, actorId);
  const [maxRow] = await db.query(
    "SELECT COALESCE(MAX(revision), 0) AS rev FROM concept_versions WHERE concept_id=$1",
    [conceptId],
  );
  const nextRev = Number(maxRow.rev) + 1;
  await db.query(
    `INSERT INTO concept_versions(concept_id,revision,english,filipino,definition,category,editor,summary,displayed)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0)`,
    [conceptId, nextRev, english, filipino, definition, category, actorId, summary],
  );
  for (const tag of new Set(tags)) {
    await db.query("INSERT INTO tags(concept_id,revision,tag) VALUES ($1,$2,$3)", [
      conceptId,
      nextRev,
      tag,
    ]);
  }
  return { conceptId, revision: nextRev, displayed: 0 };
}

/** Add a regional demonstration with separate source & rendition permissions (starts pending fidelity). */
export async function addDemonstration(
  db,
  actorId,
  {
    demoId,
    conceptId,
    sourceMediaId,
    sourceKey,
    renditionMediaId,
    renditionKey,
    renditionId,
    presenterId = "schoolboy",
    rigVersion = "mixamo-65-v1",
    region,
    context,
    summary = "Initial demonstration",
    sourcePermissions = ["record", "store", "publish"],
    renditionPermissions = ["record", "store", "publish"],
  },
) {
  await requireProfile(db, actorId);
  await db.query("INSERT INTO media(id,object_key) VALUES ($1,$2)", [sourceMediaId, sourceKey]);
  await db.query("INSERT INTO media(id,object_key) VALUES ($1,$2)", [
    renditionMediaId,
    renditionKey,
  ]);
  await grantPermissions(db, sourceMediaId, actorId, sourcePermissions);
  await grantPermissions(db, renditionMediaId, actorId, renditionPermissions);

  await db.query("INSERT INTO demonstrations(id,concept_id,contributor) VALUES ($1,$2,$3)", [
    demoId,
    conceptId,
    actorId,
  ]);
  await db.query(
    `INSERT INTO demo_versions(demo_id,revision,media_id,region,context,editor,summary,displayed)
     VALUES ($1,1,$2,$3,$4,$5,$6,1)`,
    [demoId, renditionMediaId, region, context, actorId, summary],
  );
  await db.query(
    `INSERT INTO renditions(id,demo_id,revision,presenter_id,rig_version,source_media_id,rendition_media_id,fidelity_status)
     VALUES ($1,$2,1,$3,$4,$5,$6,'pending')`,
    [renditionId, demoId, presenterId, rigVersion, sourceMediaId, renditionMediaId],
  );
  return { demoId, revision: 1, renditionId, fidelity_status: "pending" };
}

/** Propose a new revision for an existing demonstration without displacing the displayed revision. */
export async function proposeDemoEdit(
  db,
  actorId,
  demoId,
  {
    sourceMediaId,
    sourceKey,
    renditionMediaId,
    renditionKey,
    renditionId,
    presenterId = "schoolboy",
    rigVersion = "mixamo-65-v1",
    region,
    context,
    summary,
    sourcePermissions = ["record", "store", "publish"],
    renditionPermissions = ["record", "store", "publish"],
  },
) {
  await requireProfile(db, actorId);
  const [maxRow] = await db.query(
    "SELECT COALESCE(MAX(revision), 0) AS rev FROM demo_versions WHERE demo_id=$1",
    [demoId],
  );
  const nextRev = Number(maxRow.rev) + 1;
  await db.query("INSERT INTO media(id,object_key) VALUES ($1,$2)", [sourceMediaId, sourceKey]);
  await db.query("INSERT INTO media(id,object_key) VALUES ($1,$2)", [
    renditionMediaId,
    renditionKey,
  ]);
  await grantPermissions(db, sourceMediaId, actorId, sourcePermissions);
  await grantPermissions(db, renditionMediaId, actorId, renditionPermissions);

  await db.query(
    `INSERT INTO demo_versions(demo_id,revision,media_id,region,context,editor,summary,displayed)
     VALUES ($1,$2,$3,$4,$5,$6,$7,0)`,
    [demoId, nextRev, renditionMediaId, region, context, actorId, summary],
  );
  await db.query(
    `INSERT INTO renditions(id,demo_id,revision,presenter_id,rig_version,source_media_id,rendition_media_id,fidelity_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'pending')`,
    [renditionId, demoId, nextRev, presenterId, rigVersion, sourceMediaId, renditionMediaId],
  );
  return { demoId, revision: nextRev, renditionId, displayed: 0 };
}

/** Private synchronized comparison preview — restricted strictly to contributor or authorized reviewers. */
export async function getPrivatePreview(db, actorId, renditionId) {
  await requireProfile(db, actorId);
  const [row] = await db.query(
    `SELECT r.id, r.demo_id, r.revision, r.presenter_id, r.rig_version, r.fidelity_status,
            r.source_media_id, r.rendition_media_id,
            d.contributor, sm.object_key AS source_key, rm.object_key AS rendition_key
     FROM renditions r
     JOIN demonstrations d ON d.id = r.demo_id
     JOIN media sm ON sm.id = r.source_media_id
     JOIN media rm ON rm.id = r.rendition_media_id
     WHERE r.id = $1`,
    [renditionId],
  );
  if (!row) return null;

  const roles = await getRoles(db, actorId);
  const authorized =
    row.contributor === actorId ||
    roles.has("expert") ||
    roles.has("moderator") ||
    roles.has("admin");
  if (!authorized) {
    throw new ForbiddenError("Private comparison is restricted to contributor and authorized reviewers");
  }

  // Respect record/store withdrawal even for private previews
  const sourceStored = await hasActivePurposes(db, row.source_media_id, ["record", "store"]);
  if (!sourceStored) return null;

  return {
    renditionId: row.id,
    demoId: row.demo_id,
    revision: row.revision,
    presenterId: row.presenter_id,
    fidelityStatus: row.fidelity_status,
    privateSourceKey: row.source_key,
    publicPreviewKey: row.rendition_key,
  };
}

/** Record technical fidelity review (kept strictly separate from linguistic review). */
export async function recordFidelityReview(db, reviewerId, renditionId, { reviewId, outcome, notes }) {
  await requireProfile(db, reviewerId);
  const roles = await getRoles(db, reviewerId);
  if (!roles.has("expert") && !roles.has("moderator") && !roles.has("admin")) {
    throw new ForbiddenError("Only authorized reviewers can record rendition fidelity decisions");
  }
  await db.query(
    "INSERT INTO fidelity_reviews(id,rendition_id,reviewer,outcome,notes) VALUES ($1,$2,$3,$4,$5)",
    [reviewId, renditionId, reviewerId, outcome, notes],
  );
  await db.query("UPDATE renditions SET fidelity_status=$1 WHERE id=$2", [outcome, renditionId]);
  return { renditionId, outcome };
}

/** Record linguistic review — ONLY qualified FSL experts may grant 'Expert Validated'. */
export async function recordLinguisticReview(
  db,
  reviewerId,
  { reviewId, targetType, targetId, revision, decision, feedback, promote = false },
) {
  await requireProfile(db, reviewerId);
  const roles = await getRoles(db, reviewerId);
  if (decision === "Expert Validated" && !roles.has("expert")) {
    throw new ForbiddenError("Only qualified FSL experts can grant Expert Validated status");
  }
  if (!roles.has("expert") && !roles.has("moderator") && !roles.has("admin")) {
    throw new ForbiddenError("Reviewer role required");
  }

  if (targetType === "demo") {
    await db.query(
      "INSERT INTO reviews(id,demo_id,revision,reviewer,decision,feedback) VALUES ($1,$2,$3,$4,$5,$6)",
      [reviewId, targetId, revision, reviewerId, decision, feedback],
    );
    if (promote) {
      await db.query("UPDATE demo_versions SET displayed=0 WHERE demo_id=$1", [targetId]);
      await db.query(
        "UPDATE demo_versions SET displayed=1 WHERE demo_id=$1 AND revision=$2",
        [targetId, revision],
      );
    }
  } else {
    await db.query(
      "INSERT INTO reviews(id,concept_id,revision,reviewer,decision,feedback) VALUES ($1,$2,$3,$4,$5,$6)",
      [reviewId, targetId, revision, reviewerId, decision, feedback],
    );
    if (promote) {
      await db.query("UPDATE concept_versions SET displayed=0 WHERE concept_id=$1", [targetId]);
      await db.query(
        "UPDATE concept_versions SET displayed=1 WHERE concept_id=$1 AND revision=$2",
        [targetId, revision],
      );
    }
  }
  return { reviewId, decision, promoted: promote };
}

/**
 * Public rendition playback gate.
 * Returns ONLY an eligible animated rendition that passed fidelity review and has active
 * record+store+publish permissions on BOTH source and rendition. NEVER falls back to raw source.
 */
export async function resolvePublicRenditionPlayback(db, demoId, presenterId = "schoolboy") {
  const [row] = await db.query(
    `SELECT r.source_media_id, r.rendition_media_id, r.fidelity_status, rm.object_key AS rendition_key
     FROM demo_versions v
     JOIN renditions r ON r.demo_id = v.demo_id AND r.revision = v.revision
     JOIN media rm ON rm.id = r.rendition_media_id
     WHERE v.demo_id = $1 AND v.displayed = 1 AND r.presenter_id = $2`,
    [demoId, presenterId],
  );
  if (!row || row.fidelity_status !== "passed") return null;

  const sourceOk = await hasActivePurposes(db, row.source_media_id, [
    "record",
    "store",
    "publish",
  ]);
  const renditionOk = await hasActivePurposes(db, row.rendition_media_id, [
    "record",
    "store",
    "publish",
  ]);
  if (!sourceOk || !renditionOk) return null;

  return row.rendition_key;
}

/** Withdraw a specific consent purpose (only grantor or admin). */
export async function withdrawPermission(db, actorId, mediaId, purpose) {
  await requireProfile(db, actorId);
  const roles = await getRoles(db, actorId);
  const rows = await db.query(
    "SELECT grantor FROM permissions WHERE media_id=$1 AND purpose=$2 AND withdrawn_at IS NULL",
    [mediaId, purpose],
  );
  if (rows.length === 0) return { withdrawn: 0 };
  if (rows[0].grantor !== actorId && !roles.has("admin")) {
    throw new ForbiddenError("Only the permission grantor or an admin can withdraw consent");
  }
  await db.query(
    "UPDATE permissions SET withdrawn_at=CURRENT_TIMESTAMP WHERE media_id=$1 AND purpose=$2 AND withdrawn_at IS NULL",
    [mediaId, purpose],
  );
  return { withdrawn: rows.length };
}

/** Read full revision history for comparison or non-destructive restoration. */
export async function getRevisionHistory(db, targetType, targetId) {
  if (targetType === "demo") {
    return db.query(
      `SELECT v.revision, v.region, v.context, v.editor, v.summary, v.displayed,
              COALESCE((SELECT decision FROM reviews r WHERE r.demo_id=v.demo_id AND r.revision=v.revision
                ORDER BY r.created_at DESC, r.id DESC LIMIT 1), 'Community Submitted') AS linguistic_status,
              (SELECT fidelity_status FROM renditions rd WHERE rd.demo_id=v.demo_id AND rd.revision=v.revision LIMIT 1) AS fidelity_status
       FROM demo_versions v WHERE v.demo_id=$1 ORDER BY v.revision ASC`,
      [targetId],
    );
  }
  return db.query(
    `SELECT c.revision, c.english, c.filipino, c.definition, c.category, c.editor, c.summary, c.displayed,
            COALESCE((SELECT decision FROM reviews r WHERE r.concept_id=c.concept_id AND r.revision=c.revision
              ORDER BY r.created_at DESC, r.id DESC LIMIT 1), 'Community Submitted') AS linguistic_status
     FROM concept_versions c WHERE c.concept_id=$1 ORDER BY c.revision ASC`,
    [targetId],
  );
}
