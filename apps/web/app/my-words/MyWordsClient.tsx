"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BookmarkX, ChevronRight, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useMyWords } from "../components/useMyWords";
import {
  getDueReviewIds,
  getWordLearningStatus,
  pruneMissingConceptIds,
} from "../../lib/encyclopedia.mjs";

export type WordSummary = {
  id: string;
  english: string;
  filipino: string;
  definition: string;
  category: string;
  placeId: string | null;
};

type Tab = "saved" | "recent" | "review";

const STATUS_LABELS: Record<string, string> = {
  due: "Due for review",
  recalled: "Recalled",
  saved: "Saved",
  viewed: "Viewed",
  new: "New",
};

export function MyWordsClient({
  concepts,
  auth,
  preview,
}: {
  concepts: WordSummary[];
  auth: boolean;
  preview: boolean;
}) {
  const { state, storageAvailable, scope, hydrated, toggleSave, clearRecents } = useMyWords(auth);
  const [tab, setTab] = useState<Tab>("saved");

  const byId = useMemo(() => new Map(concepts.map((c) => [c.id, c])), [concepts]);
  const validIds = useMemo(() => new Set(concepts.map((c) => c.id)), [concepts]);
  const cleanState = useMemo(() => pruneMissingConceptIds(state, validIds), [state, validIds]);

  const savedEntries = useMemo(() => {
    return Object.entries(cleanState.saved)
      .sort((a, b) => (b[1].savedAt ?? 0) - (a[1].savedAt ?? 0))
      .map(([id]) => byId.get(id))
      .filter((c): c is WordSummary => Boolean(c));
  }, [cleanState.saved, byId]);

  const recentEntries = useMemo(() => {
    return cleanState.recent
      .map((item) => byId.get(item.id))
      .filter((c): c is WordSummary => Boolean(c));
  }, [cleanState.recent, byId]);

  const dueIds = useMemo(() => getDueReviewIds(cleanState), [cleanState]);
  const reviewEntries = useMemo(() => {
    const dueSet = new Set(dueIds);
    const recalledIds = Object.keys(cleanState.review.cards).filter((id) => !dueSet.has(id));
    return [...dueIds, ...recalledIds]
      .map((id) => byId.get(id))
      .filter((c): c is WordSummary => Boolean(c));
  }, [cleanState.review.cards, dueIds, byId]);

  const fixtureSuffix = preview ? "&fixture=1" : "";
  const wordHref = (id: string) =>
    `/dictionary/${encodeURIComponent(id)}?from=my-words${fixtureSuffix}`;
  const playSavedHref = `/play?source=saved&back=${encodeURIComponent(
    preview ? "/my-words?fixture=1" : "/my-words",
  )}${fixtureSuffix}`;
  const playReviewHref = `/play?source=review&back=${encodeURIComponent(
    preview ? "/my-words?fixture=1" : "/my-words",
  )}${fixtureSuffix}`;

  const activeList = tab === "saved" ? savedEntries : tab === "recent" ? recentEntries : reviewEntries;

  return (
    <>
      <div className="browse-title">
        <h1>My words</h1>
        <span>{scope === "guest" ? "Saved on this device (Guest)" : "Saved on this device (Account)"}</span>
      </div>

      {!storageAvailable && (
        <p className="sample-note" role="status">
          Browser storage is disabled. Saved words and history will only persist until this tab closes.
        </p>
      )}

      <div className="my-words-tabs" role="tablist" aria-label="My words views">
        {(
          [
            ["saved", "Saved", savedEntries.length],
            ["recent", "Recent", recentEntries.length],
            ["review", "Review", dueIds.length],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "cat-pill is-active" : "cat-pill"}
            onClick={() => setTab(key)}
          >
            {label} ({hydrated ? count : 0})
          </button>
        ))}
      </div>

      <div className="browse-meta">
        <span role="status">
          {tab === "saved" && `${savedEntries.length} saved`}
          {tab === "recent" && `${recentEntries.length} recently viewed`}
          {tab === "review" && `${dueIds.length} due for review · ${reviewEntries.length} total practiced`}
        </span>
        <div className="browse-meta-actions">
          {tab === "saved" && savedEntries.length >= 2 && (
            <Link href={playSavedHref} className="btn-primary play-pill-btn">
              <Sparkles size={16} aria-hidden />
              <span>Practice saved words</span>
            </Link>
          )}
          {tab === "review" && (dueIds.length >= 2 || reviewEntries.length >= 2) && (
            <Link href={playReviewHref} className="btn-primary play-pill-btn">
              <RotateCcw size={16} aria-hidden />
              <span>{dueIds.length >= 2 ? "Review due words" : "Practice reviewed words"}</span>
            </Link>
          )}
          {tab === "recent" && recentEntries.length > 0 && (
            <button type="button" className="btn-secondary play-pill-btn" onClick={clearRecents}>
              <Trash2 size={15} aria-hidden />
              <span>Clear history</span>
            </button>
          )}
        </div>
      </div>

      {activeList.length > 0 ? (
        <ul className="sign-index">
          {activeList.map((entry) => {
            const info = getWordLearningStatus(cleanState, entry.id);
            return (
              <li key={entry.id} className="my-word-item">
                <Link href={wordHref(entry.id)} className="row my-word-link">
                  <span className="row-body">
                    <span className="row-terms">
                      <strong>{entry.english}</strong>
                      <span lang="fil">{entry.filipino}</span>
                    </span>
                    <small>
                      {entry.category} · <span className={`word-status is-${info.status}`}>{STATUS_LABELS[info.status]}</span>
                    </small>
                  </span>
                  <ChevronRight size={17} aria-hidden />
                </Link>
                {tab === "saved" && (
                  <button
                    type="button"
                    className="unsave-btn"
                    aria-label={`Remove ${entry.english} from Saved`}
                    onClick={() => toggleSave(entry.id)}
                  >
                    <BookmarkX size={17} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state">
          <h2>
            {tab === "saved" && "No saved words yet"}
            {tab === "recent" && "No recently viewed words"}
            {tab === "review" && "No words due for review"}
          </h2>
          <p className="sample-note">
            {tab === "saved" && "Open any word in the dictionary and tap Save word to keep it here."}
            {tab === "recent" && "Words you open in the dictionary appear here for quick revisiting."}
            {tab === "review" && "Play a short matching and recall round from any category or saved list."}
          </p>
          <Link href={preview ? "/dictionary?fixture=1" : "/dictionary"} className="btn-secondary">
            Explore dictionary
          </Link>
        </div>
      )}

      <p className="sample-note">
        Device-local study list. Vocabulary recall tracks word familiarity only and does not certify FSL signing mastery.
      </p>
    </>
  );
}
