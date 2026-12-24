"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Camera,
  CameraOff,
  Download,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { SharedMotionExtractor } from "../../../lib/motion/mediapipe";
import { LiveNormalizer, normalizeClip } from "../../../lib/motion/normalize";
import { OneEuroMotionFilter } from "../../../lib/motion/oneEuro";
import { SchoolboyRetargeter } from "../../../lib/motion/retargetThree";
import type { MotionClip, RawLandmarkFrame } from "../../../lib/motion/types";
import "../private-playback/viewer.css";

const FPS = 24;

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

function drawLiveSkeleton(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  raw: RawLandmarkFrame,
  mirrored: boolean,
) {
  const cw = canvas.clientWidth || 400;
  const ch = canvas.clientHeight || 400;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, cw, ch);

  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(cw / vw, ch / vh);
  const drawW = vw * scale;
  const drawH = vh * scale;
  const offX = (cw - drawW) / 2;
  const offY = (ch - drawH) / 2;

  const toPx = (pt: [number, number, number]): [number, number] => {
    const nx = mirrored ? 1 - pt[0] : pt[0];
    return [offX + nx * drawW, offY + pt[1] * drawH];
  };

  if (raw.pose && raw.pose.length >= 17) {
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2.5;
    for (const [a, b] of POSE_CONNECTIONS) {
      const [x1, y1] = toPx(raw.pose[a]);
      const [x2, y2] = toPx(raw.pose[b]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.fillStyle = "#4ade80";
    for (const idx of [0, 7, 8, 11, 12, 13, 14, 15, 16]) {
      const [x, y] = toPx(raw.pose[idx]);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const drawHand = (pts: [number, number, number][] | null, color: string) => {
    if (!pts || pts.length !== 21) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (const [a, b] of HAND_CONNECTIONS) {
      const [x1, y1] = toPx(pts[a]);
      const [x2, y2] = toPx(pts[b]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    for (const pt of pts) {
      const [x, y] = toPx(pt);
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawHand(raw.leftHand, "#38bdf8");
  drawHand(raw.rightHand, "#f59e0b");
}

export function MotionCaptureLab() {
  const [mode, setMode] = useState<"upload" | "webcam">("upload");
  const [enableFace, setEnableFace] = useState(true);
  const [mirrored, setMirrored] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);

  const [mpStatus, setMpStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mpMessage, setMpMessage] = useState("Click Initialize MediaPipe (local offline WASM + .task models).");

  const [glbName, setGlbName] = useState("");
  const [glbReady, setGlbReady] = useState(false);

  const [videoUrl, setVideoUrl] = useState("");
  const [videoName, setVideoName] = useState("");
  const [videoError, setVideoError] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);

  const [camActive, setCamActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<MotionClip | null>(null);
  const [playFrame, setPlayFrame] = useState(0);
  const [playingClip, setPlayingClip] = useState(false);
  const [liveStats, setLiveStats] = useState("No frames tracked yet.");

  const extractorRef = useRef<SharedMotionExtractor | null>(null);
  const retargeterRef = useRef<SchoolboyRetargeter | null>(null);
  const threeMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const webcamRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedRawRef = useRef<RawLandmarkFrame[]>([]);
  const clipRef = useRef<MotionClip | null>(null);
  const playFrameRef = useRef(0);
  const playingClipRef = useRef(false);
  const camActiveRef = useRef(false);
  const recordingRef = useRef(false);
  const mirroredRef = useRef(mirrored);
  const showSkeletonRef = useRef(showSkeleton);
  const videoUrlRef = useRef("");
  const liveNormalizerRef = useRef(new LiveNormalizer());
  const liveFilterRef = useRef(new OneEuroMotionFilter());
  const lastStatsUpdateRef = useRef(0);
  const playElapsedRef = useRef(0);
  const recordStartSecRef = useRef<number | null>(null);
  const inferenceBusyRef = useRef(false);
  const lastMediaTimeRef = useRef(-1);
  const perfRef = useRef({
    uniqueFrames: 0,
    duplicateSkipped: 0,
    latencies: [] as number[],
    windowStartMs: 0,
    windowFrames: 0,
    effFps: 0,
    frameSeq: 0,
  });
  const rvfcIdRef = useRef<number | null>(null);

  clipRef.current = clip;
  playFrameRef.current = playFrame;
  playingClipRef.current = playingClip;
  camActiveRef.current = camActive;
  recordingRef.current = recording;
  mirroredRef.current = mirrored;
  showSkeletonRef.current = showSkeleton;
  videoUrlRef.current = videoUrl;

  // Initialize Three.js WebGL stage for zero-Blender live Schoolboy reconstruction
  useEffect(() => {
    const container = threeMountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9c0be);
    // PerspectiveCamera (fov 34 deg) makes Z-axis depth reaches genuinely 3D with natural foreshortening!
    const initW = container.clientWidth || 400;
    const initH = container.clientHeight || 400;
    const cam = new THREE.PerspectiveCamera(34, initW / initH, 0.05, 50);
    cam.position.set(0, 1.40, 2.05);
    cam.lookAt(0, 1.34, 0);

    scene.add(new THREE.HemisphereLight(0xf6faf8, 0xb5c0bd, 1.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(-1.1, 2.3, 1.9);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xf2f7f5, 0.9);
    fill.position.set(1.3, 1.6, 1.3);
    scene.add(fill);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    sceneRef.current = scene;

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 400;
      const h = container.clientHeight || 400;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    });
    ro.observe(container);

    let raf = 0;
    let lastTs = performance.now();

    // Decoupled 60fps Three.js render loop (inference runs ONLY on unique video frames via rVFC!)
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (!camActiveRef.current && playingClipRef.current && clipRef.current && clipRef.current.frames.length > 0) {
        const frames = clipRef.current.frames;
        const maxT = frames[frames.length - 1]?.t || (frames.length - 1) / clipRef.current.fps;
        const duration = Math.max(0.1, maxT);
        playElapsedRef.current = (playElapsedRef.current + dt) % duration;
        // Find frame by actual recorded/extracted elapsed timestamp
        let idx = Math.floor(playFrameRef.current);
        if (idx >= frames.length || frames[idx].t > playElapsedRef.current) {
          // Loop wrap / seek backwards -> reset retargeter history so stale hand state never bleeds across loops
          retargeterRef.current?.reset();
          idx = 0;
        }
        while (idx + 1 < frames.length && frames[idx + 1].t <= playElapsedRef.current) {
          idx++;
        }
        playFrameRef.current = idx;
        setPlayFrame(idx);
        const f = frames[idx];
        retargeterRef.current?.applyFrame(f, clipRef.current.mirrored);
        const v = videoRef.current;
        if (v && v.readyState >= 1 && Math.abs(v.currentTime - f.t) > 0.04) {
          v.currentTime = f.t;
        }
      }

      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      extractorRef.current?.close();
      stopCamera();
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function initMediaPipe() {
    setMpStatus("loading");
    setMpMessage("Loading local MediaPipe WASM + .task models…");
    try {
      const ext = new SharedMotionExtractor();
      await ext.init({
        enableFace,
        mirrored: mode === "webcam" ? mirrored : false,
      });
      extractorRef.current = ext;
      setMpStatus("ready");
      setMpMessage(
        `Ready locally (Hands + Pose${enableFace ? " + Face blendshapes" : ""}). Zero external network calls.`,
      );
    } catch (err) {
      setMpStatus("error");
      setMpMessage(
        `Failed to initialize local MediaPipe: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    }
  }

  async function mountAvatarFromBuffer(buf: ArrayBuffer, label: string) {
    if (!sceneRef.current) return;
    setGlbName(label);
    const gltf = await new GLTFLoader().parseAsync(buf, "");
    const scene = sceneRef.current;
    const prev = scene.getObjectByName("UGNAI_AVATAR_ROOT");
    if (prev) scene.remove(prev);
    gltf.scene.name = "UGNAI_AVATAR_ROOT";
    scene.add(gltf.scene);
    retargeterRef.current = new SchoolboyRetargeter(gltf.scene);
    setGlbReady(true);
  }

  async function loadGlb(file: File | undefined) {
    if (!file) return;
    const buf = await file.arrayBuffer();
    await mountAvatarFromBuffer(buf, file.name);
  }

  async function loadBuiltInHabi() {
    const res = await fetch("/lab/UGNAI-Habi.glb");
    if (!res.ok) return;
    const buf = await res.arrayBuffer();
    await mountAvatarFromBuffer(buf, "UGNAI-Habi.glb (Fluid Rig)");
  }

  function loadVideo(file: File | undefined) {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setVideoError("");
    setClip(null);
    setPlayingClip(false);
    playElapsedRef.current = 0;
    retargeterRef.current?.reset();
  }

  async function runVideoExtraction() {
    if (!videoRef.current) return;
    if (videoError) return;
    if (!extractorRef.current?.isReady()) {
      await initMediaPipe();
    }
    if (!extractorRef.current?.isReady()) return;

    setExtracting(true);
    setExtractProgress(0);
    setPlayingClip(false);
    try {
      extractorRef.current.setMirrored(false);
      const result = await extractorRef.current.extractFromVideo(
        videoRef.current,
        FPS,
        (p) => setExtractProgress(Math.round(p * 100)),
      );
      setClip(result);
      setPlayFrame(0);
      retargeterRef.current?.reset();
      if (result.frames[0]) {
        retargeterRef.current?.applyFrame(result.frames[0], false);
      }
      setLiveStats(
        `Extracted ${result.summary.frameCount} frames (L: ${result.summary.leftTrackedFrames}, R: ${result.summary.rightTrackedFrames}, Face: ${result.summary.faceTrackedFrames}).`,
      );
    } catch (err) {
      setVideoError(
        err instanceof Error ? err.message : "Could not extract motion from this video.",
      );
    } finally {
      setExtracting(false);
    }
  }

  function scheduleWebcamInference(video: HTMLVideoElement) {
    const processUniqueFrame = (nowMs: number, mediaTimeSec: number) => {
      if (!camActiveRef.current) return;
      const perf = perfRef.current;

      // Guard repeated media timestamps (never re-run MediaPipe on duplicate frames)
      if (mediaTimeSec <= lastMediaTimeRef.current + 1e-5) {
        perf.duplicateSkipped++;
      } else if (!inferenceBusyRef.current && video.readyState >= 2 && extractorRef.current?.isReady()) {
        lastMediaTimeRef.current = mediaTimeSec;
        inferenceBusyRef.current = true;
        try {
          const t0 = performance.now();
          perf.frameSeq++;
          // Adaptive face cadence: if recent p95 latency > 28ms, run FaceLandmarker every 2nd frame
          const recentP95 =
            perf.latencies.length >= 10
              ? [...perf.latencies].sort((a, b) => a - b)[Math.floor(perf.latencies.length * 0.95)]
              : 0;
          const skipFace = recentP95 > 28 && perf.frameSeq % 2 === 1;

          const raw = extractorRef.current.detectFrame(video, Math.round(nowMs), {
            skipFace,
            mediaTimeSec,
          });
          if (recordingRef.current) {
            if (recordStartSecRef.current === null) recordStartSecRef.current = mediaTimeSec;
            recordedRawRef.current.push({
              ...raw,
              t: Math.max(0, mediaTimeSec - recordStartSecRef.current),
            });
          }

          // O(1) incremental normalization + One Euro adaptive filter (replaces 12-frame rolling window!)
          const normFrame = liveNormalizerRef.current.normalize(raw, mirroredRef.current);
          const smoothFrame = liveFilterRef.current.filter(normFrame);
          retargeterRef.current?.applyFrame(smoothFrame, mirroredRef.current);

          if (overlayCanvasRef.current) {
            if (showSkeletonRef.current) {
              drawLiveSkeleton(overlayCanvasRef.current, video, raw, mirroredRef.current);
            } else {
              const ctx = overlayCanvasRef.current.getContext("2d");
              ctx?.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
            }
          }

          const elapsedMs = performance.now() - t0;
          perf.uniqueFrames++;
          perf.windowFrames++;
          perf.latencies.push(elapsedMs);
          if (perf.latencies.length > 60) perf.latencies.shift();
          if (perf.windowStartMs === 0) perf.windowStartMs = nowMs;
          const winSec = (nowMs - perf.windowStartMs) / 1000;
          if (winSec >= 1.0) {
            perf.effFps = perf.windowFrames / winSec;
            perf.windowStartMs = nowMs;
            perf.windowFrames = 0;
          }

          if (nowMs - lastStatsUpdateRef.current > 250) {
            lastStatsUpdateRef.current = nowMs;
            const sorted = [...perf.latencies].sort((a, b) => a - b);
            const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? elapsedMs;
            const report = retargeterRef.current?.getLastConstraintReport();
            const reviewTag = report?.uncertain
              ? ` · ⚠ Review (${report.reasons.join(", ")})`
              : "";
            setLiveStats(
              `${perf.effFps.toFixed(1)} fps · p95 ${p95.toFixed(1)}ms · dup ${perf.duplicateSkipped} · Pose ${(raw.confidence.pose * 100).toFixed(0)}% · L ${(raw.confidence.left * 100).toFixed(0)}% · R ${(raw.confidence.right * 100).toFixed(0)}%${reviewTag}`,
            );
          }
        } catch {
          // Ignore transient MediaPipe frame errors during stream teardown
        } finally {
          inferenceBusyRef.current = false;
        }
      }

      if (!camActiveRef.current) return;
      const vidWithRvfc = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (
          cb: (now: number, meta: { mediaTime: number }) => void,
        ) => number;
      };
      if (typeof vidWithRvfc.requestVideoFrameCallback === "function") {
        rvfcIdRef.current = vidWithRvfc.requestVideoFrameCallback((n, meta) => {
          processUniqueFrame(n, meta.mediaTime);
        });
      } else {
        rvfcIdRef.current = requestAnimationFrame((n) => {
          processUniqueFrame(n, video.currentTime);
        });
      }
    };

    const vidWithRvfc = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (
        cb: (now: number, meta: { mediaTime: number }) => void,
      ) => number;
    };
    if (typeof vidWithRvfc.requestVideoFrameCallback === "function") {
      rvfcIdRef.current = vidWithRvfc.requestVideoFrameCallback((n, meta) => {
        processUniqueFrame(n, meta.mediaTime);
      });
    } else {
      rvfcIdRef.current = requestAnimationFrame((n) => {
        processUniqueFrame(n, video.currentTime);
      });
    }
  }

  async function startCamera() {
    if (!extractorRef.current?.isReady()) {
      await initMediaPipe();
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
    streamRef.current = stream;
    if (webcamRef.current) {
      webcamRef.current.srcObject = stream;
      await webcamRef.current.play();
    }
    extractorRef.current?.setMirrored(mirrored);
    extractorRef.current?.resetTrackingState();
    liveNormalizerRef.current.reset();
    liveFilterRef.current.reset();
    retargeterRef.current?.reset();
    lastMediaTimeRef.current = -1;
    perfRef.current = {
      uniqueFrames: 0,
      duplicateSkipped: 0,
      latencies: [],
      windowStartMs: 0,
      windowFrames: 0,
      effFps: 0,
      frameSeq: 0,
    };
    camActiveRef.current = true;
    setCamActive(true);
    if (webcamRef.current) {
      scheduleWebcamInference(webcamRef.current);
    }
  }

  function stopCamera() {
    setRecording(false);
    camActiveRef.current = false;
    setCamActive(false);
    if (rvfcIdRef.current !== null && webcamRef.current) {
      const vidWithRvfc = webcamRef.current as HTMLVideoElement & {
        cancelVideoFrameCallback?: (id: number) => void;
      };
      if (typeof vidWithRvfc.cancelVideoFrameCallback === "function") {
        try {
          vidWithRvfc.cancelVideoFrameCallback(rvfcIdRef.current);
        } catch {}
      } else {
        cancelAnimationFrame(rvfcIdRef.current);
      }
      rvfcIdRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (webcamRef.current) webcamRef.current.srcObject = null;
  }

  function toggleRecord() {
    if (!recording) {
      recordedRawRef.current = [];
      recordStartSecRef.current = null;
      setRecording(true);
    } else {
      setRecording(false);
      if (recordedRawRef.current.length > 0) {
        const first = recordedRawRef.current[0];
        const built = normalizeClip(recordedRawRef.current, {
          fps: FPS,
          mirrored,
          source: "webcam",
          videoWidth: first?.videoWidth,
          videoHeight: first?.videoHeight,
        });
        setClip(built);
        setPlayFrame(0);
        playElapsedRef.current = 0;
        stopCamera();
      }
    }
  }

  function downloadMotionJson() {
    if (!clip) return;
    const blob = new Blob([JSON.stringify(clip)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ugnai-motion-${clip.source}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <main className="private-lab">
      <section className="private-banner" aria-label="Zero-Blender Motion Capture Lab">
        <span className="private-pill">
          <ShieldAlert size={14} aria-hidden="true" />
          <span>Private local lab · Zero Blender · Shared MediaPipe Core</span>
        </span>
        <h1>Shared MediaPipe Motion Capture &amp; 3D Reconstruction</h1>
        <p>
          Recycles one browser-side MediaPipe extractor (<code>apps/web/lib/motion/</code>)
          for both <strong>simple video uploads</strong> and <strong>live webcam practice</strong>.
          MediaPipe models run locally from <code>/mediapipe/</code>; raw video never leaves this
          device. AI tracking does not establish linguistic validation.
        </p>
      </section>

      <section className="file-loaders" aria-label="Setup controls">
        <div className="file-card">
          <label>1. Shared MediaPipe Core (Offline Local)</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="lab-btn"
              onClick={initMediaPipe}
              disabled={mpStatus === "loading"}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>{mpStatus === "ready" ? "Re-init MediaPipe" : "Initialize MediaPipe"}</span>
            </button>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={enableFace}
                onChange={(e) => setEnableFace(e.target.checked)}
              />
              Face blendshapes
            </label>
          </div>
          <span
            className="file-status"
            data-state={mpStatus === "ready" ? "loaded" : mpStatus === "error" ? "error" : "idle"}
          >
            {mpMessage}
          </span>
        </div>

        <div className="file-card">
          <label htmlFor="pick-schoolboy-glb">2. 3D Signing Avatar (Habi Fluid Rig or Local GLB)</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="lab-btn" onClick={loadBuiltInHabi}>
              <Sparkles size={15} aria-hidden="true" />
              <span>Load Habi (Fluid Rig)</span>
            </button>
            <input
              id="pick-schoolboy-glb"
              type="file"
              accept=".glb,.gltf"
              onChange={(e) => loadGlb(e.target.files?.[0])}
            />
          </div>
          <span className="file-status" data-state={glbReady ? "loaded" : "idle"}>
            {glbReady ? `${glbName} — Ready for zero-Blender retargeting` : "Click Load Habi or select any local .glb avatar."}
          </span>
        </div>

        <div className="file-card">
          <label>3. Input Source Mode</label>
          <div className="btn-group">
            <button
              type="button"
              className="lab-btn"
              aria-pressed={mode === "upload"}
              onClick={() => {
                stopCamera();
                setMode("upload");
              }}
            >
              <Upload size={15} aria-hidden="true" />
              <span>Video Upload</span>
            </button>
            <button
              type="button"
              className="lab-btn"
              aria-pressed={mode === "webcam"}
              onClick={() => setMode("webcam")}
            >
              <Camera size={15} aria-hidden="true" />
              <span>Live Webcam</span>
            </button>
          </div>
          <span className="file-status">{liveStats}</span>
        </div>
      </section>

      <section className="compare-stages" aria-label="Private source and 3D avatar reconstruction">
        <div className="stage-card">
          <div className="stage-head">
            <h2>{mode === "upload" ? "Private Original Video" : "Private Live Webcam"}</h2>
            <span className="stage-meta">{mode === "upload" ? videoName || "No file" : camActive ? "Live" : "Stopped"}</span>
          </div>

          <div className="stage-viewport">
            {mode === "upload" ? (
              videoError ? (
                <div className="stage-empty" role="alert">
                  <strong>Video format not supported</strong>
                  <span>{videoError}</span>
                </div>
              ) : videoUrl ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  muted
                  playsInline
                  controls
                  preload="auto"
                  onError={() =>
                    setVideoError(
                      "This browser could not decode this video file. Try an H.264 MP4 or WebM clip.",
                    )
                  }
                />
              ) : (
                <div className="stage-empty">
                  <strong>Select any simple signing video</strong>
                  <span>Upper body + hands visible. No studio lighting or Blender needed.</span>
                </div>
              )
            ) : (
              <div style={{ position: "relative", width: "100%", height: "100%" }}>
                <video
                  ref={webcamRef}
                  muted
                  playsInline
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    transform: mirrored ? "scaleX(-1)" : "none",
                  }}
                />
                <canvas
                  ref={overlayCanvasRef}
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    pointerEvents: "none",
                  }}
                />
              </div>
            )}
          </div>

          <div className="cam-bar">
            {mode === "upload" ? (
              <>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  aria-label="Choose local video to reconstruct"
                  onChange={(e) => loadVideo(e.target.files?.[0])}
                />
                <button
                  type="button"
                  className="lab-btn"
                  disabled={!videoUrl || extracting}
                  onClick={runVideoExtraction}
                >
                  {extracting ? `Extracting (${extractProgress}%)…` : "Extract & Reconstruct"}
                </button>
              </>
            ) : (
              <>
                {!camActive ? (
                  <button type="button" className="lab-btn" onClick={startCamera}>
                    <Camera size={15} aria-hidden="true" />
                    <span>Start Camera</span>
                  </button>
                ) : (
                  <>
                    <button type="button" className="lab-btn" onClick={stopCamera}>
                      <CameraOff size={15} aria-hidden="true" />
                      <span>Stop Camera</span>
                    </button>
                    <button
                      type="button"
                      className="lab-btn"
                      aria-pressed={recording}
                      onClick={toggleRecord}
                    >
                      <span>{recording ? "Stop & Build Clip" : "Record MotionClip"}</span>
                    </button>
                  </>
                )}
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={mirrored}
                    onChange={(e) => {
                      setMirrored(e.target.checked);
                      extractorRef.current?.setMirrored(e.target.checked);
                      liveNormalizerRef.current.reset();
                      liveFilterRef.current.reset();
                      retargeterRef.current?.reset();
                    }}
                  />
                  Mirror selfie view
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={showSkeleton}
                    onChange={(e) => setShowSkeleton(e.target.checked)}
                  />
                  Body &amp; hand skeleton
                </label>
              </>
            )}
          </div>
        </div>

        <div className="stage-card">
          <div className="stage-head">
            <h2>Zero-Blender 3D Schoolboy Preview</h2>
            <span className="stage-meta">
              {camActive
                ? "Live tracking"
                : clip
                  ? `Frame ${Math.floor(playFrame) + 1}/${clip.frames.length}`
                  : "Waiting for motion"}
            </span>
          </div>
          <div className="stage-viewport">
            <div ref={threeMountRef} style={{ width: "100%", height: "100%" }} />
          </div>
          <div className="cam-bar">
            <button
              type="button"
              className="lab-btn"
              disabled={!clip}
              onClick={() => {
                if (camActive) stopCamera();
                setPlayingClip((p) => !p);
              }}
            >
              {playingClip ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              <span>{playingClip ? "Pause" : "Play Clip"}</span>
            </button>
            <button
              type="button"
              className="lab-btn"
              disabled={!clip}
              onClick={() => {
                if (camActive) stopCamera();
                retargeterRef.current?.reset();
                playElapsedRef.current = 0;
                setPlayFrame(0);
                setPlayingClip(true);
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Replay</span>
            </button>
            <button
              type="button"
              className="lab-btn"
              disabled={!clip}
              onClick={downloadMotionJson}
            >
              <Download size={15} aria-hidden="true" />
              <span>Export ugnai-motion-v1 JSON</span>
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
