"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useMyWords } from "./useMyWords";

export function SaveWordButton({
  conceptId,
  english,
  auth,
  preview,
}: {
  conceptId: string;
  english: string;
  auth: boolean;
  preview: boolean;
}) {
  const { hydrated, isSaved, toggleSave, recordView, storageAvailable } = useMyWords(auth);
  const [announcement, setAnnouncement] = useState("");
  const saved = isSaved(conceptId);

  useEffect(() => {
    if (!hydrated) return;
    recordView(conceptId);
  }, [hydrated, conceptId, recordView]);

  const myWordsHref = preview ? "/my-words?fixture=1" : "/my-words";

  return (
    <div className="save-word-bar">
      <button
        type="button"
        data-hydrated={hydrated ? "true" : "false"}
        disabled={!hydrated}
        className={saved ? "btn-secondary save-word-btn is-saved" : "btn-secondary save-word-btn"}
        aria-pressed={saved}
        onClick={() => {
          toggleSave(conceptId);
          setAnnouncement(
            saved
              ? `Removed ${english} from My words.`
              : `Saved ${english} to My words on this device.`,
          );
        }}
      >
        {saved ? <BookmarkCheck size={17} aria-hidden /> : <Bookmark size={17} aria-hidden />}
        <span>{saved ? "Saved" : "Save word"}</span>
      </button>
      {saved && (
        <Link href={myWordsHref} className="trail">
          Open My words
        </Link>
      )}
      {!storageAvailable && (
        <span className="sample-note" role="status">
          Browser storage is disabled; saves apply to this tab only.
        </span>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
