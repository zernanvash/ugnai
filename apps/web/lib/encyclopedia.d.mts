export type SavedWordMeta = {
  savedAt: number;
};

export type RecentWordEntry = {
  id: string;
  viewedAt: number;
};

export type ReviewCard = {
  level: number;
  due: number;
  recalledCount: number;
  missedCount: number;
};

export type MyWordsState = {
  version: number;
  saved: Record<string, SavedWordMeta>;
  recent: RecentWordEntry[];
  review: {
    cards: Record<string, ReviewCard>;
    day: number;
    streak: number;
    longest: number;
  };
  completedRounds: string[];
};

export type EligibleActivityClip = {
  id: string;
  region: string;
  context: string;
  credit: string;
  status: string;
  hasActivePermissions: boolean;
  eligibleForTeaching: boolean;
  isSimulatedFixture: boolean;
  playbackUrl: string;
};

export type ActivityConceptInput = {
  id: string;
  english: string;
  filipino: string;
  definition: string;
  category: string;
  placeId?: string | null;
  eligibleClips?: EligibleActivityClip[];
};

export type ActivityQuestion = {
  id: string;
  conceptId: string;
  type: "identify-sign" | "vocabulary-recall";
  promptEn: string;
  promptFil: string;
  definition: string;
  clip: EligibleActivityClip | null;
  correctConceptId: string;
  options: Array<{
    id: string;
    label: string;
    english: string;
    filipino: string;
  }>;
};

export type BuiltEncyclopediaActivity = {
  available: boolean;
  reason: string | null;
  selectedCount: number;
  excludedAmbiguousCount: number;
  identifySignCount: number;
  matching: {
    pairs: Array<{ id: string; english: string; filipino: string }>;
    leftItems: Array<{ id: string; text: string; lang: string }>;
    rightItems: Array<{ id: string; text: string; lang: string }>;
  } | null;
  questions: ActivityQuestion[];
};

export declare const MY_WORDS_STORAGE_PREFIX: string;
export declare const MAX_RECENT_ITEMS: number;
export declare const MAX_ACTIVITY_ITEMS: number;
export declare const MIN_ACTIVITY_ITEMS: number;

export declare function createEmptyMyWordsState(): MyWordsState;
export declare function normalizeAccountScope(scope?: string): string;
export declare function storageKeyForScope(scope?: string): string;
export declare function sanitizeMyWordsState(raw: unknown): MyWordsState;
export declare function loadMyWordsState(
  storage: Pick<Storage, "getItem"> | null,
  scope?: string,
): { state: MyWordsState; storageAvailable: boolean };
export declare function saveMyWordsState(
  storage: Pick<Storage, "setItem"> | null,
  scope: string,
  state: MyWordsState,
): { saved: boolean; state: MyWordsState };
export declare function toggleSavedWord(
  state: MyWordsState,
  conceptId: string,
  now?: number,
): MyWordsState;
export declare function recordViewedWord(
  state: MyWordsState,
  conceptId: string,
  now?: number,
): MyWordsState;
export declare function clearRecentWords(state: MyWordsState): MyWordsState;
export declare function recordActivityOutcome(
  state: MyWordsState,
  options?: {
    attemptedIds?: string[];
    missedIds?: string[];
    roundKey?: string;
    day?: number;
  },
): MyWordsState;
export declare function pruneMissingConceptIds(
  state: MyWordsState,
  validIdSet: Set<string>,
): MyWordsState;
export declare function getWordLearningStatus(
  state: MyWordsState,
  conceptId: string,
  day?: number,
): {
  status: "due" | "recalled" | "saved" | "viewed" | "new";
  isSaved: boolean;
  isViewed: boolean;
  isRecalled: boolean;
  isDue: boolean;
  card: ReviewCard | null;
};
export declare function getDueReviewIds(state: MyWordsState, day?: number): string[];
export declare function isClipEligibleForIdentifySign(clip: unknown): boolean;
export declare function selectUnambiguousPool<T extends ActivityConceptInput>(
  concepts: T[],
  maxItems?: number,
): { selected: T[]; excludedAmbiguous: T[] };
export declare function buildEncyclopediaActivity(
  concepts: ActivityConceptInput[],
  options?: {
    maxItems?: number;
    distractorPool?: ActivityConceptInput[];
    seed?: string;
  },
): BuiltEncyclopediaActivity;
