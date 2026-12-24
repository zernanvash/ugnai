"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useMyWords } from "../components/useMyWords";
import {
  buildEncyclopediaActivity,
  getDueReviewIds,
  pruneMissingConceptIds,
} from "../../lib/encyclopedia.mjs";

type EligibleClip = {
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

export type ActivityConcept = {
  id: string;
  english: string;
  filipino: string;
  definition: string;
  category: string;
  placeId: string | null;
  eligibleClips: EligibleClip[];
};

type Stage = "matching" | "recall" | "summary";

export function PlayClient({
  title,
  source,
  backHref,
  scopedConcepts,
  allConcepts,
  auth,
  preview,
  roundSeed,
}: {
  title: string;
  source: "catalog" | "saved" | "review";
  backHref: string;
  scopedConcepts: ActivityConcept[];
  allConcepts: ActivityConcept[];
  auth: boolean;
  preview: boolean;
  roundSeed: string;
}) {
  const { state, hydrated, recordOutcome } = useMyWords(auth);
  const [retryIds, setRetryIds] = useState<string[] | null>(null);
  const [attemptNum, setAttemptNum] = useState(1);

  const validIds = useMemo(() => new Set(allConcepts.map((c) => c.id)), [allConcepts]);
  const cleanState = useMemo(() => pruneMissingConceptIds(state, validIds), [state, validIds]);

  const pool = useMemo(() => {
    if (retryIds && retryIds.length > 0) {
      const set = new Set(retryIds);
      return allConcepts.filter((c) => set.has(c.id));
    }
    if (source === "saved") {
      return allConcepts.filter((c) => Boolean(cleanState.saved[c.id]));
    }
    if (source === "review") {
      const due = getDueReviewIds(cleanState);
      const targetIds = due.length >= 2 ? due : Object.keys(cleanState.review.cards);
      const set = new Set(targetIds);
      return allConcepts.filter((c) => set.has(c.id));
    }
    return scopedConcepts;
  }, [retryIds, source, allConcepts, scopedConcepts, cleanState]);

  const activity = useMemo(
    () =>
      buildEncyclopediaActivity(pool, {
        maxItems: 5,
        distractorPool: allConcepts,
        seed: `${roundSeed}:${attemptNum}`,
      }),
    [pool, allConcepts, roundSeed, attemptNum],
  );

  // Matching state
  const [stage, setStage] = useState<Stage>("matching");
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchFeedback, setMatchFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Recall state
  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);

  const isWaitingForDeviceList = (source === "saved" || source === "review") && !hydrated;

  function resetRound(nextRetryIds: string[] | null) {
    setRetryIds(nextRetryIds);
    setAttemptNum((n) => n + 1);
    setStage(nextRetryIds && nextRetryIds.length === 1 ? "recall" : "matching");
    setSelectedLeft(null);
    setMatchedIds([]);
    setMatchFeedback(null);
    setQIndex(0);
    setSelectedOption(null);
    setMissedIds([]);
    setAnsweredIds([]);
  }

  function handleRightPick(rightId: string) {
    if (!selectedLeft || matchedIds.includes(rightId)) return;
    if (selectedLeft === rightId) {
      const nextMatched = [...matchedIds, rightId];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setMatchFeedback({ ok: true, text: "Tama! / Correct match." });
      if (activity.matching && nextMatched.length === activity.matching.pairs.length) {
        setStage("recall");
      }
    } else {
      setMatchFeedback({ ok: false, text: "Subukan muli / Try another pair." });
    }
  }

  // Support single-word missed retry directly in recall stage
  const singleRetryQuestions = useMemo(() => {
    if (!retryIds || retryIds.length !== 1) return null;
    const target = allConcepts.find((c) => c.id === retryIds[0]);
    if (!target) return null;
    const built = buildEncyclopediaActivity([target, ...allConcepts.filter((c) => c.id !== target.id).slice(0, 3)], {
      maxItems: 4,
      distractorPool: allConcepts,
      seed: `${roundSeed}:retry:${attemptNum}`,
    });
    const q = built.questions.find((item) => item.conceptId === target.id);
    return q ? [q] : null;
  }, [retryIds, allConcepts, roundSeed, attemptNum]);

  const activeQuestions = singleRetryQuestions ?? activity.questions;
  const currentQ = activeQuestions[qIndex] ?? null;

  function handleOptionPick(optionId: string) {
    if (selectedOption !== null) return;
    if (!currentQ) return;
    setSelectedOption(optionId);
    const isCorrect = optionId === currentQ.correctConceptId;
    setAnsweredIds((prev) => [...prev, currentQ.conceptId]);
    if (!isCorrect) {
      setMissedIds((prev) => (prev.includes(currentQ.conceptId) ? prev : [...prev, currentQ.conceptId]));
    }
  }

  function handleNextQuestion() {
    if (qIndex + 1 < activeQuestions.length) {
      setQIndex((i) => i + 1);
      setSelectedOption(null);
      return;
    }
    // Finish round and record outcomes in device-local review state (idempotent roundKey)
    const attempted = answeredIds.length > 0 ? answeredIds : activeQuestions.map((q) => q.conceptId);
    recordOutcome({
      attemptedIds: attempted,
      missedIds,
      roundKey: `${roundSeed}:${attempted.slice().sort().join(",")}`,
    });
    setStage("summary");
  }

  return (
    <>
      <Link href={backHref} className="trail">
        <ArrowLeft size={16} aria-hidden />
        <span>Back</span>
      </Link>

      <div className="browse-title">
        <h1>{title}</h1>
        <span>Camera-free practice</span>
      </div>

      {isWaitingForDeviceList ? (
        <p className="sample-note" role="status">
          Loading your words…
        </p>
      ) : !activity.available && !singleRetryQuestions ? (
        <div className="empty-state">
          <h2>Not enough words for a round yet</h2>
          <p className="sample-note">{activity.reason}</p>
          <div className="play-actions">
            <Link href={backHref} className="btn-secondary">
              Return
            </Link>
            <Link href={preview ? "/dictionary?fixture=1" : "/dictionary"} className="btn-primary">
              Browse dictionary
            </Link>
          </div>
        </div>
      ) : stage === "matching" && activity.matching ? (
        <section className="play-card" aria-labelledby="match-heading">
          <div className="play-step-head">
            <p className="eyebrow">Step 1 of 2 · Bilingual matching</p>
            <span>
              {matchedIds.length} of {activity.matching.pairs.length} paired
            </span>
          </div>
          <h2 id="match-heading">Match each English word to its Filipino meaning</h2>
          <p className="sample-note">
            Select an English word on the left, then choose its Filipino match on the right.
          </p>

          <div className="match-grid">
            <div className="match-col" role="group" aria-label="English words">
              {activity.matching.leftItems.map((item) => {
                const matched = matchedIds.includes(item.id);
                const selected = selectedLeft === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={matched}
                    aria-pressed={selected}
                    className={
                      matched
                        ? "match-btn is-matched"
                        : selected
                          ? "match-btn is-selected"
                          : "match-btn"
                    }
                    onClick={() => {
                      setSelectedLeft(selected ? null : item.id);
                      setMatchFeedback(null);
                    }}
                  >
                    <span>{item.text}</span>
                    {matched && <CheckCircle2 size={16} aria-hidden />}
                  </button>
                );
              })}
            </div>

            <div className="match-col" role="group" aria-label="Filipino words">
              {activity.matching.rightItems.map((item) => {
                const matched = matchedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={matched || !selectedLeft}
                    lang="fil"
                    className={matched ? "match-btn is-matched" : "match-btn"}
                    onClick={() => handleRightPick(item.id)}
                  >
                    <span>{item.text}</span>
                    {matched && <CheckCircle2 size={16} aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>

          {matchFeedback && (
            <p
              className={matchFeedback.ok ? "play-feedback is-ok" : "play-feedback is-try"}
              role="status"
              aria-live="polite"
            >
              {matchFeedback.ok ? <CheckCircle2 size={16} aria-hidden /> : <XCircle size={16} aria-hidden />}
              <span>{matchFeedback.text}</span>
            </p>
          )}
        </section>
      ) : stage === "recall" && currentQ ? (
        <section className="play-card" aria-labelledby="recall-heading">
          <div className="play-step-head">
            <p className="eyebrow">
              {singleRetryQuestions
                ? "Missed word retry"
                : `Step 2 of 2 · ${currentQ.type === "identify-sign" ? "Identify the sign" : "Vocabulary recall"}`}
            </p>
            <span>
              Question {qIndex + 1} of {activeQuestions.length}
            </span>
          </div>

          <h2 id="recall-heading">{currentQ.promptEn}</h2>
          <p className="sample-note" lang="fil">
            {currentQ.promptFil}
          </p>

          {currentQ.type === "identify-sign" && currentQ.clip && (
            <div className="play-video-wrap">
              <video
                key={currentQ.clip.id}
                src={currentQ.clip.playbackUrl}
                controls
                playsInline
                preload="metadata"
                className="play-video"
                aria-label="Validated sign demonstration for this question"
              />
              <p className="sample-note">
                {currentQ.clip.status} · {currentQ.clip.credit}
                {currentQ.clip.isSimulatedFixture ? " · Simulated sample clip" : ""}
              </p>
            </div>
          )}

          <div className="recall-options" role="group" aria-label="Answer choices">
            {currentQ.options.map((opt) => {
              const isPicked = selectedOption === opt.id;
              const isRight = opt.id === currentQ.correctConceptId;
              let cls = "recall-opt";
              if (selectedOption !== null) {
                if (isRight) cls += " is-correct";
                else if (isPicked) cls += " is-wrong";
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cls}
                  disabled={selectedOption !== null}
                  onClick={() => handleOptionPick(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div className="play-next-bar">
              <p
                className={
                  selectedOption === currentQ.correctConceptId
                    ? "play-feedback is-ok"
                    : "play-feedback is-try"
                }
                role="status"
                aria-live="polite"
              >
                {selectedOption === currentQ.correctConceptId ? (
                  <>
                    <CheckCircle2 size={16} aria-hidden />
                    <span>Tama! / Correct.</span>
                  </>
                ) : (
                  <>
                    <XCircle size={16} aria-hidden />
                    <span>
                      Not quite — the answer is{" "}
                      <strong>
                        {currentQ.options.find((o) => o.id === currentQ.correctConceptId)?.label}
                      </strong>
                      .
                    </span>
                  </>
                )}
              </p>
              <button type="button" className="btn-primary" onClick={handleNextQuestion}>
                <span>{qIndex + 1 < activeQuestions.length ? "Next" : "Finish round"}</span>
                <ArrowRight size={16} aria-hidden />
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="play-card" aria-labelledby="summary-heading">
          <p className="eyebrow">Round complete</p>
          <h2 id="summary-heading">
            {missedIds.length === 0
              ? "Magaling! You recalled every word in this round."
              : `Recalled ${Math.max(0, activeQuestions.length - missedIds.length)} of ${activeQuestions.length} words`}
          </h2>
          <p className="sample-note">
            Progress is saved on this device. Vocabulary quizzes check word recognition only and do not certify signing mastery.
          </p>
          <div className="play-actions">
            {missedIds.length > 0 && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => resetRound(missedIds)}
              >
                <RotateCcw size={16} aria-hidden />
                <span>Retry missed ({missedIds.length})</span>
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => resetRound(null)}
            >
              Play again
            </button>
            <Link href={backHref} className="btn-secondary">
              Return to results
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
