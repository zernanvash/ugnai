import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "../lib/db.mjs";
import {
  buildEncyclopediaActivity,
  clearRecentWords,
  createEmptyMyWordsState,
  getDueReviewIds,
  getWordLearningStatus,
  isClipEligibleForIdentifySign,
  loadMyWordsState,
  pruneMissingConceptIds,
  recordActivityOutcome,
  recordViewedWord,
  saveMyWordsState,
  toggleSavedWord,
} from "../lib/encyclopedia.mjs";
import {
  adjacentInFilteredSet,
  listConceptsWithEligibleClips,
  placeCounts,
  search,
} from "../lib/dictionary.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");

function createFixtureDb(t) {
  const db = connect(null, ":memory:");
  t.after(() => db.close());
  db.script(fs.readFileSync(path.join(WEB_DIR, "db/001.sql"), "utf8"));
  db.script(fs.readFileSync(path.join(WEB_DIR, "db/demo.sql"), "utf8"));
  return db;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test("neighborhood place counts, concept identity across entry points, and adjacent next/prev navigation", async (t) => {
  const db = createFixtureDb(t);
  const counts = await placeCounts(db);
  assert.equal(counts.plasa, 9);
  assert.equal(counts.bahay, 12);
  assert.equal(counts.palengke, 5);
  assert.equal(counts.tindahan, 11);
  assert.equal(counts.paaralan, 12);
  assert.equal(counts.bakuran, 6);

  // Concept identity: search for "Kumusta" and Plasa place filter reach exact same concept ID "hello"
  const bySearch = await search(db, "Kumusta", "", "", 1, { compact: true });
  const byPlace = await search(db, "", "", "", 1, { place: "plasa", compact: true });
  assert.equal(bySearch[0].id, "hello");
  assert.ok(byPlace.some((r) => r.id === "hello"));

  // Adjacent navigation within a category (handles start boundary, middle, end boundary, single item, stale ID)
  const first = await adjacentInFilteredSet(db, "one", { category: "Counting to Three" });
  assert.equal(first.prev, null);
  assert.equal(first.next?.id, "three"); // Alphabetical by english: One, Three, Two
  assert.equal(first.total, 3);

  const last = await adjacentInFilteredSet(db, "two", { category: "Counting to Three" });
  assert.equal(last.prev?.id, "three");
  assert.equal(last.next, null);

  const single = await adjacentInFilteredSet(db, "hello", { q: "Kumusta" });
  assert.equal(single.prev, null);
  assert.equal(single.next, null);
  assert.equal(single.total, 1);

  const stale = await adjacentInFilteredSet(db, "deleted-word", { category: "Greetings" });
  assert.equal(stale.index, -1);
  assert.equal(stale.prev, null);
  assert.equal(stale.next, null);
});

test("My words store isolates guest and accounts, deduplicates recents, handles blocked storage and missing concepts", () => {
  const storage = createMemoryStorage();

  // Guest saves hello & views water -> hello
  let guest = loadMyWordsState(storage, "guest").state;
  guest = toggleSavedWord(guest, "hello", 1000);
  guest = recordViewedWord(guest, "water", 1100);
  guest = recordViewedWord(guest, "hello", 1200);
  guest = recordViewedWord(guest, "water", 1300); // deduped & moved to front
  saveMyWordsState(storage, "guest", guest);

  const reloadedGuest = loadMyWordsState(storage, "guest");
  assert.equal(reloadedGuest.storageAvailable, true);
  assert.deepEqual(Object.keys(reloadedGuest.state.saved), ["hello"]);
  assert.deepEqual(reloadedGuest.state.recent.map((r) => r.id), ["water", "hello"]);

  // Account switch: Account A sees clean state, never Guest's words
  const accA = loadMyWordsState(storage, "user:alice").state;
  assert.equal(Object.keys(accA.saved).length, 0);
  assert.equal(accA.recent.length, 0);
  saveMyWordsState(storage, "user:alice", toggleSavedWord(accA, "family", 2000));

  // Account B sees neither Guest nor Alice
  const accB = loadMyWordsState(storage, "user:bob").state;
  assert.equal(Object.keys(accB.saved).length, 0);

  // Blocked storage degrades gracefully without throwing
  const blockedStorage = {
    getItem() { throw new Error("SecurityError: storage disabled"); },
    setItem() { throw new Error("SecurityError: storage disabled"); },
  };
  const blockedLoad = loadMyWordsState(blockedStorage, "guest");
  assert.equal(blockedLoad.storageAvailable, false);
  assert.deepEqual(blockedLoad.state, createEmptyMyWordsState());
  const blockedSave = saveMyWordsState(blockedStorage, "guest", guest);
  assert.equal(blockedSave.saved, false);

  // Missing/deleted concepts pruned cleanly
  const pruned = pruneMissingConceptIds(reloadedGuest.state, new Set(["hello"]));
  assert.deepEqual(pruned.recent.map((r) => r.id), ["hello"]);

  // Clear recents preserves saved words
  const cleared = clearRecentWords(reloadedGuest.state);
  assert.equal(cleared.recent.length, 0);
  assert.equal(Boolean(cleared.saved.hello), true);
});

test("activity engine prevents ambiguous Light/Light collisions, handles small pools, and enforces retry idempotency", async (t) => {
  const db = createFixtureDb(t);

  // Tindahan contains both light-glow (Light / Liwanag) and light-weight (Light / Magaan)
  const tindahan = await listConceptsWithEligibleClips(db, { placeId: "tindahan", preview: true });
  const activity = buildEncyclopediaActivity(tindahan, { maxItems: 15 });
  assert.equal(activity.available, true);
  const enLabels = activity.matching.leftItems.map((i) => i.text.toLowerCase());
  assert.equal(new Set(enLabels).size, enLabels.length, "Matching pairs must have unique English labels");
  assert.ok(activity.excludedAmbiguousCount >= 1, "Duplicate 'Light' label should be excluded from same round");

  // Insufficient pool (< 2 concepts) returns available=false without inventing content
  const tooSmall = buildEncyclopediaActivity(tindahan.slice(0, 1));
  assert.equal(tooSmall.available, false);
  assert.match(tooSmall.reason, /At least 2 distinct words/);

  // Learning status & retry idempotency
  let state = createEmptyMyWordsState();
  state = recordViewedWord(state, "hello", 100);
  assert.equal(getWordLearningStatus(state, "hello", 20000).status, "viewed");
  state = toggleSavedWord(state, "hello", 200);
  assert.equal(getWordLearningStatus(state, "hello", 20000).status, "saved");

  // Miss 'thanks', recall 'hello'
  state = recordActivityOutcome(state, {
    attemptedIds: ["hello", "thanks"],
    missedIds: ["thanks"],
    roundKey: "plasa-round-1",
    day: 20000,
  });
  assert.equal(getWordLearningStatus(state, "hello", 20000).status, "recalled");
  assert.equal(getWordLearningStatus(state, "thanks", 20000).status, "due");
  assert.deepEqual(getDueReviewIds(state, 20000), ["thanks"]);

  // Retry missed 'thanks' -> now recalled, round completed
  state = recordActivityOutcome(state, {
    attemptedIds: ["thanks"],
    missedIds: [],
    roundKey: "plasa-round-1",
    day: 20000,
  });
  assert.equal(getWordLearningStatus(state, "thanks", 20000).status, "recalled");
  const recalledBefore = state.review.cards.thanks.recalledCount;

  // Repeating same completed roundKey is idempotent (no double-counting)
  state = recordActivityOutcome(state, {
    attemptedIds: ["thanks"],
    missedIds: [],
    roundKey: "plasa-round-1",
    day: 20000,
  });
  assert.equal(state.review.cards.thanks.recalledCount, recalledBefore);
});

test("identify-the-sign strictly requires Expert Validated + active permissions and excludes revoked clips on recheck", async (t) => {
  const db = createFixtureDb(t);

  // Initially clip-a on 'hello' is Expert Validated with active record/store/publish
  const plasaBefore = await listConceptsWithEligibleClips(db, { placeId: "plasa", preview: true });
  const helloBefore = plasaBefore.find((c) => c.id === "hello");
  assert.equal(helloBefore.eligibleClips.length, 1);
  assert.equal(helloBefore.eligibleClips[0].id, "a");
  assert.equal(isClipEligibleForIdentifySign(helloBefore.eligibleClips[0]), true);

  const actBefore = buildEncyclopediaActivity(plasaBefore, { maxItems: 4 });
  assert.equal(actBefore.identifySignCount, 1);
  assert.equal(actBefore.questions.find((q) => q.conceptId === "hello").type, "identify-sign");

  // Withdraw publish permission on clip-a -> recheck immediately excludes it and falls back to vocabulary-recall
  db.script("UPDATE permissions SET withdrawn_at='2026-12-24 00:00:00' WHERE media_id='clip-a' AND purpose='publish'");
  const plasaAfter = await listConceptsWithEligibleClips(db, { placeId: "plasa", preview: true });
  const helloAfter = plasaAfter.find((c) => c.id === "hello");
  assert.equal(helloAfter.eligibleClips.length, 0);

  const actAfter = buildEncyclopediaActivity(plasaAfter, { maxItems: 4 });
  assert.equal(actAfter.identifySignCount, 0);
  assert.equal(actAfter.questions.find((q) => q.conceptId === "hello").type, "vocabulary-recall");
});
