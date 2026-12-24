import { finishRound, practiceDay } from "./practice.mjs";

export const MY_WORDS_STORAGE_PREFIX = "ugnai_my_words_v1:";
export const MAX_RECENT_ITEMS = 30;
export const MAX_ACTIVITY_ITEMS = 5;
export const MIN_ACTIVITY_ITEMS = 2;

export function createEmptyMyWordsState() {
  return {
    version: 1,
    saved: {},
    recent: [],
    review: { cards: {}, day: 0, streak: 0, longest: 0 },
    completedRounds: [],
  };
}

export function normalizeAccountScope(scope) {
  if (typeof scope !== "string") return "guest";
  const cleaned = scope.trim().toLowerCase().replace(/[^a-z0-9._:@/-]/g, "_").slice(0, 80);
  return cleaned || "guest";
}

export function storageKeyForScope(scope) {
  return MY_WORDS_STORAGE_PREFIX + normalizeAccountScope(scope);
}

export function sanitizeMyWordsState(raw) {
  const empty = createEmptyMyWordsState();
  if (!raw || typeof raw !== "object") return empty;

  const saved = {};
  if (raw.saved && typeof raw.saved === "object") {
    for (const [id, entry] of Object.entries(raw.saved)) {
      if (typeof id === "string" && id.trim() && entry && typeof entry === "object") {
        saved[id] = { savedAt: Number(entry.savedAt) || 0 };
      }
    }
  }

  const seen = new Set();
  const recent = [];
  if (Array.isArray(raw.recent)) {
    for (const item of raw.recent) {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      recent.push({ id, viewedAt: Number(item.viewedAt) || 0 });
      if (recent.length >= MAX_RECENT_ITEMS) break;
    }
  }

  const cards = {};
  if (raw.review?.cards && typeof raw.review.cards === "object") {
    for (const [id, card] of Object.entries(raw.review.cards)) {
      if (typeof id === "string" && id.trim() && card && typeof card === "object") {
        cards[id] = {
          level: Math.max(0, Math.min(4, Number(card.level) || 0)),
          due: Number(card.due) || 0,
          recalledCount: Math.max(0, Number(card.recalledCount) || 0),
          missedCount: Math.max(0, Number(card.missedCount) || 0),
        };
      }
    }
  }

  const completedRounds = Array.isArray(raw.completedRounds)
    ? [...new Set(raw.completedRounds.filter((r) => typeof r === "string" && r.trim()))].slice(-100)
    : [];

  return {
    version: 1,
    saved,
    recent,
    review: {
      cards,
      day: Number(raw.review?.day) || 0,
      streak: Math.max(0, Number(raw.review?.streak) || 0),
      longest: Math.max(0, Number(raw.review?.longest) || 0),
    },
    completedRounds,
  };
}

export function loadMyWordsState(storage, scope = "guest") {
  if (!storage || typeof storage.getItem !== "function") {
    return { state: createEmptyMyWordsState(), storageAvailable: false };
  }
  try {
    const raw = storage.getItem(storageKeyForScope(scope));
    if (!raw) return { state: createEmptyMyWordsState(), storageAvailable: true };
    return { state: sanitizeMyWordsState(JSON.parse(raw)), storageAvailable: true };
  } catch {
    return { state: createEmptyMyWordsState(), storageAvailable: false };
  }
}

export function saveMyWordsState(storage, scope, state) {
  const clean = sanitizeMyWordsState(state);
  if (!storage || typeof storage.setItem !== "function") {
    return { saved: false, state: clean };
  }
  try {
    storage.setItem(storageKeyForScope(scope), JSON.stringify(clean));
    return { saved: true, state: clean };
  } catch {
    return { saved: false, state: clean };
  }
}

export function toggleSavedWord(state, conceptId, now = Date.now()) {
  if (!conceptId || typeof conceptId !== "string") return state;
  const nextSaved = { ...state.saved };
  if (nextSaved[conceptId]) {
    delete nextSaved[conceptId];
  } else {
    nextSaved[conceptId] = { savedAt: now };
  }
  return { ...state, saved: nextSaved };
}

export function recordViewedWord(state, conceptId, now = Date.now()) {
  if (!conceptId || typeof conceptId !== "string") return state;
  const filtered = state.recent.filter((item) => item.id !== conceptId);
  const recent = [{ id: conceptId, viewedAt: now }, ...filtered].slice(0, MAX_RECENT_ITEMS);
  return { ...state, recent };
}

export function clearRecentWords(state) {
  return { ...state, recent: [] };
}

/**
 * Record a short vocabulary/identify-sign activity outcome.
 * Idempotent per roundKey: repeating the exact same completed roundKey never double-counts completions.
 */
export function recordActivityOutcome(
  state,
  { attemptedIds = [], missedIds = [], roundKey = "", day = practiceDay() } = {},
) {
  const uniqueAttempted = [...new Set(attemptedIds.filter((id) => typeof id === "string" && id))];
  const missedSet = new Set(missedIds.filter((id) => typeof id === "string" && id));
  const alreadyCompleted = Boolean(roundKey && state.completedRounds.includes(roundKey));

  const nextBase = finishRound(state.review, uniqueAttempted, [...missedSet], day);
  const nextCards = {};
  for (const [id, baseCard] of Object.entries(nextBase.cards)) {
    const prev = state.review.cards[id];
    const wasAttempted = uniqueAttempted.includes(id);
    const wasMissed = missedSet.has(id);
    nextCards[id] = {
      ...baseCard,
      recalledCount:
        (prev?.recalledCount ?? 0) + (wasAttempted && !wasMissed && !alreadyCompleted ? 1 : 0),
      missedCount:
        (prev?.missedCount ?? 0) + (wasAttempted && wasMissed && !alreadyCompleted ? 1 : 0),
    };
  }

  const completedRounds =
    roundKey && missedSet.size === 0 && !alreadyCompleted
      ? [...state.completedRounds, roundKey].slice(-100)
      : state.completedRounds;

  return {
    ...state,
    review: {
      ...nextBase,
      cards: nextCards,
    },
    completedRounds,
  };
}

export function pruneMissingConceptIds(state, validIdSet) {
  const saved = {};
  for (const [id, val] of Object.entries(state.saved)) {
    if (validIdSet.has(id)) saved[id] = val;
  }
  const recent = state.recent.filter((item) => validIdSet.has(item.id));
  const cards = {};
  for (const [id, card] of Object.entries(state.review.cards)) {
    if (validIdSet.has(id)) cards[id] = card;
  }
  return {
    ...state,
    saved,
    recent,
    review: { ...state.review, cards },
  };
}

/**
 * Derive clear per-word learning status distinguishing Viewed, Saved, Recalled, and Due for review.
 * Vocabulary recall never certifies signing mastery.
 */
export function getWordLearningStatus(state, conceptId, day = practiceDay()) {
  const isSaved = Boolean(state.saved[conceptId]);
  const isViewed = state.recent.some((r) => r.id === conceptId);
  const card = state.review.cards[conceptId] ?? null;
  const isDue = Boolean(card && card.due <= day);
  const isRecalled = Boolean(card && card.level > 0 && card.due > day);

  let status = "new";
  if (isDue) status = "due";
  else if (isRecalled) status = "recalled";
  else if (isSaved) status = "saved";
  else if (isViewed) status = "viewed";

  return { status, isSaved, isViewed, isRecalled, isDue, card };
}

export function getDueReviewIds(state, day = practiceDay()) {
  return Object.entries(state.review.cards)
    .filter(([, card]) => card.due <= day)
    .sort((a, b) => a[1].due - b[1].due || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

/**
 * Strict media eligibility check for Identify-the-Sign activities:
 * - Expert Validated linguistic review decision
 * - Active record, store, and publish permissions (not withdrawn)
 * - Explicit eligibleForTeaching flag (prevents unreviewed or private lab assets)
 */
export function isClipEligibleForIdentifySign(clip) {
  return Boolean(
    clip &&
      typeof clip.id === "string" &&
      clip.id.trim() &&
      clip.status === "Expert Validated" &&
      clip.hasActivePermissions !== false &&
      clip.eligibleForTeaching !== false &&
      typeof clip.playbackUrl === "string" &&
      clip.playbackUrl.trim().length > 0,
  );
}

function normLabel(text) {
  return String(text ?? "").trim().toLowerCase();
}

/**
 * Filter a candidate pool so every selected concept has a unique English label AND
 * a unique Filipino label within the same round (prevents ambiguous matching/recall pairs
 * such as "Light / Liwanag" and "Light / Magaan" colliding without disambiguation).
 */
export function selectUnambiguousPool(concepts, maxItems = MAX_ACTIVITY_ITEMS) {
  const englishCount = new Map();
  const filipinoCount = new Map();
  for (const c of concepts) {
    const en = normLabel(c.english);
    const fil = normLabel(c.filipino);
    if (en) englishCount.set(en, (englishCount.get(en) ?? 0) + 1);
    if (fil) filipinoCount.set(fil, (filipinoCount.get(fil) ?? 0) + 1);
  }

  const selected = [];
  const excludedAmbiguous = [];
  const usedIds = new Set();
  const usedEn = new Set();
  const usedFil = new Set();

  // Prefer unambiguous concepts first (labels that appear once in the pool)
  const sorted = [...concepts].sort((a, b) => {
    const aAmb = (englishCount.get(normLabel(a.english)) ?? 0) > 1 || (filipinoCount.get(normLabel(a.filipino)) ?? 0) > 1;
    const bAmb = (englishCount.get(normLabel(b.english)) ?? 0) > 1 || (filipinoCount.get(normLabel(b.filipino)) ?? 0) > 1;
    if (aAmb !== bAmb) return aAmb ? 1 : -1;
    // Prefer concepts with eligible validated clips first so identify-the-sign surfaces naturally
    const aClip = (a.eligibleClips ?? []).some(isClipEligibleForIdentifySign) ? 1 : 0;
    const bClip = (b.eligibleClips ?? []).some(isClipEligibleForIdentifySign) ? 1 : 0;
    if (aClip !== bClip) return bClip - aClip;
    return String(a.id).localeCompare(String(b.id));
  });

  for (const c of sorted) {
    if (selected.length >= maxItems) break;
    const en = normLabel(c.english);
    const fil = normLabel(c.filipino);
    if (!c.id || !en || !fil || usedIds.has(c.id)) continue;
    if (usedEn.has(en) || usedFil.has(fil)) {
      excludedAmbiguous.push(c);
      continue;
    }
    usedIds.add(c.id);
    usedEn.add(en);
    usedFil.add(fil);
    selected.push(c);
  }

  return { selected, excludedAmbiguous };
}

/**
 * Deterministic shuffle using a lightweight FNV-1a hash so SSR/tests are repeatable
 * while options do not align in identical order to prompts.
 */
function deterministicOrder(items, seedStr) {
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  return [...items].sort((a, b) => hash(`${seedStr}:${a.id}`) - hash(`${seedStr}:${b.id}`));
}

/**
 * Build a complete camera-free encyclopedia activity:
 * 1. Matching pairs (English <-> Filipino) with click/tap/keyboard selection
 * 2. Short recall round (Identify-the-sign ONLY when an Expert Validated + active-permission clip qualifies;
 *    otherwise clearly labeled text-only vocabulary recall).
 */
export function buildEncyclopediaActivity(
  concepts,
  {
    maxItems = MAX_ACTIVITY_ITEMS,
    distractorPool = [],
    seed = "ugnai-activity",
  } = {},
) {
  const { selected, excludedAmbiguous } = selectUnambiguousPool(concepts, maxItems);
  if (selected.length < MIN_ACTIVITY_ITEMS) {
    return {
      available: false,
      reason:
        selected.length === 0
          ? "No eligible words are available in this set yet."
          : "At least 2 distinct words are needed for a matching and recall round.",
      selectedCount: selected.length,
      excludedAmbiguousCount: excludedAmbiguous.length,
      identifySignCount: 0,
      matching: null,
      questions: [],
    };
  }

  // Stage 1: Matching pairs
  const leftItems = selected.map((c) => ({
    id: c.id,
    text: c.english,
    lang: "en",
  }));
  let rightItems = deterministicOrder(
    selected.map((c) => ({
      id: c.id,
      text: c.filipino,
      lang: "fil",
    })),
    `${seed}:match`,
  );
  // Ensure right column isn't trivially in identical order to left column when >= 2 items
  if (rightItems.length >= 2 && rightItems.every((item, idx) => item.id === leftItems[idx].id)) {
    rightItems = [...rightItems.slice(1), rightItems[0]];
  }

  // Build distractor pool (selected + optional extra concepts)
  const allDistractors = [...selected];
  for (const extra of distractorPool) {
    if (extra?.id && !allDistractors.some((d) => d.id === extra.id)) {
      allDistractors.push(extra);
    }
  }

  // Stage 2: One-at-a-time recall / identify-the-sign questions
  let identifySignCount = 0;
  const questions = selected.map((target, idx) => {
    const validClips = (target.eligibleClips ?? []).filter(isClipEligibleForIdentifySign);
    const hasValidatedClip = validClips.length > 0;
    if (hasValidatedClip) identifySignCount += 1;

    const askFilipino = idx % 2 === 0;
    const correctLabel = hasValidatedClip
      ? `${target.english} / ${target.filipino}`
      : askFilipino
        ? target.filipino
        : target.english;

    const usedLabels = new Set([normLabel(correctLabel), normLabel(target.english), normLabel(target.filipino)]);
    const distractors = [];
    for (const cand of deterministicOrder(allDistractors, `${seed}:q:${target.id}`)) {
      if (cand.id === target.id) continue;
      const candLabel = hasValidatedClip
        ? `${cand.english} / ${cand.filipino}`
        : askFilipino
          ? cand.filipino
          : cand.english;
      const key = normLabel(candLabel);
      if (!key || usedLabels.has(key)) continue;
      usedLabels.add(key);
      distractors.push({
        id: cand.id,
        label: candLabel,
        english: cand.english,
        filipino: cand.filipino,
      });
      if (distractors.length >= 3) break;
    }

    const options = deterministicOrder(
      [
        {
          id: target.id,
          label: correctLabel,
          english: target.english,
          filipino: target.filipino,
        },
        ...distractors,
      ],
      `${seed}:opt:${target.id}`,
    );

    return {
      id: `q-${target.id}`,
      conceptId: target.id,
      type: hasValidatedClip ? "identify-sign" : "vocabulary-recall",
      promptEn: hasValidatedClip
        ? "Watch the validated demonstration. Which word does it show?"
        : askFilipino
          ? `What is the Filipino word for “${target.english}”?`
          : `What is the English word for “${target.filipino}”?`,
      promptFil: hasValidatedClip
        ? "Panoorin ang beripikadong demonstrasyon. Anong salita ito?"
        : askFilipino
          ? `Ano ang salitang Filipino para sa “${target.english}”?`
          : `Ano ang salitang Ingles para sa “${target.filipino}”?`,
      definition: target.definition,
      clip: hasValidatedClip ? validClips[0] : null,
      correctConceptId: target.id,
      options,
    };
  });

  return {
    available: true,
    reason: null,
    selectedCount: selected.length,
    excludedAmbiguousCount: excludedAmbiguous.length,
    identifySignCount,
    matching: {
      pairs: selected.map((c) => ({ id: c.id, english: c.english, filipino: c.filipino })),
      leftItems,
      rightItems,
    },
    questions,
  };
}
