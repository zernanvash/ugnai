"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Pause, Play, Radio, RotateCcw, Square, XCircle } from "lucide-react";
import { HabiPlayer } from "../../components/HabiPlayer";
import { CameraSessionController } from "../../../lib/motion/cameraLifecycle";
import {
  BoundedFrameBuffer,
  CausalAttemptSegmenter,
  FrameIngestionAdapter,
  assessTrackingQuality,
  type TrackingQualityReport,
} from "../../../lib/motion/liveRecognitionPipeline";
import {
  FakeMediaStream,
  FakeMediaTrack,
  FakeStreamExtractor,
  SimulatedFrameStreamer,
  buildSimulatedScenario,
  type SimulatedScenarioId,
} from "../../../lib/motion/liveStreamAdapter";
import {
  RecognitionWorkerClient,
  type RecognitionResultPayload,
  type WorkerLike,
} from "../../../lib/motion/recognitionWorkerClient";
import { buildSyntheticClip } from "../../../lib/motion/syntheticClips.mjs";
import type { MotionFrame } from "../../../lib/motion/types";
import styles from "./studio.module.css";

const LABELS: Record<string, string> = {
  hello: "Hello / Kumusta",
  thanks: "Thanks / Salamat",
  one: "One / Isa",
  two: "Two / Dalawa",
  three: "Three / Tatlo",
};

const FULL_CLIP_SAMPLES: Record<string, string> = {
  ...LABELS,
  ctrl_static_palm: "Unrelated motion",
  missing: "Tracking loss",
};

const STREAM_SCENARIOS: Record<SimulatedScenarioId, string> = {
  hello: "Hello / Kumusta",
  thanks: "Thanks / Salamat",
  one: "One / Isa",
  two: "Two / Dalawa",
  three: "Three / Tatlo",
  ctrl_static_palm: "Unrelated motion (static palm)",
  missing: "Tracking loss (< 8 frames)",
  idle_only: "Idle only (hands at rest)",
  held_handshape: "Held handshape (Two + rest)",
  leading_trailing_rest: "Leading & trailing rest (Hello)",
  mirrored: "Mirrored left-hand (Hello)",
  variable_fps: "Variable frame rate (Hello)",
  duplicate_timestamps: "Duplicate timestamps (Hello)",
  prolonged_gaps: "Prolonged gap (400 ms dropout)",
  two_adjacent_attempts: "Two adjacent attempts (Hello -> One)",
};

const REASONS: Record<string, string> = {
  invalid_query: "Too few continuous frames with visible hands.",
  max_distance: "Even the closest synthetic template is too far away.",
  tie: "Two candidates share the best score.",
  ambiguous_ratio: "The two closest candidates are too similar to choose.",
};

type StudioMode = "clip" | "stream";
type AttemptPhase =
  | "starting_worker"
  | "worker_error"
  | "waiting"
  | "capturing"
  | "analyzing"
  | "result"
  | "insufficient_tracking";

const PHASE_LABELS: Record<AttemptPhase, string> = {
  starting_worker: "Starting worker",
  worker_error: "Worker unavailable",
  waiting: "Waiting",
  capturing: "Capturing",
  analyzing: "Analyzing",
  result: "Result",
  insufficient_tracking: "Insufficient tracking",
};

function sampleClip(id: string) {
  const clip = buildSyntheticClip(id === "missing" ? "hello" : id, 0.35);
  if (id === "missing") {
    for (const frame of clip.frames.slice(5)) frame.rightHand = null;
  }
  return clip;
}

function HandPlot({
  frames,
  currentFrame,
}: {
  frames: readonly MotionFrame[];
  currentFrame: MotionFrame | null;
}) {
  const points = frames.flatMap((f) => [...(f.rightHand ?? []), ...(f.leftHand ?? [])]);
  const hasPoints = points.length > 0;
  const xs = hasPoints ? points.map((p) => p[0]) : [-5, 5];
  const ys = hasPoints ? points.map((p) => -p[2]) : [-4, 4];
  const left = Math.min(...xs) - 0.55;
  const top = Math.min(...ys) - 0.55;
  const width = Math.max(2, Math.max(...xs) - left + 0.55);
  const height = Math.max(2, Math.max(...ys) - top + 0.55);
  const current = currentFrame ?? frames[0] ?? null;

  return (
    <svg
      viewBox={[left, top, width, height].map((v) => v.toFixed(4)).join(" ")}
      role="img"
      aria-label="Front view of synthetic hand landmarks"
      className={styles.plot}
    >
      <path d="M-5 0H5" stroke="currentColor" opacity=".25" strokeDasharray=".12 .14" strokeWidth=".045" />
      {frames.map((f, i) => {
        const anchor = f.rightHand?.[0] ?? f.leftHand?.[0];
        return anchor ? (
          <circle key={i} cx={anchor[0].toFixed(4)} cy={(-anchor[2]).toFixed(4)} r=".075" opacity=".32" />
        ) : null;
      })}
      {current &&
        [current.leftHand, current.rightHand].map(
          (hand, side) =>
            hand && (
              <g key={side} stroke="currentColor" strokeWidth=".076" strokeLinejoin="round">
                {[[0, 5, 9, 13, 17, 0], ...[1, 5, 9, 13, 17].map((i) => [0, i, i + 1, i + 2, i + 3])].map(
                  (chain, i) => (
                    <polyline
                      key={i}
                      points={chain.map((j) => `${hand[j][0].toFixed(4)},${(-hand[j][2]).toFixed(4)}`).join(" ")}
                      fill="none"
                    />
                  ),
                )}
                {hand.map(([x, , z], i) => (
                  <circle key={i} cx={x.toFixed(4)} cy={(-z).toFixed(4)} r=".088" fill="white" />
                ))}
              </g>
            ),
        )}
      {(!current || (!current.rightHand && !current.leftHand)) && (
        <text textAnchor="middle" x={(left + width / 2).toFixed(4)} y={(top + height / 2).toFixed(4)} fontSize=".32">
          No hand tracked
        </text>
      )}
    </svg>
  );
}

function MotionPreview({ clip }: { clip: ReturnType<typeof sampleClip> }) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = clip.frames.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setFrame((i) => (i + 1) % (last + 1)), 1000 / clip.fps);
    return () => clearInterval(timer);
  }, [playing, last, clip.fps]);

  const typedFrames = clip.frames as unknown as MotionFrame[];
  return (
    <>
      <HandPlot frames={typedFrames} currentFrame={typedFrames[frame] ?? null} />
      <div className={styles.row}>
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          type="button"
          aria-label="Replay"
          onClick={() => {
            setFrame(0);
            setPlaying(true);
          }}
        >
          <RotateCcw />
        </button>
        <input
          aria-label="Motion frame"
          type="range"
          min="0"
          max={last}
          value={frame}
          onChange={(e) => {
            setPlaying(false);
            setFrame(Number(e.target.value));
          }}
        />
        <span>
          {frame + 1}/{last + 1}
        </span>
      </div>
    </>
  );
}

export default function Studio() {
  const [mode, setMode] = useState<StudioMode>("clip");
  const [clipId, setClipId] = useState("hello");
  const [scenarioId, setScenarioId] = useState<SimulatedScenarioId>("hello");
  const [autoSegment, setAutoSegment] = useState(false);
  const [compare, setCompare] = useState(false);

  const [phase, setPhase] = useState<AttemptPhase>("starting_worker");
  const [streamActive, setStreamActive] = useState(false);
  const [streamFrame, setStreamFrame] = useState<MotionFrame | null>(null);
  const [streamFramesSeen, setStreamFramesSeen] = useState(0);
  const [bufferedCount, setBufferedCount] = useState(0);
  const [droppedOverflow, setDroppedOverflow] = useState(0);
  const [triggerNote, setTriggerNote] = useState<string>("full_clip");
  const [attemptHistory, setAttemptHistory] = useState<string[]>([]);

  const [quality, setQuality] = useState<TrackingQualityReport | null>(null);
  const [result, setResult] = useState<RecognitionResultPayload | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const workerClientRef = useRef<RecognitionWorkerClient | null>(null);
  const cameraControllerRef = useRef<CameraSessionController<FakeMediaStream, FakeStreamExtractor> | null>(null);
  const streamerRef = useRef<SimulatedFrameStreamer | null>(null);
  const ingestRef = useRef<FrameIngestionAdapter>(new FrameIngestionAdapter());
  const bufferRef = useRef<BoundedFrameBuffer>(new BoundedFrameBuffer(180));
  const segmenterRef = useRef<CausalAttemptSegmenter>(new CausalAttemptSegmenter());
  const manualCapturingRef = useRef(false);
  const autoSegmentRef = useRef(false);
  autoSegmentRef.current = autoSegment;

  const clip = useMemo(() => sampleClip(clipId), [clipId]);
  const scenario = useMemo(() => buildSimulatedScenario(scenarioId), [scenarioId]);

  const stopStreamResources = useCallback((cancelPendingScore = true) => {
    manualCapturingRef.current = false;
    if (streamerRef.current) {
      streamerRef.current.stop();
      streamerRef.current = null;
    }
    cameraControllerRef.current?.stop();
    ingestRef.current.reset();
    bufferRef.current.clear();
    segmenterRef.current.reset();
    if (cancelPendingScore) {
      workerClientRef.current?.cancelPending();
    }
    setStreamActive(false);
    setBufferedCount(0);
    setDroppedOverflow(0);
  }, []);

  // Initialize worker and lifecycle controller (React 19 Strict Mode safe)
  useEffect(() => {
    const controller = new CameraSessionController<FakeMediaStream, FakeStreamExtractor>();
    cameraControllerRef.current = controller;

    const rawWorker = new Worker(
      new URL("../../../lib/motion/recognitionWorker.mjs", import.meta.url),
      { type: "module" },
    ) as unknown as WorkerLike;
    const client = new RecognitionWorkerClient(rawWorker);
    workerClientRef.current = client;

    let alive = true;
    const templates = Object.keys(LABELS).flatMap((conceptId) =>
      [-1, 1].map((shift) => ({
        conceptId,
        frames: buildSyntheticClip(conceptId, shift).frames as unknown as MotionFrame[],
      })),
    );

    client
      .init(templates)
      .then(() => {
        if (alive) {
          setWorkerError(null);
          setPhase("waiting");
        }
      })
      .catch(() => {
        if (alive) {
          setWorkerError("Worker unavailable. Reload to retry.");
          setPhase("worker_error");
        }
      });

    const handleHiddenOrLeave = () => {
      if (document.hidden) {
        stopStreamResources(true);
        setPhase((prev) => (prev === "worker_error" || prev === "starting_worker" ? prev : "waiting"));
      }
    };
    const handlePageHide = () => {
      stopStreamResources(true);
    };

    document.addEventListener("visibilitychange", handleHiddenOrLeave);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", handleHiddenOrLeave);
      window.removeEventListener("pagehide", handlePageHide);
      stopStreamResources(true);
      controller.dispose();
      client.dispose();
      workerClientRef.current = null;
      cameraControllerRef.current = null;
    };
  }, [stopStreamResources]);

  const submitWindowForScoring = useCallback(
    async (frames: MotionFrame[], report: TrackingQualityReport, trigger: string, appendHistory = false) => {
      setQuality(report);
      setTriggerNote(trigger);

      if (report.qualityStatus === "insufficient") {
        setResult(null);
        setPhase("insufficient_tracking");
        if (appendHistory) {
          setAttemptHistory((prev) => [...prev, "Insufficient tracking"]);
        }
        return;
      }

      const client = workerClientRef.current;
      if (!client || !client.isReady) {
        setWorkerError("Worker unavailable. Reload to retry.");
        setPhase("worker_error");
        return;
      }

      setResult(null);
      setPhase("analyzing");
      const res = await client.score(frames);
      if (res.status === "cancelled") {
        return;
      }
      if (res.status === "error") {
        setWorkerError(res.error);
        setPhase("worker_error");
        return;
      }
      setResult(res.data);
      setPhase("result");
      if (appendHistory) {
        const label = res.data.decision.prediction
          ? LABELS[res.data.decision.prediction] ?? res.data.decision.prediction
          : "No prediction";
        setAttemptHistory((prev) => [...prev, label]);
      }
    },
    [],
  );

  const handleAnalyzeFullClip = useCallback(() => {
    const frames = clip.frames as unknown as MotionFrame[];
    const q = assessTrackingQuality(frames);
    // In full-clip mode, preserve exact existing behavior (always score via worker so invalid_query comes from V3)
    const client = workerClientRef.current;
    if (!client || !client.isReady) return;
    setQuality(q);
    setTriggerNote("full_clip");
    setResult(null);
    setPhase("analyzing");
    client.score(frames).then((res) => {
      if (res.status === "cancelled") return;
      if (res.status === "error") {
        setWorkerError(res.error);
        setPhase("worker_error");
        return;
      }
      setResult(res.data);
      setPhase(q.qualityStatus === "insufficient" ? "insufficient_tracking" : "result");
    });
  }, [clip]);

  const startSimulatedStream = useCallback(
    async (autoBeginManualCapture = false) => {
      stopStreamResources(true);
      setResult(null);
      setQuality(null);
      setStreamFrame(null);
      setStreamFramesSeen(0);
      setAttemptHistory([]);
      setPhase("waiting");

      const controller = cameraControllerRef.current;
      if (!controller) return;

      const activeScenario = buildSimulatedScenario(scenarioId);
      const streamer = new SimulatedFrameStreamer(activeScenario);
      streamerRef.current = streamer;

      const track = new FakeMediaTrack(`sim-${scenarioId}`, () => streamer.stop());
      const startRes = await controller.start({
        requestStream: async () => new FakeMediaStream([track]),
        createExtractor: () => new FakeStreamExtractor({ onClose: () => streamer.stop() }),
      });

      if (startRes.status !== "ready" || !controller.isCurrent(startRes.token)) {
        streamer.stop();
        return;
      }

      setStreamActive(true);
      if (autoBeginManualCapture && !autoSegmentRef.current) {
        manualCapturingRef.current = true;
        bufferRef.current.clear();
        setPhase("capturing");
      }

      streamer.start({
        onFrame: (packet) => {
          if (!controller.isCurrent(startRes.token)) return;
          const ingested = ingestRef.current.ingest(packet);
          setStreamFrame(ingested.frame);
          setStreamFramesSeen((c) => c + 1);
          if (!ingested.accepted) return;

          if (autoSegmentRef.current) {
            const ev = segmenterRef.current.push(
              ingested.frame,
              ingestRef.current.duplicateTimestampCount,
            );
            setBufferedCount(segmenterRef.current.bufferedFrames);
            if (ev.type === "started") {
              setPhase("capturing");
            } else if (ev.type === "attempt_ready" || ev.type === "insufficient_tracking") {
              void submitWindowForScoring(ev.frames, ev.quality, `auto:${ev.triggerReason}`, true);
            }
          } else if (manualCapturingRef.current) {
            bufferRef.current.push(ingested.frame);
            setBufferedCount(bufferRef.current.length);
            setDroppedOverflow(bufferRef.current.droppedOverflowFrames);
          }
        },
        onComplete: () => {
          if (!controller.isCurrent(startRes.token)) return;
          setStreamActive(false);
          if (autoSegmentRef.current) {
            const ev = segmenterRef.current.forceFinalize(
              "stream_end",
              ingestRef.current.duplicateTimestampCount,
            );
            setBufferedCount(0);
            if (ev.type === "attempt_ready" || ev.type === "insufficient_tracking") {
              void submitWindowForScoring(ev.frames, ev.quality, `auto:${ev.triggerReason}`, true);
            }
          } else if (manualCapturingRef.current) {
            manualCapturingRef.current = false;
            const frames = bufferRef.current.snapshot();
            const q = assessTrackingQuality(frames, ingestRef.current.duplicateTimestampCount);
            bufferRef.current.clear();
            setBufferedCount(0);
            void submitWindowForScoring(frames, q, "manual:stream_end", false);
          }
          controller.stop();
        },
      });
    },
    [scenarioId, stopStreamResources, submitWindowForScoring],
  );

  const handleBeginManualAttempt = useCallback(() => {
    if (!streamActive) {
      void startSimulatedStream(true);
      return;
    }
    workerClientRef.current?.cancelPending();
    bufferRef.current.clear();
    manualCapturingRef.current = true;
    setResult(null);
    setQuality(null);
    setBufferedCount(0);
    setDroppedOverflow(0);
    setPhase("capturing");
  }, [streamActive, startSimulatedStream]);

  const handleFinishAttempt = useCallback(() => {
    if (autoSegmentRef.current) {
      const ev = segmenterRef.current.forceFinalize(
        "manual_finish",
        ingestRef.current.duplicateTimestampCount,
      );
      setBufferedCount(0);
      if (ev.type === "attempt_ready" || ev.type === "insufficient_tracking") {
        void submitWindowForScoring(ev.frames, ev.quality, "auto:manual_fallback", true);
      } else {
        setPhase("waiting");
      }
      return;
    }
    if (!manualCapturingRef.current) return;
    manualCapturingRef.current = false;
    const frames = bufferRef.current.snapshot();
    const q = assessTrackingQuality(frames, ingestRef.current.duplicateTimestampCount);
    bufferRef.current.clear();
    setBufferedCount(0);
    void submitWindowForScoring(frames, q, "manual:finish", false);
  }, [submitWindowForScoring]);

  const handleCancelAttempt = useCallback(() => {
    manualCapturingRef.current = false;
    bufferRef.current.clear();
    segmenterRef.current.reset();
    workerClientRef.current?.cancelPending();
    setBufferedCount(0);
    setDroppedOverflow(0);
    setResult(null);
    setQuality(null);
    setPhase("waiting");
  }, []);

  const handleRetryStream = useCallback(() => {
    void startSimulatedStream(!autoSegmentRef.current);
  }, [startSimulatedStream]);

  const handleModeSwitch = useCallback(
    (nextMode: StudioMode) => {
      if (nextMode === mode) return;
      stopStreamResources(true);
      setCompare(false);
      setResult(null);
      setQuality(null);
      setStreamFrame(null);
      setStreamFramesSeen(0);
      setAttemptHistory([]);
      setPhase((prev) => (prev === "worker_error" || prev === "starting_worker" ? prev : "waiting"));
      setMode(nextMode);
    },
    [mode, stopStreamResources],
  );

  const prediction = result?.decision.prediction ?? null;
  const workerReady = phase !== "starting_worker" && phase !== "worker_error";
  const showHabiToggle = (mode === "clip" && clipId === "hello") || (mode === "stream" && scenarioId === "hello");
  const displayQuality =
    quality ??
    (mode === "clip" ? assessTrackingQuality(clip.frames as unknown as MotionFrame[]) : null);

  return (
    <main className={styles.studio}>
      <header>
        <strong>UGN.AI / Private lab</strong>
        <span>V3 · Synthetic only · No camera</span>
      </header>
      <h1>Recognition Studio</h1>
      <p>
        Explore generated motion and simulated timed streams without a camera. Synthetic samples test
        pipeline wiring only and cannot teach or validate FSL.
      </p>

      <div className={styles.modeBar} role="tablist" aria-label="Recognition Studio mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "clip"}
          className={mode === "clip" ? styles.tabActive : styles.tab}
          onClick={() => handleModeSwitch("clip")}
        >
          Full clip
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "stream"}
          className={mode === "stream" ? styles.tabActive : styles.tab}
          onClick={() => handleModeSwitch("stream")}
        >
          <Radio aria-hidden="true" /> Simulated stream
        </button>
      </div>

      <div className={styles.grid}>
        <section>
          {mode === "clip" ? (
            <>
              <label>
                Motion sample
                <select
                  value={clipId}
                  disabled={phase === "analyzing"}
                  onChange={(e) => {
                    workerClientRef.current?.cancelPending();
                    setResult(null);
                    setQuality(null);
                    setCompare(false);
                    setPhase(workerReady ? "waiting" : phase);
                    setClipId(e.target.value);
                  }}
                >
                  {Object.entries(FULL_CLIP_SAMPLES).map(([key, name]) => (
                    <option value={key} key={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <MotionPreview key={clipId} clip={clip} />
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={!workerReady || phase === "analyzing"}
                  onClick={handleAnalyzeFullClip}
                >
                  <Activity aria-hidden="true" /> Analyze
                </button>
                {showHabiToggle && (
                  <button type="button" aria-expanded={compare} onClick={() => setCompare(!compare)}>
                    {compare ? "Hide Habi" : "Compare with Habi"}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className={styles.streamBanner}>
                <span>Simulated timed frames · Hardware camera disabled</span>
                <span>{streamActive ? "Streaming" : "Idle"}</span>
              </div>
              <label>
                Simulated scenario
                <select
                  value={scenarioId}
                  onChange={(e) => {
                    stopStreamResources(true);
                    setResult(null);
                    setQuality(null);
                    setCompare(false);
                    setStreamFrame(null);
                    setStreamFramesSeen(0);
                    setAttemptHistory([]);
                    setPhase(workerReady ? "waiting" : phase);
                    setScenarioId(e.target.value as SimulatedScenarioId);
                  }}
                >
                  {Object.entries(STREAM_SCENARIOS).map(([key, name]) => (
                    <option value={key} key={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <p className={styles.caption}>{scenario.description}</p>

              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={autoSegment}
                  onChange={(e) => {
                    stopStreamResources(true);
                    setResult(null);
                    setQuality(null);
                    setAttemptHistory([]);
                    setPhase(workerReady ? "waiting" : phase);
                    setAutoSegment(e.target.checked);
                  }}
                />
                <span>Auto-segment attempts (experimental, opt-in)</span>
              </label>

              <HandPlot
                frames={streamFrame ? [streamFrame] : scenario.frames.slice(0, 1)}
                currentFrame={streamFrame}
              />

              <div className={styles.streamMeta}>
                <span>
                  Stream frame: {streamFramesSeen}/{scenario.frames.length}
                </span>
                <span>Buffer: {bufferedCount}/180</span>
              </div>

              <div className={styles.row}>
                {!autoSegment ? (
                  <>
                    {phase !== "capturing" ? (
                      <button
                        type="button"
                        className={styles.primary}
                        disabled={!workerReady || phase === "analyzing"}
                        onClick={handleBeginManualAttempt}
                      >
                        <Play aria-hidden="true" /> Start attempt
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.primary}
                        onClick={handleFinishAttempt}
                      >
                        <Square aria-hidden="true" /> Finish &amp; analyze
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={phase !== "capturing" && phase !== "analyzing"}
                      onClick={handleCancelAttempt}
                    >
                      <XCircle aria-hidden="true" /> Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!workerReady}
                      onClick={handleRetryStream}
                    >
                      <RotateCcw aria-hidden="true" /> Retry
                    </button>
                  </>
                ) : (
                  <>
                    {!streamActive ? (
                      <button
                        type="button"
                        className={styles.primary}
                        disabled={!workerReady}
                        onClick={() => void startSimulatedStream(false)}
                      >
                        <Radio aria-hidden="true" /> Start auto stream
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.primary}
                        onClick={handleFinishAttempt}
                      >
                        <Square aria-hidden="true" /> Finish now
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!streamActive && phase !== "capturing" && phase !== "analyzing"}
                      onClick={() => {
                        stopStreamResources(true);
                        setResult(null);
                        setQuality(null);
                        setPhase("waiting");
                      }}
                    >
                      <XCircle aria-hidden="true" /> Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!workerReady}
                      onClick={() => void startSimulatedStream(false)}
                    >
                      <RotateCcw aria-hidden="true" /> Retry
                    </button>
                  </>
                )}
              </div>
              {showHabiToggle && (
                <div className={styles.row}>
                  <button type="button" aria-expanded={compare} onClick={() => setCompare(!compare)}>
                    {compare ? "Hide Habi" : "Compare with Habi"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {compare && (
          <section className={styles.reference}>
            <h2>Habi · Hello</h2>
            <p>Private reference for visual comparison only. Excluded from scoring.</p>
            <HabiPlayer compact conceptId="hello" english="Hello" filipino="Kumusta" />
          </section>
        )}

        <section aria-live="polite">
          <div className={styles.statusRow}>
            <strong className={styles.badge} data-phase={phase}>
              {PHASE_LABELS[phase]}
            </strong>
            <span>{mode === "stream" ? (autoSegment ? "Auto-segment" : "Manual window") : "Full clip"}</span>
          </div>

          <h2>
            {phase === "worker_error"
              ? "Worker error"
              : phase === "insufficient_tracking"
                ? "Insufficient tracking"
                : phase === "capturing"
                  ? "Capturing attempt"
                  : phase === "analyzing"
                    ? "Analyzing window"
                    : result
                      ? prediction
                        ? LABELS[prediction]
                        : "No prediction"
                      : "Awaiting attempt"}
          </h2>

          <p>
            {workerError
              ? workerError
              : phase === "insufficient_tracking"
                ? displayQuality?.qualityReason ?? REASONS.invalid_query
                : phase === "capturing"
                  ? autoSegment
                    ? "Hands detected in signing space. Will finalize automatically on pause or manual Finish."
                    : "Buffering simulated frames. Click Finish & analyze or Cancel."
                  : phase === "analyzing"
                    ? "Scoring captured window in frozen V3 Web Worker."
                    : result
                      ? prediction
                        ? "Closest synthetic template match. Matcher output is not proof of correct signing."
                        : REASONS[result.decision.reason] ?? "Insufficient evidence for a match."
                      : mode === "clip"
                        ? "Analyze the full clip at any point in playback."
                        : "Start a simulated attempt to stream frames and score one window."}
          </p>

          {attemptHistory.length > 1 && (
            <p className={styles.caption}>
              Stream attempts ({attemptHistory.length}): {attemptHistory.join(" -> ")}
            </p>
          )}

          {displayQuality && (
            <div className={styles.qualityBox}>
              <h3>Tracking quality</h3>
              <p>
                Status: <strong>{displayQuality.qualityStatus}</strong> · Tracked{" "}
                {displayQuality.trackedFrames}/{displayQuality.observedFrames} frames · Longest run{" "}
                {displayQuality.longestContinuousRun} · Active hand: {displayQuality.activeHand}
              </p>
              <p className={styles.caption}>{displayQuality.qualityReason}</p>
            </div>
          )}

          <details className={styles.diagnostics}>
            <summary>Diagnostics &amp; candidate distances</summary>
            <dl className={styles.metrics}>
              <div>
                <dt>Observed frames</dt>
                <dd>{displayQuality?.observedFrames ?? 0}</dd>
              </div>
              <div>
                <dt>Capture duration</dt>
                <dd>{displayQuality ? `${displayQuality.captureDurationMs.toFixed(0)} ms` : "0 ms"}</dd>
              </div>
              <div>
                <dt>Gaps / duplicates</dt>
                <dd>
                  {displayQuality?.gapCount ?? 0} / {displayQuality?.duplicateTimestampCount ?? 0}
                </dd>
              </div>
              <div>
                <dt>Buffer overflow</dt>
                <dd>{droppedOverflow}</dd>
              </div>
              <div>
                <dt>Window trigger</dt>
                <dd>{triggerNote}</dd>
              </div>
              <div>
                <dt>Rejection reason</dt>
                <dd>{result ? (prediction ? "none" : result.decision.reason) : "n/a"}</dd>
              </div>
              <div>
                <dt>Worker compute</dt>
                <dd>{result ? `${result.workerMs.toFixed(2)} ms` : "n/a"}</dd>
              </div>
              <div>
                <dt>Worker round trip</dt>
                <dd>{result ? `${result.roundTripMs.toFixed(2)} ms` : "n/a"}</dd>
              </div>
            </dl>
            {result && !!result.ranked.length && (
              <>
                <p className={styles.caption}>Lower is closer. Distances are not probabilities or confidence.</p>
                <ol>
                  {result.ranked.map(({ conceptId, score }) => (
                    <li key={conceptId}>
                      {LABELS[conceptId]} <b>{score.toFixed(3)}</b>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </details>
        </section>
      </div>
    </main>
  );
}
