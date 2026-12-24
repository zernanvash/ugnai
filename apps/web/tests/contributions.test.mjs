import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../lib/db.mjs";
import {
  UnauthorizedError,
  ForbiddenError,
  createEntry,
  proposeConceptEdit,
  addDemonstration,
  proposeDemoEdit,
  getPrivatePreview,
  recordFidelityReview,
  recordLinguisticReview,
  resolvePublicRenditionPlayback,
  withdrawPermission,
  getRevisionHistory,
} from "../lib/contributions.mjs";

function localDb(t) {
  const db = connect(null, ":memory:");
  t.after(() => db.close());
  db.script(readFileSync("db/001.sql", "utf8"));
  db.script(readFileSync("db/002_contributions.sql", "utf8"));
  db.script(`
    INSERT INTO profiles VALUES
      ('contrib-1', 'Liza'),
      ('contrib-2', 'Marco'),
      ('mod-1', 'Moderator'),
      ('expert-1', 'Dr. Reyes');
    INSERT INTO user_roles VALUES
      ('mod-1', 'moderator'),
      ('expert-1', 'expert');
  `);
  return db;
}

test("direct entry creation, multiple regional demonstrations, and separate permissions", async (t) => {
  const db = localDb(t);

  // Anonymous creation is rejected
  await assert.rejects(
    createEntry(db, "", {
      id: "salamat-local",
      english: "Thank you",
      filipino: "Salamat",
      definition: "Expression of gratitude.",
      category: "Greetings",
    }),
    UnauthorizedError,
  );

  // Registered contributor creates entry directly (no voting or request queue)
  await createEntry(db, "contrib-1", {
    id: "salamat-local",
    english: "Thank you",
    filipino: "Salamat",
    definition: "Expression of gratitude.",
    category: "Greetings",
    tags: ["Conversation"],
  });

  // Two contributors add separate regional demonstrations with separate permissions
  await addDemonstration(db, "contrib-1", {
    demoId: "demo-ncr",
    conceptId: "salamat-local",
    sourceMediaId: "src-ncr-1",
    sourceKey: "private/src-ncr-1.mp4",
    renditionMediaId: "ren-ncr-1",
    renditionKey: "renditions/schoolboy-ncr-1.webm",
    renditionId: "rend-ncr-1",
    region: "Metro Manila",
    context: "Everyday gratitude",
    sourcePermissions: ["record", "store", "publish"], // no train permission!
    renditionPermissions: ["record", "store", "publish"],
  });

  await addDemonstration(db, "contrib-2", {
    demoId: "demo-cebu",
    conceptId: "salamat-local",
    sourceMediaId: "src-cebu-1",
    sourceKey: "private/src-cebu-1.mp4",
    renditionMediaId: "ren-cebu-1",
    renditionKey: "renditions/schoolboy-cebu-1.webm",
    renditionId: "rend-cebu-1",
    region: "Cebu",
    context: "Community greeting",
    sourcePermissions: ["record", "store", "publish", "train"],
    renditionPermissions: ["record", "store", "publish"],
  });

  // Public visibility never grants training permission automatically
  const ncrTrain = await db.query(
    "SELECT * FROM permissions WHERE media_id='src-ncr-1' AND purpose='train'",
  );
  assert.equal(ncrTrain.length, 0);

  // Pending fidelity rendition is NEVER publicly playable and NEVER falls back to raw source
  assert.equal(await resolvePublicRenditionPlayback(db, "demo-ncr"), null);
});

test("private preview authorization, fidelity vs linguistic review separation, and expert-only validation", async (t) => {
  const db = localDb(t);
  await createEntry(db, "contrib-1", {
    id: "hello-local",
    english: "Hello",
    filipino: "Kumusta",
    definition: "Greeting when meeting someone.",
    category: "Greetings",
  });
  await addDemonstration(db, "contrib-1", {
    demoId: "demo-hello-1",
    conceptId: "hello-local",
    sourceMediaId: "src-h1",
    sourceKey: "private/src-h1.mp4",
    renditionMediaId: "ren-h1",
    renditionKey: "renditions/schoolboy-h1.webm",
    renditionId: "rend-h1",
    region: "Davao",
    context: "Meeting a friend",
  });

  // Private preview: contributor and expert allowed; unrelated contributor denied
  const preview = await getPrivatePreview(db, "contrib-1", "rend-h1");
  assert.equal(preview.privateSourceKey, "private/src-h1.mp4");
  assert.equal(preview.publicPreviewKey, "renditions/schoolboy-h1.webm");

  await assert.rejects(getPrivatePreview(db, "contrib-2", "rend-h1"), ForbiddenError);
  await assert.rejects(getPrivatePreview(db, null, "rend-h1"), UnauthorizedError);

  // Failed fidelity keeps rendition withheld (no raw fallback)
  await recordFidelityReview(db, "mod-1", "rend-h1", {
    reviewId: "fid-fail-1",
    outcome: "failed",
    notes: "Thumb occlusion at 0:01.2",
  });
  assert.equal(await resolvePublicRenditionPlayback(db, "demo-hello-1"), null);

  // Passing fidelity enables public playback of the animated rendition (still Community Submitted linguistically)
  await recordFidelityReview(db, "mod-1", "rend-h1", {
    reviewId: "fid-pass-1",
    outcome: "passed",
    notes: "Re-rendered cleanly",
  });
  assert.equal(
    await resolvePublicRenditionPlayback(db, "demo-hello-1"),
    "renditions/schoolboy-h1.webm",
  );

  // Only qualified FSL experts can grant Expert Validated (moderator & contributor rejected)
  await assert.rejects(
    recordLinguisticReview(db, "contrib-1", {
      reviewId: "rev-bad-1",
      targetType: "demo",
      targetId: "demo-hello-1",
      revision: 1,
      decision: "Expert Validated",
      feedback: "Self-approval attempt",
    }),
    ForbiddenError,
  );
  await assert.rejects(
    recordLinguisticReview(db, "mod-1", {
      reviewId: "rev-bad-2",
      targetType: "demo",
      targetId: "demo-hello-1",
      revision: 1,
      decision: "Expert Validated",
      feedback: "Moderator cannot grant linguistic validation",
    }),
    ForbiddenError,
  );

  // Qualified expert grants Expert Validated
  await recordLinguisticReview(db, "expert-1", {
    reviewId: "rev-ok-1",
    targetType: "demo",
    targetId: "demo-hello-1",
    revision: 1,
    decision: "Expert Validated",
    feedback: "Accurate regional variant",
  });
});

test("edits preserve last verified revision and consent withdrawal blocks dependent playback", async (t) => {
  const db = localDb(t);
  await createEntry(db, "contrib-1", {
    id: "tubig-local",
    english: "Water",
    filipino: "Tubig",
    definition: "Liquid for drinking.",
    category: "Everyday",
  });
  await addDemonstration(db, "contrib-1", {
    demoId: "demo-tubig",
    conceptId: "tubig-local",
    sourceMediaId: "src-t1",
    sourceKey: "private/src-t1.mp4",
    renditionMediaId: "ren-t1",
    renditionKey: "renditions/schoolboy-t1.webm",
    renditionId: "rend-t1",
    region: "Iloilo",
    context: "Everyday use",
    sourcePermissions: ["record", "store", "publish", "train"],
    renditionPermissions: ["record", "store", "publish"],
  });
  await recordFidelityReview(db, "mod-1", "rend-t1", {
    reviewId: "fid-t1",
    outcome: "passed",
    notes: "Clear hands",
  });
  await recordLinguisticReview(db, "expert-1", {
    reviewId: "rev-t1",
    targetType: "demo",
    targetId: "demo-tubig",
    revision: 1,
    decision: "Expert Validated",
    feedback: "Verified",
  });

  // Propose concept & demo revision 2 — revision 1 stays displayed and playable!
  await proposeConceptEdit(db, "contrib-2", "tubig-local", {
    english: "Water",
    filipino: "Tubig",
    definition: "Clear liquid used for drinking and washing.",
    category: "Everyday",
    summary: "Expanded definition",
  });
  await proposeDemoEdit(db, "contrib-1", "demo-tubig", {
    sourceMediaId: "src-t2",
    sourceKey: "private/src-t2.mp4",
    renditionMediaId: "ren-t2",
    renditionKey: "renditions/schoolboy-t2.webm",
    renditionId: "rend-t2",
    region: "Iloilo",
    context: "Updated slower demonstration",
    summary: "Clearer handshape",
  });

  // Revision 1 remains publicly playable while revision 2 is pending
  assert.equal(
    await resolvePublicRenditionPlayback(db, "demo-tubig"),
    "renditions/schoolboy-t1.webm",
  );
  const history = await getRevisionHistory(db, "demo", "demo-tubig");
  assert.equal(history.length, 2);
  assert.equal(history[0].displayed, 1);
  assert.equal(history[0].linguistic_status, "Expert Validated");
  assert.equal(history[1].displayed, 0);
  assert.equal(history[1].linguistic_status, "Community Submitted");

  // Withdrawing ONLY training permission leaves authorized dictionary publication intact
  await withdrawPermission(db, "contrib-1", "src-t1", "train");
  assert.equal(
    await resolvePublicRenditionPlayback(db, "demo-tubig"),
    "renditions/schoolboy-t1.webm",
  );

  // Unrelated user cannot withdraw another contributor's consent
  await assert.rejects(
    withdrawPermission(db, "contrib-2", "src-t1", "publish"),
    ForbiddenError,
  );

  // Contributor withdraws publish permission on source -> dependent public rendition is immediately blocked!
  await withdrawPermission(db, "contrib-1", "src-t1", "publish");
  assert.equal(await resolvePublicRenditionPlayback(db, "demo-tubig"), null);
});
