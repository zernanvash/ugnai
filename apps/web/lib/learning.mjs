import { createHash } from "node:crypto";
import { finishRound, withUnitStreak } from "./practice.mjs";
import { detail } from "./dictionary.mjs";

export const BEGINNER_LESSON_ID = "everyday-greetings";

export const unitTitles = [
  "Everyday Life", "Alphabet and Fingerspelling", "Numbers and Time",
  "Family and Relationships", "Colors and Objects", "Food and Drinks",
  "Emotions and Expressions", "Everyday Conversations",
];

export const lessons = [
  { unit: 1, id: BEGINNER_LESSON_ID, title: "Everyday Greetings", filipinoTitle: "Mga Pagbati", ids: ["hello", "thanks", "morning"] },
  { unit: 1, id: "people", title: "People Around Us", filipinoTitle: "Mga Tao sa Paligid", ids: ["family", "friend", "teacher"] },
  { unit: 1, id: "daily-needs", title: "Daily Needs", filipinoTitle: "Pang-araw-araw na Pangangailangan", ids: ["water", "food", "home"] },
  { unit: 2, id: "alphabet", title: "Alphabet Basics", filipinoTitle: "Ang Alpabeto", ids: ["letter", "vowel", "consonant"] },
  { unit: 2, id: "names", title: "Names and Spelling", filipinoTitle: "Mga Pangalan at Baybay", ids: ["name", "surname", "nickname"] },
  { unit: 3, id: "counting", title: "Counting to Three", filipinoTitle: "Pagbilang Hanggang Tatlo", ids: ["one", "two", "three"] },
  { unit: 3, id: "time", title: "Parts of the Day", filipinoTitle: "Mga Bahagi ng Araw", ids: ["noon", "afternoon", "night"] },
  { unit: 4, id: "relatives", title: "Relatives", filipinoTitle: "Mga Kamag-anak", ids: ["mother", "father", "sibling"] },
  { unit: 4, id: "connections", title: "Social Connections", filipinoTitle: "Mga Kakilala", ids: ["neighbor", "classmate", "teammate"] },
  { unit: 5, id: "colors", title: "Primary Colors", filipinoTitle: "Mga Pangunahing Kulay", ids: ["red", "blue", "yellow"] },
  { unit: 5, id: "supplies", title: "School Supplies", filipinoTitle: "Mga Gamit sa Paaralan", ids: ["pencil", "paper", "book"] },
  { unit: 6, id: "meals", title: "Meals", filipinoTitle: "Mga Kainan", ids: ["breakfast", "lunch", "dinner"] },
  { unit: 6, id: "drinks", title: "Drinks", filipinoTitle: "Mga Inumin", ids: ["milk", "coffee", "tea"] },
  { unit: 7, id: "feelings", title: "Feelings", filipinoTitle: "Mga Damdamin", ids: ["happy", "sad", "angry"] },
  { unit: 7, id: "states", title: "Physical States", filipinoTitle: "Mga Kalagayan ng Katawan", ids: ["hungry", "thirsty", "sleepy"] },
  { unit: 8, id: "questions", title: "Asking Questions", filipinoTitle: "Pagtatanong", ids: ["who", "where", "when"] },
  { unit: 8, id: "courtesy", title: "Courtesy", filipinoTitle: "Paggalang", ids: ["sorry", "you-are-welcome", "goodbye"] },
];

const USAGE_NOTES = {
  family: "Introduce the people you consider part of your family.",
  friend: "Introduce someone you spend time with and trust.",
  teacher: "Talk about the person who guides your class.",
  water: "Ask for a drink after a walk.",
  food: "Talk about what you would like to eat.",
  home: "Tell a friend where you are going after school.",
  hello:
    "Used when greeting a friend, classmate, or new acquaintance. Different regions and contexts may use slightly different variations.",
  thanks:
    "Used to express gratitude in everyday conversation, after receiving help, or when closing a polite exchange.",
  morning:
    "Used to greet someone early in the day, commonly at home, school, or work.",
};

const VALID_PHASES = new Set(["overview", "explore", "quiz", "review", "complete"]);

/**
 * Determine whether a demonstration clip is strictly eligible for scored teaching content:
 *  - Active record/store/publish permissions (already enforced by dictionary.detail())
 *  - Linguistic review decision MUST be 'Expert Validated'
 * Unreviewed ('Community Submitted', 'Under Review') or 'Needs Correction'/'Rejected' clips
 * are NEVER promoted into scored sign-to-meaning questions.
 */
export function isClipEligibleForTeaching(clip) {
  return Boolean(clip && clip.id && clip.status === "Expert Validated");
}

/** Only the displayed revision can qualify. A fixture never counts as real approval. */
export async function lessonInventory(db, { allowFixtures = false } = {}) {
  const rows = await db.query(`
    SELECT c.concept_id AS id, c.summary, c.english, c.filipino,
      (SELECT CASE WHEN r.decision='Expert Validated' AND EXISTS (
        SELECT 1 FROM user_roles u WHERE u.profile_id=r.reviewer AND u.role='expert'
      ) THEN 1 ELSE 0 END FROM reviews r
       WHERE r.concept_id=c.concept_id AND r.revision=c.revision
       ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS approved
    FROM concept_versions c WHERE c.displayed=1
      AND c.concept_id IN (${lessons.flatMap(l => l.ids).map((_, i) => "$" + (i + 1)).join(",")})
  `, lessons.flatMap(l => l.ids));
  return lessons.map(({ unit, id, title, filipinoTitle, ids }, i) => {
    const entries = ids.map(key => rows.find(r => r.id === key));
    const fixtureMode = allowFixtures && entries.every(r => r?.summary === "Fixture");
    const approved = entries.every(r => r && r.summary !== "Fixture" && Number(r.approved) === 1);
    const distinct = ["english", "filipino"].every(field =>
      new Set(entries.map(r => r?.[field]?.trim().toLowerCase())).size === ids.length);
    return { unit, unitTitle: unitTitles[unit - 1], id, title, filipinoTitle,
      level: `Lesson ${i - lessons.findIndex(l => l.unit === unit) + 1}`,
      fixtureMode, available: distinct && (fixtureMode || approved) };
  });
}

export async function buildBeginnerLesson(db, lessonId = BEGINNER_LESSON_ID,
  inventory = []) {
  const catalog = inventory.length ? inventory : await lessonInventory(db, { allowFixtures: process.env.NODE_ENV !== "production" });
  const info = catalog.find(l => l.id === lessonId);
  if (!info) throw new RangeError("Unknown lesson");
  const unavailable = { ...info, available: false, concepts: [], questions: [],
    contentGaps: ["This lesson needs a complete set of reviewed concepts."] };
  if (!info.available) return unavailable;
  const concepts = [];
  for (const id of lessons.find(l => l.id === lessonId).ids) {
    const entry = await detail(db, id);
    if (!entry) return unavailable;

    // Filter strictly to Expert Validated demonstrations with active publication permissions
    // Normalize into plain objects (node:sqlite returns null-prototype rows rejected by RSC)
    // The current playback route serves sample media only. Never use it as real instruction.
    const eligibleClips = (info.fixtureMode ? entry.clips : [])
      .filter(isClipEligibleForTeaching)
      .map((c) => ({
        id: String(c.id),
        region: String(c.region || ""),
        context: String(c.context || ""),
        credit: String(c.credit || ""),
        status: String(c.status || ""),
      }));
    const excludedClipCount = Math.max(0, (entry.clips || []).length - eligibleClips.length);

    concepts.push({
      id: entry.id,
      english: entry.english,
      filipino: entry.filipino,
      definition: entry.definition,
      category: entry.category,
      usageContext: info.notes?.[concepts.length] || USAGE_NOTES[entry.id] || entry.definition,
      eligibleClips,
      excludedClipCount,
    });
  }

  const questions = buildLessonQuestions(concepts, [], info.unit > 1);
  const contentGaps = [];
  const conceptsWithoutClips = concepts.filter((c) => c.eligibleClips.length === 0);
  if (conceptsWithoutClips.length > 0) {
    contentGaps.push(
      `Validated demonstrations are not yet available for: ${conceptsWithoutClips
        .map((c) => `${c.english} (${c.filipino})`)
        .join(", ")}. Those quiz items run as text-only vocabulary recall checks.`,
    );
  }
  if (info.fixtureMode) {
    contentGaps.push(
      "Local development fixture data is active (simulated review labels and placeholder clips). Replace with Deaf-community-validated FSL recordings before public release.",
    );
  }

  return {
    ...info,
    concepts,
    questions,
    contentGaps,
  };
}

/**
 * Build unambiguous, review-respecting quiz questions for the lesson:
 *  - If a concept has an eligible 'Expert Validated' clip -> 'sign-to-meaning' question with replayable video
 *  - Otherwise -> clearly labeled 'vocabulary-recall' question (text-only vocabulary recall)
 */
export function buildLessonQuestions(concepts, distractorPool = [], bilingual = false) {
  const pool = [...concepts];
  for (const row of distractorPool) {
    if (!pool.some((p) => p.id === row.id)) {
      pool.push(row);
    }
  }

  return concepts.map((concept, idx) => {
    const primaryClip = concept.eligibleClips[0] || null;
    const questionKind = primaryClip ? "sign-to-meaning"
      : bilingual && idx === 1 ? "english-to-filipino"
      : bilingual && idx === 2 ? "filipino-to-english"
      : "vocabulary-recall";

    // Choose 2 unambiguous distractors with distinct English & Filipino labels
    const distractors = pool
      .filter(
        (p) =>
          p.id !== concept.id &&
          p.english.toLowerCase() !== concept.english.toLowerCase() &&
          p.filipino.toLowerCase() !== concept.filipino.toLowerCase(),
      )
      .slice(0, 2);

    const rawOptions = [
      {
        id: concept.id,
        english: concept.english,
        filipino: concept.filipino,
      },
      ...distractors.map((d) => ({
        id: d.id,
        english: d.english,
        filipino: d.filipino,
      })),
    ];

    // Deterministic rotation by index so the correct answer is not always option A
    const rot = idx % rawOptions.length;
    const options = [...rawOptions.slice(rot), ...rawOptions.slice(0, rot)];

    const prompt = questionKind === "english-to-filipino" ? concept.english
      : questionKind === "filipino-to-english" ? concept.filipino
      : primaryClip
      ? "Watch the demonstration and choose the matching meaning."
      : `Which word or phrase matches this meaning? “${concept.definition}”`;

    const explanation = primaryClip
      ? `${concept.english} (${concept.filipino}) means “${concept.definition}” Context: ${primaryClip.context} (${primaryClip.region}).`
      : `${concept.english} (${concept.filipino}) — ${concept.definition}${concept.usageContext === concept.definition ? "" : " " + concept.usageContext}`;

    return {
      id: `q-${concept.id}`,
      conceptId: concept.id,
      questionKind,
      prompt,
      clip: primaryClip,
      options,
      correctOptionId: concept.id,
      explanation,
    };
  });
}

function parseIdArray(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.filter((v) => typeof v === "string" && v.trim().length > 0 && v.length <= 64))];
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parseIdArray(parsed);
    } catch {
      return [];
    }
  }
  return [];
}

/** Read a signed-in learner's saved progress for a lesson (scoped strictly to learnerId). */
export async function getLearnerProgress(db, learnerId, lessonId = BEGINNER_LESSON_ID) {
  const records = await getUnitProgress(db, learnerId);
  return records.find(r => r.lessonId === lessonId) ?? null;
}

export async function getUnitProgress(db, learnerId) {
  const rows = await db.query(
    `SELECT lesson_id, phase, current_step, explored_concept_ids, missed_concept_ids,
            best_score, total_questions, completions_count, completed_at, practice_json, updated_at
     FROM learner_progress
     WHERE learner_id=$1`,
    [learnerId],
  );
  return rows.map(progressRecord);
}

function progressRecord(row) {
  return {
    lessonId: row.lesson_id,
    phase: VALID_PHASES.has(row.phase) ? row.phase : "overview",
    currentStep: Math.max(0, Number(row.current_step) || 0),
    exploredConceptIds: parseIdArray(row.explored_concept_ids),
    missedConceptIds: parseIdArray(row.missed_concept_ids),
    bestScore: Math.max(0, Number(row.best_score) || 0),
    totalQuestions: Math.max(0, Number(row.total_questions) || 0),
    completionsCount: Math.max(0, Number(row.completions_count) || 0),
    practice: row.practice_json ? JSON.parse(row.practice_json) : null,
    completedAt: row.completed_at || null,
    updatedAt: row.updated_at || null,
  };
}

export function progressTag(learnerId, lessonId, progress) {
  const key = JSON.stringify([learnerId, lessonId, progress?.updatedAt]);
  return '"' + createHash("sha256").update(key).digest("hex") + '"';
}

/**
 * Persist learner progress idempotently for a signed-in learner.
 * Retrying or reviewing a completed lesson NEVER double-counts completions_count (capped at 1).
 */
export async function saveLearnerProgress(db, learnerId, payload, expectedTag = "") {
  const lessonId =
    typeof payload?.lessonId === "string" && payload.lessonId.trim()
      ? payload.lessonId.trim().slice(0, 64)
      : BEGINNER_LESSON_ID;
  const lesson = lessons.find(l => l.id === lessonId);
  if (!lesson) throw new RangeError("Unknown lesson");
  const phase = VALID_PHASES.has(payload?.phase) ? payload.phase : "overview";
  const currentStep = Math.max(0, Math.min(20, Math.floor(Number(payload?.currentStep) || 0)));
  const exploredConceptIds = parseIdArray(payload?.exploredConceptIds);
  const missedConceptIds = parseIdArray(payload?.missedConceptIds);
  const incomingScore = Math.max(0, Math.min(20, Math.floor(Number(payload?.score) || 0)));
  const totalQuestions = Math.max(0, Math.min(20, Math.floor(Number(payload?.totalQuestions) || 0)));
  const markCompleted = Boolean(payload?.completed);

  const records = await getUnitProgress(db, learnerId);
  const existing = records.find(r => r.lessonId === lessonId);
  if (expectedTag && expectedTag !== progressTag(learnerId, lessonId, existing)) return null;
  const attempted = parseIdArray(payload?.attemptedIds);
  if ([...attempted, ...exploredConceptIds, ...missedConceptIds].some(id => !lesson.ids.includes(id))) {
    throw new RangeError("Concept does not belong to this lesson");
  }
  if (currentStep >= lesson.ids.length || totalQuestions > lesson.ids.length || incomingScore > totalQuestions) {
    throw new RangeError("Invalid progress");
  }
  const practice = markCompleted && attempted.length
    ? finishRound(withUnitStreak(existing?.practice, records), attempted, missedConceptIds)
    : existing?.practice;
  const mergedExplored = [...new Set([...(existing?.exploredConceptIds || []), ...exploredConceptIds])];
  const bestScore = Math.max(existing?.bestScore || 0, incomingScore);
  const finalTotal = Math.max(existing?.totalQuestions || 0, totalQuestions);

  // Idempotent completion: retries and reviews never double-count completion!
  const alreadyCompleted = Boolean(existing?.completedAt || (existing?.completionsCount || 0) >= 1);
  const completionsCount = alreadyCompleted || markCompleted ? 1 : 0;
  const completedAt = existing?.completedAt || (markCompleted ? new Date().toISOString() : null);
  const previousTime = Date.parse(existing?.updatedAt) || 0;
  const updatedAt = new Date(Math.max(Date.now(), previousTime + 1)).toISOString();

  const [saved] = await db.query(
    `INSERT INTO learner_progress (
       learner_id, lesson_id, phase, current_step, explored_concept_ids, missed_concept_ids,
       best_score, total_questions, completions_count, completed_at, updated_at, practice_json
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT(learner_id, lesson_id) DO UPDATE SET
       phase=excluded.phase,
       current_step=excluded.current_step,
       explored_concept_ids=excluded.explored_concept_ids,
       missed_concept_ids=excluded.missed_concept_ids,
       best_score=excluded.best_score,
       total_questions=excluded.total_questions,
       completions_count=excluded.completions_count,
       completed_at=excluded.completed_at,
       practice_json=excluded.practice_json,
       updated_at=excluded.updated_at
     WHERE learner_progress.updated_at=$13
     RETURNING *`,
    [
      learnerId,
      lessonId,
      phase,
      currentStep,
      JSON.stringify(mergedExplored),
      JSON.stringify(missedConceptIds),
      bestScore,
      finalTotal,
      completionsCount,
      completedAt,
      updatedAt,
      practice ? JSON.stringify(practice) : null,
      existing?.updatedAt ?? null,
    ],
  );

  return saved ? progressRecord(saved) : null;
}
