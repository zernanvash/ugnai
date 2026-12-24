"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  Info,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
} from "lucide-react";
import { CameraSessionController } from "../../lib/motion/cameraLifecycle";
import { SharedMotionExtractor } from "../../lib/motion/mediapipe";
import {
  assessLiveFraming,
  evaluatePracticeAttempt,
  type FramingStatus,
  type PracticeFeedback,
} from "../../lib/motion/practiceCoach";
import { measureHand } from "../../lib/motion/measureHand";
import { normalizeClip } from "../../lib/motion/normalize";
import type { MotionClip, RawLandmarkFrame } from "../../lib/motion/types";
import { HabiPlayer } from "./HabiPlayer";

const CAPTURE_DURATION_MS = 2500;

type PracticePhase =
  | "consent"
  | "loading"
  | "framing"
  | "countdown"
  | "capturing"
  | "result"
  | "denied"
  | "error";

export function PracticeStudio({
  conceptId,
  english,
  filipino,
  back,
}: {
  conceptId: string;
  english: string;
  filipino: string;
  back: string;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<PracticePhase>("consent");
  const [autoCoachEnabled, setAutoCoachEnabled] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [framing, setFraming] = useState<FramingStatus>({
    ready: false,
    code: "no_frame",
    cueFil: "Naghihintay sa camera…",
    cueEn: "Waiting for camera frame…",
  });
  const [countdownNum, setCountdownNum] = useState(3);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [reference, setReference] = useState<MotionClip | null>(null);
  const [observed, setObserved] = useState<ReturnType<typeof measureHand>>(null);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const controllerRef = useRef<CameraSessionController<MediaStream, SharedMotionExtractor> | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<PracticePhase>("consent");
  const capturedFramesRef = useRef<RawLandmarkFrame[]>([]);
  const captureStartMsRef = useRef<number>(0);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoCoachRef = useRef(true);
  const lastFrameCheckMsRef = useRef(0);

  phaseRef.current = phase;
  autoCoachRef.current = autoCoachEnabled;

  const stopCameraAndTracker = useCallback((disposeController = false) => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (disposeController) {
      controllerRef.current?.dispose();
    } else {
      controllerRef.current?.stop();
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Create a fresh lifecycle controller per mount (React 19 Strict Mode safe)
  // and guarantee camera tracks are released on unmount or page navigation
  useEffect(() => {
    const controller = new CameraSessionController<MediaStream, SharedMotionExtractor>();
    controllerRef.current = controller;
    setReady(true);
    const handlePageHide = () => {
      stopCameraAndTracker(false);
      setPhase("consent");
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      stopCameraAndTracker(false);
      controller.dispose();
    };
  }, [stopCameraAndTracker]);

  const finishCapture = useCallback(() => {
    const frames = capturedFramesRef.current;
    setCaptureProgress(100);
    if (autoCoachRef.current) {
      const result = evaluatePracticeAttempt(conceptId, frames);
      setFeedback(result);
      if (result.outcome !== "unclear" && result.activeHand !== "none") {
        const clip = normalizeClip(frames, { fps: frames.length / (CAPTURE_DURATION_MS / 1000),
          source: "webcam", mirrored: true });
        setObserved(measureHand(clip.frames, result.activeHand));
      } else {
        setObserved(null);
      }
    } else {
      setFeedback(null);
    }
    // Discard raw landmarks immediately after local evaluation
    capturedFramesRef.current = [];
    setPhase("result");
  }, [conceptId]);

  const startTrackingLoop = useCallback((sessionToken: number) => {
    const loop = (now: number) => {
      const controller = controllerRef.current;
      if (!controller || !controller.isCurrent(sessionToken)) {
        return;
      }
      rafRef.current = requestAnimationFrame(loop);
      const video = videoRef.current;
      const extractor = controller.extractor;
      if (
        !video ||
        !extractor ||
        video.readyState < 2 ||
        (phaseRef.current !== "framing" &&
          phaseRef.current !== "countdown" &&
          phaseRef.current !== "capturing")
      ) {
        return;
      }

      // Throttle inference to ~18-20 fps to stay lightweight on laptops/phones
      if (now - lastFrameCheckMsRef.current < 50) return;
      lastFrameCheckMsRef.current = now;

      let raw: RawLandmarkFrame | null = null;
      try {
        raw = extractor.detectFrame(video, now);
      } catch {
        return;
      }

      if (!controller.isCurrent(sessionToken)) return;

      if (phaseRef.current === "framing" || phaseRef.current === "countdown") {
        setFraming(assessLiveFraming(raw));
      } else if (phaseRef.current === "capturing") {
        capturedFramesRef.current.push(raw);
        const elapsed = now - captureStartMsRef.current;
        const pct = Math.min(100, Math.round((elapsed / CAPTURE_DURATION_MS) * 100));
        setCaptureProgress(pct);
        if (elapsed >= CAPTURE_DURATION_MS) {
          finishCapture();
        }
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [finishCapture]);

  async function enableCamera() {
    setErrorMessage("");
    setFeedback(null);
    setPhase("loading");

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setErrorMessage("Camera access requires HTTPS or localhost. Open this page in a supported browser on a secure connection.");
      setPhase("denied");
      return;
    }

    stopCameraAndTracker(false);
    const controller = controllerRef.current;
    if (!controller) return;

    const result = await controller.start({
      requestStream: () =>
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        }),
      createExtractor: () => new SharedMotionExtractor(),
      extractorConfig: {
        enableFace: false,
        mirrored: true,
        minDetectionConfidence: 0.45,
        minTrackingConfidence: 0.45,
      },
    });

    if (result.status === "cancelled" || !controller.isCurrent(result.token)) {
      return;
    }

    if (result.status === "denied") {
      const name = result.error instanceof Error ? result.error.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setErrorMessage(
          "Camera permission was denied. Open the site settings beside the address bar, allow Camera, then try again.",
        );
      } else {
        setErrorMessage(
          "Could not start the camera. Check that no other app is using it, or continue camera-free.",
        );
      }
      setPhase("denied");
      return;
    }

    if (result.status === "extractor_error") {
      setErrorMessage(
        "Could not load the local motion tracker. You can still watch Habi camera-free.",
      );
      setPhase("error");
      return;
    }

    setPhase("framing");
  }

  // React may commit the preview after the next animation frame. Bind only
  // once it exists, and keep the same stream through countdown and retry.
  const showPreview = phase === "framing" || phase === "countdown" ||
    phase === "capturing" || phase === "result";
  useEffect(() => {
    const controller = controllerRef.current;
    const video = videoRef.current;
    const stream = controller?.stream;
    if (!showPreview || !controller || !stream || !video) return;
    const token = controller.currentToken;
    const current = () => controller.isCurrent(token) && video.srcObject === stream;
    const fail = () => {
      if (!current()) return;
      stopCameraAndTracker(false);
      setErrorMessage("Camera preview stopped. Check your camera connection and try again.");
      setPhase("error");
    };
    const track = stream.getVideoTracks()[0];
    track?.addEventListener("ended", fail);
    video.srcObject = stream;
    const timeout = window.setTimeout(fail, 12000);
    video.play().then(() => {
      window.clearTimeout(timeout);
      if (current()) startTrackingLoop(token);
    }, fail);
    return () => {
      window.clearTimeout(timeout);
      track?.removeEventListener("ended", fail);
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [showPreview, startTrackingLoop, stopCameraAndTracker]);

  function startAttempt() {
    capturedFramesRef.current = [];
    setFeedback(null);
    setCaptureProgress(0);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      captureStartMsRef.current = performance.now();
      setPhase("capturing");
      return;
    }

    setCountdownNum(3);
    setPhase("countdown");
    let count = 3;
    countdownTimerRef.current = setInterval(() => {
      count -= 1;
      if (count <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        captureStartMsRef.current = performance.now();
        setPhase("capturing");
      } else {
        setCountdownNum(count);
      }
    }, 850);
  }

  function cancelAttempt() {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    capturedFramesRef.current = [];
    setCaptureProgress(0);
    setPhase("framing");
  }

  const pilotHand = reference && phase === "result" && observed && feedback
    ? measureHand(reference.frames, "left") ?? measureHand(reference.frames, "right") : null;

  function handleClose() {
    stopCameraAndTracker(true);
    router.replace(back);
  }

  return (
    <section
      className="practice-studio"
      aria-labelledby="practice-heading"
    >
      <div className="practice-head">
        <div>
          <span className="practice-pilot-tag">Experimental Camera Pilot</span>
          <h1 id="practice-heading">
            Practice: {english}{" "}
            <span lang="fil" className="term-fil">
              {filipino}
            </span>
          </h1>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={!ready}
          onClick={handleClose}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to entry</span>
        </button>
      </div>

      <div className="practice-mode-bar">
        <label className="practice-toggle-label">
          <input
            type="checkbox"
            checked={autoCoachEnabled}
            onChange={(e) => setAutoCoachEnabled(e.target.checked)}
          />
          <span>
            Enable experimental movement cue (checks hand height, open fingers, and
            wave sweep)
          </span>
        </label>
      </div>

      {phase === "consent" && (
        <div className="practice-consent-card">
          <div className="practice-privacy-note">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <strong>Processed only on your device</strong>
              <p>
                UGN.AI uses video only (no microphone). Your camera feed and hand
                landmarks stay in browser memory and are never recorded, saved, or
                uploaded.
              </p>
            </div>
          </div>

          <div className="practice-consent-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={!ready}
              onClick={enableCamera}
            >
              <Camera size={16} aria-hidden="true" />
              <span>{ready ? "Allow camera & start framing" : "Preparing practice..."}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!ready}
              onClick={handleClose}
            >
              <span>Continue without camera</span>
            </button>
          </div>
        </div>
      )}

      {phase === "loading" && (
        <div className="practice-state-card" role="status" aria-live="polite">
          <p>Starting camera and loading local hand tracker…</p>
          <button type="button" className="btn-secondary" onClick={handleClose}>
            Cancel
          </button>
        </div>
      )}

      {(phase === "denied" || phase === "error") && (
        <div className="practice-state-card is-error" role="alert">
          <CameraOff size={22} aria-hidden="true" />
          <div>
            <strong>Camera unavailable</strong>
            <p>{errorMessage}</p>
          </div>
          <div className="practice-consent-actions">
            <button type="button" className="btn-primary" onClick={enableCamera}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Try camera again</span>
            </button>
            <button type="button" className="btn-secondary" onClick={handleClose}>
              <span>Return to reference</span>
            </button>
          </div>
        </div>
      )}

      {showPreview && (
        <div className="practice-grid">
          <div className="practice-pane">
            <h4 className="practice-pane-title">1. Watch Habi</h4>
            <HabiPlayer
              conceptId={conceptId}
              english={english}
              filipino={filipino}
              onPilotLoaded={setReference}
              compact
            />
          </div>

          <div className="practice-pane">
            <h4 className="practice-pane-title">2. Your Camera (Local Only)</h4>
            <div className="webcam-stage">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="webcam-video"
                aria-label="Live local webcam preview for sign practice"
              />
              <div className="webcam-guide-box" aria-hidden="true" />

              {phase === "countdown" && (
                <div
                  className="webcam-countdown"
                  role="status"
                  aria-live="assertive"
                >
                  <span>{countdownNum}</span>
                </div>
              )}

              {phase === "capturing" && (
                <div className="webcam-capture-bar" role="status" aria-live="polite">
                  <span>Signing now…</span>
                  <div className="capture-progress-track">
                    <div
                      className="capture-progress-fill"
                      style={{ width: `${captureProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {(phase === "framing" || phase === "countdown") && (
              <div
                className={"framing-banner" + (framing.ready ? " is-ready" : "")}
                role="status"
                aria-live="polite"
              >
                {framing.ready ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
                <div>
                  <strong lang="fil">{framing.cueFil}</strong>
                  <span>{framing.cueEn}</span>
                </div>
              </div>
            )}

            <div className="practice-actions-bar">
              {phase === "framing" && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={startAttempt}
                >
                  <Play size={16} aria-hidden="true" />
                  <span>Start 2.5s attempt</span>
                </button>
              )}

              {(phase === "countdown" || phase === "capturing") && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={cancelAttempt}
                >
                  <Square size={16} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}

              <button
                type="button"
                className="btn-quiet"
                onClick={handleClose}
              >
                <CameraOff size={16} aria-hidden="true" />
                <span>Turn off camera</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "result" && (
        <div
          className={
            "practice-result-card" +
            (feedback ? ` outcome-${feedback.outcome}` : " outcome-self")
          }
          role="region"
          aria-live="polite"
          aria-label="Practice feedback"
        >
          {feedback ? (
            <>
              <div className="result-head">
                {feedback.outcome === "close_match" ? (
                  <CheckCircle2 size={20} aria-hidden="true" />
                ) : feedback.outcome === "one_cue" ? (
                  <Info size={20} aria-hidden="true" />
                ) : (
                  <AlertCircle size={20} aria-hidden="true" />
                )}
                <div>
                  <h4>{feedback.headlineEn}</h4>
                  <p className="result-fil" lang="fil">
                    {feedback.headlineFil}
                  </p>
                </div>
              </div>
              {feedback.outcome === "close_match" ? (
                <ul className="result-matches" aria-label="Matched movements">
                  {["Hand height", "Open fingers", "Side-to-side wave"].map(label =>
                    <li key={label}><CheckCircle2 size={16} aria-hidden="true" />{label}</li>)}
                </ul>
              ) : null}
              <small>Experimental feedback &middot; Movement checks only</small>
              <details className="result-explanation">
                <summary>How it was checked</summary>
                <p>{feedback.detailEn}</p>
                <p lang="fil">{feedback.detailFil}</p>
                {feedback.checkedFeatures.length > 0 && (
                  <p>Checked features &middot; {feedback.checkedFeatures.join(" / ")}</p>
                )}
                {observed && pilotHand && (
                  <>
                    <strong>Wrist travel in shoulder widths</strong>
                    <p>You {observed.horizontalSpan.toFixed(2)} &middot; Habi {pilotHand.horizontalSpan.toFixed(2)}</p>
                    <p>We compared the middle 80% of horizontal positions during the longest tracked movement.
                      Different signers can have different ranges.</p>
                  </>
                )}
                <p>{feedback.replayHint}</p>
                <p className="result-disclaimer">{feedback.disclaimer}</p>
              </details>
            </>
          ) : (
            <>
              <h4>Self-practice complete</h4>
              <p>
                Automatic coaching is turned off. Replay Habi side-by-side to
                compare your hand height, handshape, and movement, or retry when
                ready.
              </p>
            </>
          )}
          <div className="result-actions">
            <button type="button" className="btn-primary" onClick={() => {
              setFeedback(null);
              setObserved(null);
              setPhase("framing");
            }}><RotateCcw size={16} aria-hidden="true" />Try again</button>
            <button type="button" className="btn-secondary" onClick={handleClose}>
              <Play size={16} aria-hidden="true" />Watch Habi
            </button>
            <button type="button" className="btn-quiet" onClick={() => {
              stopCameraAndTracker(true);
              router.replace("/dictionary");
            }}>Browse signs</button>
          </div>
        </div>
      )}
    </section>
  );
}
