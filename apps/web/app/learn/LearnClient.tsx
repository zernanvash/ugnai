"use client";

import { courseSummary, finishRound, practiceDay, withUnitStreak } from "../../lib/practice.mjs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Info,
  RotateCcw,
  Sparkles,
  VideoOff,
  XCircle,
} from "lucide-react";
import { SiteHeader } from "../components/SiteHeader";
import { SignPlayer, type Clip } from "../components/SignPlayer";

export type LessonConcept = {
  id: string;
  english: string;
  filipino: string;
  definition: string;
  category: string;
  usageContext: string;
  eligibleClips: Clip[];
  excludedClipCount: number;
};

export type QuizOption = {
  id: string;
  english: string;
  filipino: string;
};

export type LessonQuestion = {
  id: string;
  conceptId: string;
  questionKind: "sign-to-meaning" | "vocabulary-recall" | "english-to-filipino" | "filipino-to-english";
  prompt: string;
  clip: Clip | null;
  options: QuizOption[];
  correctOptionId: string;
  explanation: string;
};

export type LessonData = {
  unit: number;
  unitTitle: string;
  intro?: string;
  id: string;
  title: string;
  filipinoTitle: string;
  level: string;
  available: boolean;
  fixtureMode: boolean;
  concepts: LessonConcept[];
  questions: LessonQuestion[];
  contentGaps: string[];
};

type Phase = "overview" | "explore" | "quiz" | "review" | "complete";

type Practice = {
  day: number;
  streak: number;
  longest: number;
  cards: Record<string, { level: number; due: number }>;
};

type SavedProgress = {
  practice: Practice | null;
  lessonId: string;
  phase: Phase;
  currentStep: number;
  exploredConceptIds: string[];
  missedConceptIds: string[];
  bestScore: number;
  totalQuestions: number;
  completionsCount: number;
  completedAt: string | null;
};

// The old shared key may contain failed account saves. Never import it.

function readGuestProgress(lessonId: string, key: string): SavedProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.lessonId !== lessonId) return null;
    return parsed as SavedProgress;
  } catch {
    return null;
  }
}

function writeGuestProgress(progress: SavedProgress, key: string): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(progress));
  } catch {
    return false;
  }
  return true;
}

export default function LearnClient({
  initialLesson,
  catalog,
  auth,
  allowDevFixturePreview = false,
}: {
  initialLesson: LessonData;
  catalog: Pick<LessonData, "unit" | "unitTitle" | "id" | "title" | "filipinoTitle" | "available" | "fixtureMode">[];
  auth: boolean;
  allowDevFixturePreview?: boolean;
}) {
  const lesson = initialLesson;
  const namespace = `ugnai_learn_${lesson.fixtureMode ? "fixture" : "guest"}_v2_`;
  const key = namespace + lesson.id;
  const [records, setRecords] = useState<SavedProgress[]>([]);
  const lessonHref = (id: string) => `/learn?lesson=${id}${lesson.fixtureMode ? "&fixture=1" : ""}`;
  const loadId = useRef(0);
  const progressTag = useRef("");
  const saves = useRef(Promise.resolve());
  const [storageMode, setStorageMode] = useState<"checking" | "account" | "guest" | "offline">(
    auth ? "checking" : "guest",
  );
  const [saveWarning, setSaveWarning] = useState("");

  const [practice, setPractice] = useState<Practice | null>(null);
  const [phase, setPhase] = useState<Phase>("overview");
  const [currentStep, setCurrentStep] = useState(0);
  const [exploredIds, setExploredIds] = useState<string[]>([]);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [bestScore, setBestScore] = useState(0);
  const [completionsCount, setCompletionsCount] = useState(0);
  const [completedAt, setCompletedAt] = useState<string | null>(null);

  // Quiz / Review active session state
  const [quizQueue, setQuizQueue] = useState<LessonQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState("");
  const [checked, setChecked] = useState(false);
  const [sessionCorrectIds, setSessionCorrectIds] = useState<string[]>([]);
  const [sessionMissedIds, setSessionMissedIds] = useState<string[]>([]);
  const [isRetryRound, setIsRetryRound] = useState(false);

  const stageHeadingRef = useRef<HTMLHeadingElement>(null);

  function applyLoadedProgress(all: SavedProgress[]) {
    setRecords(all);
    const p = all.find(item => item.lessonId === lesson.id);
    setPractice(withUnitStreak(p?.practice, all));
    if (!p) {
      setPhase("overview");
      setCurrentStep(0);
      setExploredIds([]);
      setMissedIds([]);
      setBestScore(0);
      setCompletionsCount(0);
      setCompletedAt(null);
      return;
    }
    const maxStep = Math.max(0, lesson.concepts.length - 1);
    setCurrentStep(Math.min(p.currentStep || 0, maxStep));
    setExploredIds(p.exploredConceptIds || []);
    setMissedIds(
      (p.missedConceptIds || []).filter((id) =>
        lesson.concepts.some((c) => c.id === id),
      ),
    );
    setBestScore(p.bestScore || 0);
    setCompletionsCount(p.completionsCount || 0);
    setCompletedAt(p.completedAt || null);
    // Restore directly into explore if they left mid-lesson (e.g. visited Dictionary and returned)
    if (p.phase === "explore" && lesson.available) {
      setPhase("explore");
    } else {
      setPhase("overview");
    }
  }

  async function loadProgress() {
    setSaveWarning("");
    const id = ++loadId.current;
    applyLoadedProgress([]);
    setStorageMode("checking");
    if (auth && !lesson.fixtureMode && lesson.available) {
      try {
        const res = await fetch(
          `/api/learn/progress?lessonId=${encodeURIComponent(lesson.id)}`,
          { cache: "no-store" },
        );
        if (id !== loadId.current) return;
        if (res.ok) {
          const data = await res.json();
          if (id !== loadId.current) return;
          progressTag.current = res.headers.get("etag") ?? "";
          setStorageMode("account");
          applyLoadedProgress(data.records ?? (data.progress ? [data.progress] : []));
          return;
        }
        if (res.status !== 401) throw new Error("Load failed");
      } catch {
        if (id === loadId.current) setStorageMode("offline");
        return;
      }
    }
    setStorageMode("guest");
    applyLoadedProgress(catalog.map(item => readGuestProgress(item.id, namespace + item.id))
      .filter((p): p is SavedProgress => p !== null));
  }

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, key]);

  async function persistProgress(next: {
    phase: Phase;
    currentStep: number;
    exploredConceptIds: string[];
    missedConceptIds: string[];
    score?: number;
    completed?: boolean;
  }) {
    const mergedExplored = [...new Set([...exploredIds, ...next.exploredConceptIds])];
    const nextBest = Math.max(bestScore, next.score ?? 0);
    const alreadyDone = Boolean(completedAt || completionsCount >= 1);
    const nextCompletions = alreadyDone || next.completed ? 1 : 0;
    const nextCompletedAt =
      completedAt || (next.completed ? new Date().toISOString() : null);

    setExploredIds(mergedExplored);
    setMissedIds(next.missedConceptIds);
    setBestScore(nextBest);
    setCompletionsCount(nextCompletions);
    setCompletedAt(nextCompletedAt);

    const attemptedIds = next.completed ? quizQueue.map((q) => q.conceptId) : [];
    const updatedPractice = next.completed
      ? finishRound(practice, attemptedIds, next.missedConceptIds)
      : practice;
    setPractice(updatedPractice);
    const record: SavedProgress = {
      practice: updatedPractice,
      lessonId: lesson.id,
      phase: next.phase,
      currentStep: next.currentStep,
      exploredConceptIds: mergedExplored,
      missedConceptIds: next.missedConceptIds,
      bestScore: nextBest,
      totalQuestions: lesson.questions.length,
      completionsCount: nextCompletions,
      completedAt: nextCompletedAt,
    };

    setRecords(previous => [...previous.filter(p => p.lessonId !== lesson.id), record]);
    if (storageMode === "account") {
      const id = loadId.current;
      saves.current = saves.current.then(async () => {
        if (id !== loadId.current) return;
        try {
          const res = await fetch("/api/learn/progress", {
            method: "PUT",
            headers: { "Content-Type": "application/json", "If-Match": progressTag.current },
            body: JSON.stringify({
              lessonId: lesson.id,
              phase: next.phase,
              currentStep: next.currentStep,
              exploredConceptIds: mergedExplored,
              missedConceptIds: next.missedConceptIds,
              score: next.score ?? bestScore,
              totalQuestions: lesson.questions.length,
              attemptedIds,
              completed: Boolean(next.completed),
            }),
          });
          if (id !== loadId.current) return;
          if (res.status === 412 || res.status === 428) {
            setSaveWarning("Account or saved progress changed. Reload to use the latest save. Local changes are unsaved.");
            return;
          }
          if (!res.ok) throw new Error("Save failed");
          progressTag.current = res.headers.get("etag") ?? "";
          setSaveWarning("");
        } catch {
          if (id !== loadId.current) return;
          setSaveWarning(
            "Account sync failed. This change is only in memory.",
          );
        }
      });
    } else if (storageMode === "guest") {
      setSaveWarning(writeGuestProgress(record, key) ? "" : "Browser storage unavailable. Progress is only in memory.");
    }
  }

  function focusStageHeading() {
    requestAnimationFrame(() => {
      stageHeadingRef.current?.focus();
    });
  }

  function startExplore(stepIndex = 0) {
    const safeIdx = Math.max(0, Math.min(stepIndex, lesson.concepts.length - 1));
    const conceptId = lesson.concepts[safeIdx]?.id;
    const nextExplored = conceptId
      ? [...new Set([...exploredIds, conceptId])]
      : exploredIds;
    setCurrentStep(safeIdx);
    setPhase("explore");
    persistProgress({
      phase: "explore",
      currentStep: safeIdx,
      exploredConceptIds: nextExplored,
      missedConceptIds: missedIds,
    });
    focusStageHeading();
  }

  function startQuiz(questionsToRun: LessonQuestion[], retryMode = false) {
    if (questionsToRun.length === 0) return;
    setQuizQueue(questionsToRun);
    setQuizIdx(0);
    setSelectedOption("");
    setChecked(false);
    setSessionCorrectIds([]);
    setSessionMissedIds([]);
    setIsRetryRound(retryMode);
    setPhase(retryMode ? "review" : "quiz");
    persistProgress({
      phase: retryMode ? "review" : "quiz",
      currentStep,
      exploredConceptIds: exploredIds,
      missedConceptIds: missedIds,
    });
    focusStageHeading();
  }

  function handleCheckAnswer() {
    const q = quizQueue[quizIdx];
    if (!q || !selectedOption || checked) return;
    setChecked(true);
    const isCorrect = selectedOption === q.correctOptionId;
    if (isCorrect) {
      setSessionCorrectIds((prev) => [...new Set([...prev, q.conceptId])]);
    } else {
      setSessionMissedIds((prev) => [...new Set([...prev, q.conceptId])]);
    }
  }

  function handleNextQuestion() {
    const q = quizQueue[quizIdx];
    if (!q) return;

    if (quizIdx + 1 < quizQueue.length) {
      setQuizIdx(quizIdx + 1);
      setSelectedOption("");
      setChecked(false);
      focusStageHeading();
      return;
    }

    // Finished the quiz or review round!
    const finalCorrect = sessionCorrectIds;
    const finalMissed = sessionMissedIds;

    // If this was a Review / Retry round, remove mastered concepts from missedIds and keep still-missed ones
    const updatedMissed = isRetryRound
      ? [...new Set([...missedIds.filter((id) => !finalCorrect.includes(id)), ...finalMissed])]
      : finalMissed;

    const scoreForRecord = isRetryRound ? bestScore : finalCorrect.length;

    setPhase("complete");
    persistProgress({
      phase: "complete",
      currentStep: Math.max(0, lesson.concepts.length - 1),
      exploredConceptIds: lesson.concepts.map((c) => c.id),
      missedConceptIds: updatedMissed,
      score: scoreForRecord,
      completed: true,
    });
    focusStageHeading();
  }

  const activeConcept = lesson.concepts[currentStep] || null;
  const activeQuestion = quizQueue[quizIdx] || null;
  const isCompleted = completionsCount >= 1 || Boolean(completedAt);
  const hasStarted = exploredIds.length > 0 || isCompleted;
  const today = practiceDay();
  const streak = practice && today - practice.day <= 1 ? practice.streak : 0;
  const dueQuestions = lesson.questions.filter((q) =>
    (practice?.cards[q.conceptId]?.due ?? Infinity) <= today,
  );
  const retained = lesson.questions.filter((q) =>
    (practice?.cards[q.conceptId]?.level ?? 0) >= 3,
  ).length;
  const path = catalog.filter(item => item.fixtureMode === lesson.fixtureMode);
  const course = courseSummary(path, records, today);
  const unit = path.filter(item => item.unit === lesson.unit);
  const completed = new Set(records.filter(r => r.completionsCount > 0).map(r => r.lessonId));
  const finished = unit.filter(item => item.available && completed.has(item.id)).length;
  const nextLesson = path.slice(path.findIndex(item => item.id === lesson.id) + 1)
    .find(item => item.available && !completed.has(item.id));
  const reviewQuestions = lesson.questions.filter((q) =>
    missedIds.includes(q.conceptId),
  );

  return (
    <>
      <SiteHeader active="Learn" preview={lesson.fixtureMode} auth={auth} onAccountClose={loadProgress} />

      <main className="wrap learn-shell" id="learn-main">
        <div className="page-head">
          <div className="page-head-main">
            <p className="eyebrow">Camera-free FSL learning</p>
            <h1>Learn</h1>
            {lesson.fixtureMode && allowDevFixturePreview && (
              <Link href={`/learn/studio?lesson=${lesson.id}`}>Lesson studio</Link>
            )}
          </div>
          {lesson.fixtureMode && (
            <p className="notice" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                Development fixture · Sample concepts and simulated review labels
                test the learning flow and do not replace validated FSL
                instruction.
              </span>
            </p>
          )}
        </div>

        {lesson.available && <p className="learn-storage-note" role="status" aria-live="polite">
          {storageMode === "checking" ? "Loading your progress..."
            : storageMode === "offline" ? "Account progress unavailable. This session will not be saved."
            : lesson.fixtureMode ? "Preview progress stays separate in this browser."
            : storageMode === "account" ? "Account progress sync enabled."
            : "Guest progress stays in this browser."}
          {saveWarning && <> {saveWarning} <button type="button" className="btn-secondary" onClick={loadProgress}>Reload progress</button></>}
        </p>}

        {storageMode === "checking" ? null : !lesson.available ? (
          <section className="learn-panel" aria-labelledby="empty-lesson-title">
            <div className="empty-state">
              <VideoOff size={28} aria-hidden="true" />
              <h2 id="empty-lesson-title">No eligible lesson content yet</h2>
              <p>
                A complete set of reviewed concepts is unavailable
                right now. Browse the dictionary or return once reviewed entries
                are published.
              </p>
              <div className="learn-actions">
                <Link href="/dictionary" className="btn-primary">
                  <BookOpen size={18} aria-hidden="true" />
                  <span>Browse Dictionary</span>
                </Link>
                {allowDevFixturePreview && (
                  <Link href="/learn?fixture=1" className="btn-secondary">
                    <Sparkles size={18} aria-hidden="true" />
                    <span>Preview local development fixture</span>
                  </Link>
                )}
              </div>
            </div>
          </section>
        ) : phase === "overview" ? (
          <div className="unit-layout">
          <nav className="unit-map" aria-label="Beginner lessons">
            <div className="unit-intro">
              <p className="eyebrow">Unit {lesson.unit} &middot; Beginner</p>
              <h2>{lesson.unitTitle}</h2>
              <progress aria-label="Lessons completed" value={finished} max={unit.length} />
              <span>{finished} of {unit.length} lessons complete</span>
            </div>
            <ol>
              {unit.map((item, index) => {
                const progress = records.find(r => r.lessonId === item.id);
                const due = Object.values(progress?.practice?.cards ?? {}).filter(c => c.due <= today).length;
                const status = !item.available ? "Awaiting review" : due ? `${due} due`
                  : progress?.completionsCount ? "Completed" : progress?.exploredConceptIds.length ? "Continue" : "Start";
                const label = <>
                  <span className="unit-number">{index + 1}</span>
                  <span><strong>{item.title}</strong>
                    <span lang="fil">{item.filipinoTitle}</span>
                    <small>{status}</small>
                  </span>
                </>;
                return (
                  <li key={item.id}>
                    {item.available ? (
                      <Link href={lessonHref(item.id)} aria-current={item.id === lesson.id ? "step" : undefined}>
                        {label}
                      </Link>
                    ) : <div>{label}</div>}
                  </li>
                );
              })}
            </ol>
            <div className="course-progress">
              <p className="eyebrow">Course progress</p>
              <strong>{course.completed} of {path.length} lessons</strong>
              <progress aria-label="Course completion" value={course.completed} max={path.length} />
              <p>{course.units} units complete &middot; {course.due} words due</p>
              {course.completed > 0 && (
                <details>
                  <summary>Milestones &middot; {course.completed * 10} XP</summary>
                  <p>10 personal points per completed lesson. Replays keep the same total.</p>
                  <ul>
                    <li>First lesson finished</li>
                    {course.units > 0 && <li>First unit finished</li>}
                    {(practice?.longest ?? 0) >= 7 && <li>Seven days of practice</li>}
                    {course.completed === path.length && <li>Beginner course finished</li>}
                  </ul>
                </details>
              )}
              {course.target && course.target.id !== lesson.id && (
                <Link href={lessonHref(course.target.id)}>
                  {course.due ? "Review due words" : "Continue course"} &middot; {course.target.title}
                </Link>
              )}
              {!course.target && course.completed === path.length && <p>All caught up for today.</p>}
            </div>
            <details className="course-menu">
              <summary>Browse all units</summary>
              {Array.from(new Set(path.map(item => item.unit))).map(number => {
                const group = path.filter(item => item.unit === number);
                const ready = group.filter(item => item.available);
                const target = ready.find(item => !completed.has(item.id)) ?? ready[0];
                const label = <>{number}. {group[0].unitTitle}
                  <small>{ready.filter(item => completed.has(item.id)).length} of {group.length} complete</small>
                </>;
                return target ? (
                  <Link key={number} href={lessonHref(target.id)} aria-current={number === lesson.unit ? "true" : undefined}>
                    {label}
                  </Link>
                ) : <p key={number}>{label} Awaiting review</p>;
              })}
            </details>
          </nav>
          <div className="unit-lesson">
          <section className="study-today" aria-labelledby="daily-goal">
            <div>
              <p className="eyebrow">Daily goal &middot; Manila time</p>
              <h2 id="daily-goal">{practice?.day === today ? "Goal reached today" : "Finish one practice round"}</h2>
              <p>{streak}-day streak &middot; Personal best {practice?.longest ?? 0}</p>
            </div>
            <div>
              <strong>{dueQuestions.length} due in this lesson</strong>
              <p>{retained} of {lesson.questions.length} recalled on three review days</p>
              {dueQuestions.length > 0 && (
                <button type="button" className="btn-secondary" onClick={() => startQuiz(dueQuestions, true)}>
                  Review due words
                </button>
              )}
            </div>
          </section>
          <section className="learn-panel" aria-labelledby="lesson-overview-title">
            <div className="learn-card-head">
              <div>
                <p className="eyebrow">Unit {lesson.unit} &middot; {lesson.level}</p>
                <h2 id="lesson-overview-title" ref={stageHeadingRef} tabIndex={-1}>
                  {lesson.title}{" "}
                  <span className="filipino-inline" lang="fil">
                    · {lesson.filipinoTitle}
                  </span>
                </h2>
              </div>
              <span
                className="learn-status-pill"
                data-state={
                  isCompleted ? "done" : hasStarted ? "active" : "new"
                }
              >
                {isCompleted
                  ? "Completed"
                  : hasStarted
                    ? `In progress (${exploredIds.length}/${lesson.concepts.length})`
                    : "Not started"}
              </span>
            </div>

            <ol className="study-path" aria-label="Lesson steps">
              <li data-done={exploredIds.length === lesson.concepts.length}>1. Explore {exploredIds.length}/{lesson.concepts.length}</li>
              <li data-done={isCompleted}>2. Quiz {isCompleted && "complete"}</li>
              <li data-done={isCompleted && dueQuestions.length === 0}>3. Review {isCompleted && !dueQuestions.length && "up to date"}</li>
            </ol>
            <p className="learn-intro">
              {lesson.intro ?? "Explore the vocabulary, then try the quiz."} Missed words return immediately.
              Correct answers return after 1, 3, 7 and then 14 days.
            </p>

            {lesson.unit === 2 && <p role="note">This unit covers written vocabulary. Fingerspelling practice awaits reviewed animations.</p>}
            {lesson.unit === 8 && <p role="note">These are conversation words and phrases. Signed dialogues await review.</p>}
            <Flashcards concepts={lesson.concepts} />
            <ol className="learn-concept-preview">
              {lesson.concepts.map((c, idx) => {
                const seen = exploredIds.includes(c.id);
                const missed = missedIds.includes(c.id);
                const card = practice?.cards[c.id];
                return (
                  <li key={c.id} className="learn-preview-row">
                    <div className="learn-preview-main">
                      <span className="learn-step-num" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <div>
                        <strong>{c.english}</strong>{" "}
                        <span className="filipino-muted" lang="fil">
                          ({c.filipino})
                        </span>
                        <p className="learn-preview-meta">
                          {c.eligibleClips.length > 0
                            ? `${c.eligibleClips.length} validated demonstration`
                            : "Text-only vocabulary recall (no validated clip yet)"}
                        </p>
                      </div>
                    </div>
                    <span className="learn-mini-tag">
                      {card && !missed
                        ? card.due <= today ? "Due today" : card.due === today + 1 ? "Tomorrow" : `In ${card.due - today} days`
                        : missed
                        ? "Needs review"
                        : seen
                          ? "Explored"
                          : "Upcoming"}
                    </span>
                  </li>
                );
              })}
            </ol>

            {isCompleted && (
              <p className="learn-score-summary">
                <strong>{finished === unit.length ? "Unit complete" : "Lesson complete"}</strong>
                {practice && practice.longest >= 3 && " / Three-day streak earned"}
                <br />
                Best full quiz score: <strong>{bestScore}/{lesson.questions.length}</strong>
                {dueQuestions.length > 0 && !missedIds.length ? " Review due." : missedIds.length > 0
                  ? ` · ${missedIds.length} item${missedIds.length === 1 ? "" : "s"} queued for review.`
                  : " · All caught up."}
              </p>
            )}

            <div className="learn-actions">
              {reviewQuestions.length > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => startQuiz(reviewQuestions, true)}
                >
                  <RotateCcw size={18} aria-hidden="true" />
                  <span>
                    Review missed items ({reviewQuestions.length})
                  </span>
                </button>
              )}

              <button
                type="button"
                className={reviewQuestions.length > 0 ? "btn-secondary" : "btn-primary"}
                onClick={() =>
                  startExplore(hasStarted && !isCompleted ? currentStep : 0)
                }
              >
                <Sparkles size={18} aria-hidden="true" />
                <span>
                  {isCompleted
                    ? "Review lesson"
                    : hasStarted
                      ? `Continue lesson (Concept ${currentStep + 1} of ${lesson.concepts.length})`
                      : "Start lesson"}
                </span>
              </button>

              {hasStarted && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => startQuiz(lesson.questions, false)}
                >
                  <span>Take full quiz ({lesson.questions.length} questions)</span>
                </button>
              )}
            </div>
          </section>
          </div>
          </div>
        ) : phase === "explore" && activeConcept ? (
          <section className="learn-panel" aria-labelledby="explore-concept-title">
            <div className="learn-progress-bar-wrap">
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  setPhase("overview");
                  persistProgress({
                    phase: "overview",
                    currentStep,
                    exploredConceptIds: exploredIds,
                    missedConceptIds: missedIds,
                  });
                }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Lesson overview</span>
              </button>
              <span className="learn-step-counter">
                Concept {currentStep + 1} of {lesson.concepts.length}
              </span>
            </div>

            <div className="learn-step-pills" role="tablist" aria-label="Lesson concepts">
              {lesson.concepts.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === currentStep}
                  className="learn-step-pill"
                  onClick={() => startExplore(idx)}
                >
                  <span>{idx + 1}. {c.english}</span>
                </button>
              ))}
            </div>

            <div className="learn-concept-header">
              <div>
                <p className="eyebrow">{activeConcept.category}</p>
                <h2
                  id="explore-concept-title"
                  ref={stageHeadingRef}
                  tabIndex={-1}
                >
                  {activeConcept.english}
                </h2>
                <p className="learn-filipino-heading" lang="fil">
                  {activeConcept.filipino}
                </p>
              </div>
              <Link
                href={`/dictionary/${encodeURIComponent(activeConcept.id)}?from=learn&lesson=${lesson.id}${lesson.fixtureMode ? "&fixture=1" : ""}`}
                className="btn-secondary"
              >
                <BookOpen size={16} aria-hidden="true" />
                <span>Open in Dictionary</span>
              </Link>
            </div>

            <div className="learn-concept-body">
              <p className="learn-definition">{activeConcept.definition}</p>
              {activeConcept.usageContext !== activeConcept.definition && (
                <p className="learn-usage">{activeConcept.usageContext}</p>
              )}
            </div>

            {activeConcept.eligibleClips.length > 0 ? (
              <div className="learn-player-wrap">
                <SignPlayer
                  key={activeConcept.id}
                  english={activeConcept.english}
                  filipino={activeConcept.filipino}
                  clips={activeConcept.eligibleClips}
                />
                {activeConcept.excludedClipCount > 0 && (
                  <p className="learn-clip-note">
                    {activeConcept.excludedClipCount} unreviewed community
                    demonstration{activeConcept.excludedClipCount === 1 ? " is" : "s are"}{" "}
                    available in the Dictionary and excluded from scored lesson
                    material until expert validation.
                  </p>
                )}
              </div>
            ) : (
              <div className="learn-no-clip" role="note">
                <VideoOff size={20} aria-hidden="true" />
                <div>
                  <strong>No validated demonstration available yet</strong>
                  <p>
                    Practice the English and Filipino vocabulary here. This text exercise does not assess signing.
                  </p>
                </div>
              </div>
            )}

            <div className="learn-nav-footer">
              <button
                type="button"
                className="btn-secondary"
                disabled={currentStep === 0}
                onClick={() => startExplore(currentStep - 1)}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Previous</span>
              </button>

              {currentStep + 1 < lesson.concepts.length ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => startExplore(currentStep + 1)}
                >
                  <span>Next concept</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => startQuiz(lesson.questions, false)}
                >
                  <span>Start quiz</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        ) : (phase === "quiz" || phase === "review") && activeQuestion ? (
          <section className="learn-panel" aria-labelledby="quiz-question-title">
            <div className="learn-progress-bar-wrap">
              <button
                type="button"
                className="btn-quiet"
                onClick={() => setPhase("overview")}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Exit {isRetryRound ? "review" : "quiz"}</span>
              </button>
              <span className="learn-step-counter">
                {isRetryRound ? "Review" : "Question"} {quizIdx + 1} of{" "}
                {quizQueue.length}
              </span>
            </div>

            <div className="learn-question-kind">
              {{
                "sign-to-meaning": "Sign-to-meaning",
                "vocabulary-recall": "Vocabulary recall",
                "english-to-filipino": "Choose the Filipino translation",
                "filipino-to-english": "Choose the English translation",
              }[activeQuestion.questionKind]}
            </div>

            <h2
              id="quiz-question-title"
              lang={activeQuestion.questionKind === "filipino-to-english" ? "fil" : "en"}
              ref={stageHeadingRef}
              tabIndex={-1}
              className="learn-quiz-prompt"
            >
              {activeQuestion.prompt}
            </h2>

            {activeQuestion.clip && (
              <div className="learn-player-wrap">
                <SignPlayer
                  key={activeQuestion.id}
                  english={
                    checked
                      ? activeQuestion.options.find(
                          (o) => o.id === activeQuestion.correctOptionId,
                        )?.english || "Sign demonstration"
                      : "Quiz demonstration"
                  }
                  filipino={
                    checked
                      ? activeQuestion.options.find(
                          (o) => o.id === activeQuestion.correctOptionId,
                        )?.filipino || ""
                      : "Pagsusulit"
                  }
                  clips={[activeQuestion.clip]}
                />
              </div>
            )}

            <fieldset className="learn-options" disabled={checked}>
              <legend className="sr-only">Choose the matching meaning</legend>
              {activeQuestion.options.map((opt) => {
                const isSelected = selectedOption === opt.id;
                const isCorrectOpt = opt.id === activeQuestion.correctOptionId;
                let stateAttr = "idle";
                if (checked) {
                  if (isCorrectOpt) stateAttr = "correct";
                  else if (isSelected) stateAttr = "incorrect";
                } else if (isSelected) {
                  stateAttr = "selected";
                }
                return (
                  <label
                    key={opt.id}
                    className="learn-option"
                    data-state={stateAttr}
                  >
                    <input
                      type="radio"
                      name={`quiz-${activeQuestion.id}`}
                      value={opt.id}
                      checked={isSelected}
                      onChange={() => setSelectedOption(opt.id)}
                    />
                    <span className="learn-option-text">
                      {activeQuestion.questionKind !== "english-to-filipino" && <strong>{opt.english}</strong>}
                      {activeQuestion.questionKind === "english-to-filipino"
                        ? <strong lang="fil">{opt.filipino}</strong>
                        : activeQuestion.questionKind !== "filipino-to-english" &&
                          <span className="filipino-muted" lang="fil">{opt.filipino}</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            {checked && (
              <div
                className="learn-feedback"
                data-correct={
                  selectedOption === activeQuestion.correctOptionId
                    ? "true"
                    : "false"
                }
                role="status"
                aria-live="polite"
              >
                {selectedOption === activeQuestion.correctOptionId ? (
                  <CheckCircle2 size={20} aria-hidden="true" />
                ) : (
                  <XCircle size={20} aria-hidden="true" />
                )}
                <div>
                  <strong>
                    {selectedOption === activeQuestion.correctOptionId
                      ? "Correct"
                      : "Not quite — review this meaning"}
                  </strong>
                  <p>{activeQuestion.explanation}</p>
                  <Link
                    href={`/dictionary/${encodeURIComponent(activeQuestion.conceptId)}?from=learn&lesson=${lesson.id}${lesson.fixtureMode ? "&fixture=1" : ""}`}
                    className="learn-inline-link"
                  >
                    Inspect in Dictionary
                  </Link>
                </div>
              </div>
            )}

            <div className="learn-nav-footer">
              {!checked ? (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!selectedOption}
                  onClick={handleCheckAnswer}
                >
                  <span>Check answer</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleNextQuestion}
                >
                  <span>
                    {quizIdx + 1 < quizQueue.length
                      ? "Next question"
                      : "Finish"}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="learn-panel" aria-labelledby="complete-title">
            <div className="learn-complete-head">
              <CheckCircle2 size={32} className="learn-complete-icon" aria-hidden="true" />
              <div>
                <p className="eyebrow">{lesson.title}</p>
                <h2 id="complete-title" ref={stageHeadingRef} tabIndex={-1}>
                  {missedIds.length === 0
                    ? "Lesson complete — all caught up"
                    : "Round complete — items ready for review"}
                </h2>
              </div>
            </div>

            <p className="learn-score-summary">
              Daily goal reached &middot; {streak}-day streak
              <br />
              Round score:{" "}
              <strong>
                {sessionCorrectIds.length}/{quizQueue.length}
              </strong>{" "}
              · Best full quiz score:{" "}
              <strong>
                {bestScore}/{lesson.questions.length}
              </strong>
              {completionsCount === 1
                ? " · Lesson completion recorded once (retries do not double-count)."
                : ""}
            </p>

            {missedIds.length > 0 && (
              <div className="learn-missed-box" role="note">
                <AlertCircle size={18} aria-hidden="true" />
                <div>
                  <strong>Missed items to review:</strong>
                  <ul>
                    {missedIds.map((id) => {
                      const c = lesson.concepts.find((x) => x.id === id);
                      if (!c) return null;
                      return (
                        <li key={id}>
                          {c.english}{" "}
                          <span lang="fil">({c.filipino})</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}

            <div className="learn-actions">
              {reviewQuestions.length > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => startQuiz(reviewQuestions, true)}
                >
                  <RotateCcw size={18} aria-hidden="true" />
                  <span>Retry missed items ({reviewQuestions.length})</span>
                </button>
              )}
              <button
                type="button"
                className={reviewQuestions.length > 0 ? "btn-secondary" : "btn-primary"}
                onClick={() => setPhase("overview")}
              >
                <span>Back to lesson overview</span>
              </button>
              {nextLesson && (
                <Link href={lessonHref(nextLesson.id)} className="btn-primary">
                  Next lesson &middot; {nextLesson.title} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
              {finished === unit.length && <strong role="status">Unit complete &middot; {lesson.unitTitle}</strong>}
              <Link href={lesson.fixtureMode ? "/dictionary?fixture=1" : "/dictionary"} className="btn-secondary">
                <BookOpen size={16} aria-hidden="true" />
                <span>Explore Dictionary</span>
              </Link>
            </div>
          </section>
        )}
      </main>
    </>
  );
}

function Flashcards({ concepts }: { concepts: LessonConcept[] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const card = concepts[index];
  return (
    <details className="practice-deck">
      <summary>Practice flashcards (unscored)</summary>
      <div aria-live="polite" aria-atomic="true">
        <p className="eyebrow">Card {index + 1} of {concepts.length}</p>
        <h3>{card.english}</h3>
        {revealed && <><strong lang="fil">{card.filipino}</strong><p>{card.definition}</p></>}
      </div>
      <button type="button" className="btn-secondary" onClick={() => setRevealed(!revealed)}>
        {revealed ? "Hide answer" : "Reveal answer"}
      </button>
      <button type="button" className="btn-primary" onClick={() => {
        setIndex((index + 1) % concepts.length);
        setRevealed(false);
      }}>
        {index === concepts.length - 1 ? "First card" : "Next card"}
      </button>
    </details>
  );
}
