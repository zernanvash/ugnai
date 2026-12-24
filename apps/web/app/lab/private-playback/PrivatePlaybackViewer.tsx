"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldAlert,
  SkipBack,
  SkipForward,
} from "lucide-react";
import "./viewer.css";

const FPS = 24;
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25] as const;

type ClipKey = "THANK_YOU" | "HELLO";

const CLIPS: Record<
  ClipKey,
  { label: string; startFrame: number; endFrame: number; keyFrame: number; note: string }
> = {
  THANK_YOU: {
    label: "THANK_YOU (Frames 1–75)",
    startFrame: 1,
    endFrame: 75,
    keyFrame: 20,
    note: "Both arms tracked. Estimated depth and timing.",
  },
  HELLO: {
    label: "HELLO (Frames 76–150)",
    startFrame: 76,
    endFrame: 150,
    keyFrame: 95,
    note: "Left arm tracked only; right arm rests naturally. Estimated depth and timing.",
  },
};

type CamPreset = "front" | "profile" | "hands";

const CAM_PRESETS: Record<
  CamPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number]; scale: number }
> = {
  // Matches Blender SigningCam: Blender (0, -3.6, 1.44) Z-up -> Three.js (0, 1.44, 3.6) Y-up
  front: { label: "Front (Blender match)", pos: [0, 1.44, 3.6], target: [0, 1.44, 0], scale: 1.25 },
  profile: { label: "3/4 Profile", pos: [2.1, 1.46, 2.9], target: [0, 1.44, 0], scale: 1.25 },
  hands: { label: "Upper / Face Close", pos: [0, 1.56, 2.8], target: [0, 1.56, 0], scale: 0.72 },
};

export function PrivatePlaybackViewer() {
  const [clipKey, setClipKey] = useState<ClipKey>("THANK_YOU");
  const [frame, setFrame] = useState<number>(20);
  const [playing, setPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [camPreset, setCamPreset] = useState<CamPreset>("front");

  // Local file state (strictly in-memory, never uploaded)
  const [glbName, setGlbName] = useState<string>("");
  const [glbStatus, setGlbStatus] = useState<"idle" | "loaded" | "error">("idle");
  const [glbMessage, setGlbMessage] = useState<string>("Select UGNAI-Schoolboy.glb from this device.");
  const [actionNames, setActionNames] = useState<string[]>([]);
  const [selectedAction, setSelectedAction] = useState<string>("");
  const [morphNames, setMorphNames] = useState<string[]>([]);
  const [morphValues, setMorphValues] = useState<Record<string, number>>({});

  const [mp4Urls, setMp4Urls] = useState<Record<ClipKey, string>>({ THANK_YOU: "", HELLO: "" });
  const [mp4Names, setMp4Names] = useState<Record<ClipKey, string>>({ THANK_YOU: "", HELLO: "" });
  const [mp4Errors, setMp4Errors] = useState<Record<ClipKey, string>>({ THANK_YOU: "", HELLO: "" });

  const mountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Three.js mutable refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<THREE.AnimationClip[]>([]);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const rootModelRef = useRef<THREE.Object3D | null>(null);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const frameRef = useRef<number>(frame);
  const playingRef = useRef<boolean>(playing);
  const clipKeyRef = useRef<ClipKey>(clipKey);
  const speedRef = useRef<number>(speed);
  const loopRef = useRef<boolean>(loop);

  frameRef.current = frame;
  playingRef.current = playing;
  clipKeyRef.current = clipKey;
  speedRef.current = speed;
  loopRef.current = loop;

  const clipMeta = CLIPS[clipKey];

  const syncGlbAndVideoToFrame = useCallback((targetFrame: number, currentClip: ClipKey) => {
    const meta = CLIPS[currentClip];
    const clamped = Math.max(meta.startFrame, Math.min(meta.endFrame, targetFrame));

    // Exported GLB timing verified directly from binary header:
    // Frame 1 = 1/24s (0.041667s), Frame 150 = 150/24s (6.25s)
    const glbTime = clamped / FPS;
    if (mixerRef.current && activeActionRef.current) {
      activeActionRef.current.time = glbTime;
      mixerRef.current.update(0);
    }

    // Matched MP4 timing: 75-frame clip starts at t = 0 for startFrame
    const mp4Time = (clamped - meta.startFrame) / FPS;
    const vid = videoRef.current;
    if (vid && vid.readyState >= 1) {
      if (Math.abs(vid.currentTime - mp4Time) > 0.015) {
        vid.currentTime = mp4Time;
      }
    }
  }, []);

  // Initialize Three.js WebGL stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9c0be);

    const cam = new THREE.OrthographicCamera(-0.625, 0.625, 0.625, -0.625, 0.05, 50);
    const p = CAM_PRESETS.front;
    cam.position.set(...p.pos);
    cam.lookAt(...p.target);

    const hemi = new THREE.HemisphereLight(0xf6faf8, 0xb5c0bd, 2.0);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(-1.1, 2.3, 1.7);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xf2f7f5, 0.95);
    fill.position.set(1.3, 1.6, 1.3);
    scene.add(fill);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setGlbStatus("error");
      setGlbMessage("WebGL is unavailable in this browser context.");
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 400, container.clientHeight || 400, false);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    sceneRef.current = scene;
    cameraRef.current = cam;
    rendererRef.current = renderer;

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 400;
      const h = container.clientHeight || 400;
      renderer.setSize(w, h, false);
      const aspect = w / h;
      const half = CAM_PRESETS[camPreset].scale / 2;
      cam.left = -half * aspect;
      cam.right = half * aspect;
      cam.top = half;
      cam.bottom = -half;
      cam.updateProjectionMatrix();
    });
    ro.observe(container);

    let raf = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (playingRef.current) {
        const meta = CLIPS[clipKeyRef.current];
        let next = frameRef.current + dt * FPS * speedRef.current;
        if (next > meta.endFrame) {
          if (loopRef.current) {
            next = meta.startFrame + (next - meta.endFrame);
          } else {
            next = meta.endFrame;
            setPlaying(false);
          }
        }
        frameRef.current = next;
        setFrame(next);
        syncGlbAndVideoToFrame(next, clipKeyRef.current);
      }

      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update camera preset
  useEffect(() => {
    const cam = cameraRef.current;
    const container = mountRef.current;
    if (!cam || !container) return;
    const preset = CAM_PRESETS[camPreset];
    const aspect = (container.clientWidth || 400) / (container.clientHeight || 400);
    const half = preset.scale / 2;
    cam.left = -half * aspect;
    cam.right = half * aspect;
    cam.top = half;
    cam.bottom = -half;
    cam.position.set(...preset.pos);
    cam.lookAt(...preset.target);
    cam.updateProjectionMatrix();
  }, [camPreset]);

  // Apply selected signing action explicitly
  useEffect(() => {
    const mixer = mixerRef.current;
    if (!mixer || !selectedAction) return;
    const found = clipsRef.current.find((c) => c.name === selectedAction);
    if (!found) return;
    mixer.stopAllAction();
    const act = mixer.clipAction(found);
    act.play();
    act.paused = true;
    activeActionRef.current = act;
    syncGlbAndVideoToFrame(frameRef.current, clipKeyRef.current);
  }, [selectedAction, syncGlbAndVideoToFrame]);

  // Sync frame whenever user scrubs, steps, or switches clip
  useEffect(() => {
    syncGlbAndVideoToFrame(frame, clipKey);
  }, [frame, clipKey, syncGlbAndVideoToFrame]);

  // Apply synthetic facial shape key values
  useEffect(() => {
    for (const mesh of morphMeshesRef.current) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) continue;
      for (const [name, val] of Object.entries(morphValues)) {
        if (name in dict) {
          infl[dict[name]] = val;
        }
      }
    }
  }, [morphValues]);

  const mp4UrlsRef = useRef(mp4Urls);
  mp4UrlsRef.current = mp4Urls;

  // Revoke object URLs strictly on component unmount
  useEffect(() => {
    return () => {
      Object.values(mp4UrlsRef.current).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, []);

  async function handleGlbFile(file: File | undefined) {
    if (!file) return;
    setGlbName(file.name);
    setGlbStatus("idle");
    setGlbMessage("Loading local GLB in memory…");
    try {
      const buffer = await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(buffer, "");

      const scene = sceneRef.current;
      if (!scene) throw new Error("3D stage not initialized");

      if (rootModelRef.current) {
        scene.remove(rootModelRef.current);
      }
      scene.add(gltf.scene);
      rootModelRef.current = gltf.scene;

      // Collect facial morph targets
      const mMeshes: THREE.Mesh[] = [];
      const mNames: string[] = [];
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (m.morphTargetDictionary && m.morphTargetInfluences) {
            mMeshes.push(m);
            for (const key of Object.keys(m.morphTargetDictionary)) {
              if (!mNames.includes(key)) mNames.push(key);
            }
          }
        }
      });
      morphMeshesRef.current = mMeshes;
      setMorphNames(mNames);
      setMorphValues(Object.fromEntries(mNames.map((n) => [n, 0])));

      const mixer = new THREE.AnimationMixer(gltf.scene);
      mixerRef.current = mixer;
      clipsRef.current = gltf.animations;
      const names = gltf.animations.map((a) => a.name);
      setActionNames(names);

      // Explicitly prefer the signing action over the 2-frame Mixamo rest action
      const signingAction =
        names.find((n) => /THANK|HELLO|signing/i.test(n)) || names[0] || "";
      setSelectedAction(signingAction);

      setGlbStatus("loaded");
      setGlbMessage(
        `Loaded locally (${Math.round(file.size / 1024)} KB · ${names.length} actions · ${mNames.length} morphs).`,
      );
    } catch {
      setGlbStatus("error");
      setGlbMessage("Could not parse this file as a valid GLB/glTF avatar.");
    }
  }

  function handleMp4File(key: ClipKey, file: File | undefined) {
    if (!file) return;
    setMp4Urls((prev) => {
      if (prev[key]) URL.revokeObjectURL(prev[key]);
      return { ...prev, [key]: URL.createObjectURL(file) };
    });
    setMp4Names((prev) => ({ ...prev, [key]: file.name }));
    setMp4Errors((prev) => ({ ...prev, [key]: "" }));
  }

  function switchClip(nextClip: ClipKey) {
    setPlaying(false);
    setClipKey(nextClip);
    setFrame(CLIPS[nextClip].keyFrame);
  }

  function stepFrame(delta: -1 | 1) {
    setPlaying(false);
    setFrame((f) => {
      const snapped = Math.round(f) + delta;
      return Math.max(clipMeta.startFrame, Math.min(clipMeta.endFrame, snapped));
    });
  }

  function replayClip() {
    setFrame(clipMeta.startFrame);
    setPlaying(true);
  }

  // Keyboard shortcuts when not focused on a range/select/file input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        replayClip();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepFrame(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipKey]);

  const roundedFrame = Math.round(frame);
  const glbTimeSec = (roundedFrame / FPS).toFixed(2);
  const mp4TimeSec = ((roundedFrame - clipMeta.startFrame) / FPS).toFixed(2);
  const activeMp4Url = mp4Urls[clipKey];

  return (
    <main className="private-lab">
      <section className="private-banner" aria-label="Private local trial notice">
        <span className="private-pill">
          <ShieldAlert size={14} aria-hidden="true" />
          <span>Private · Unverified trial playback · Local device only</span>
        </span>
        <h1>Private Schoolboy Playback Inspector</h1>
        <p>
          Select local files from <code>output/blender/schoolboy/</code> on your device.
          Assets are decoded strictly in browser memory and never uploaded or added to the
          public dictionary. Timing and depth are estimates; linguistic validation requires
          separate Deaf FSL review.
        </p>
      </section>

      <section className="file-loaders" aria-label="Local file selection">
        <div className="file-card">
          <label htmlFor="pick-glb">1. Avatar GLB (UGNAI-Schoolboy.glb)</label>
          <input
            id="pick-glb"
            type="file"
            accept=".glb,.gltf"
            onChange={(e) => handleGlbFile(e.target.files?.[0])}
          />
          <span className="file-status" data-state={glbStatus}>
            {glbName ? `${glbName} — ${glbMessage}` : glbMessage}
          </span>
        </div>

        <div className="file-card">
          <label htmlFor="pick-ty">2. THANK_YOU MP4 (frames 1–75)</label>
          <input
            id="pick-ty"
            type="file"
            accept="video/mp4,video/webm"
            onChange={(e) => handleMp4File("THANK_YOU", e.target.files?.[0])}
          />
          <span
            className="file-status"
            data-state={mp4Errors.THANK_YOU ? "error" : mp4Names.THANK_YOU ? "loaded" : "idle"}
          >
            {mp4Errors.THANK_YOU || mp4Names.THANK_YOU || "Optional reference MP4 (local only)."}
          </span>
        </div>

        <div className="file-card">
          <label htmlFor="pick-hello">3. HELLO MP4 (frames 76–150)</label>
          <input
            id="pick-hello"
            type="file"
            accept="video/mp4,video/webm"
            onChange={(e) => handleMp4File("HELLO", e.target.files?.[0])}
          />
          <span
            className="file-status"
            data-state={mp4Errors.HELLO ? "error" : mp4Names.HELLO ? "loaded" : "idle"}
          >
            {mp4Errors.HELLO || mp4Names.HELLO || "Optional reference MP4 (local only)."}
          </span>
        </div>
      </section>

      <section className="lab-controls-top" aria-label="Clip and action selection">
        <div className="lab-cluster" role="group" aria-label="Trial clip window">
          {(["THANK_YOU", "HELLO"] as ClipKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className="lab-btn"
              aria-pressed={clipKey === key}
              onClick={() => switchClip(key)}
            >
              {CLIPS[key].label}
            </button>
          ))}
        </div>

        <div className="lab-cluster">
          <label htmlFor="select-action">Signing action</label>
          <select
            id="select-action"
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value)}
            disabled={actionNames.length === 0}
          >
            {actionNames.length === 0 ? (
              <option value="">Load GLB to select action</option>
            ) : (
              actionNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))
            )}
          </select>
        </div>
      </section>

      <section className="compare-stages" aria-label="Synchronized GLB and MP4 stages">
        <div className="stage-card">
          <div className="stage-head">
            <h2>3D GLB Avatar (Unverified)</h2>
            <span className="stage-meta">
              Frame {roundedFrame} · {glbTimeSec}s @ {FPS}fps
            </span>
          </div>
          <div className="stage-viewport">
            <div ref={mountRef} style={{ width: "100%", height: "100%" }} />
          </div>
          <div className="cam-bar" role="group" aria-label="Camera angle">
            {(Object.keys(CAM_PRESETS) as CamPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                className="lab-btn"
                aria-pressed={camPreset === preset}
                onClick={() => setCamPreset(preset)}
              >
                {CAM_PRESETS[preset].label}
              </button>
            ))}
          </div>
        </div>

        <div className="stage-card">
          <div className="stage-head">
            <h2>Blender MP4 Reference ({clipKey})</h2>
            <span className="stage-meta">
              Clip frame {roundedFrame - clipMeta.startFrame + 1}/75 · {mp4TimeSec}s
            </span>
          </div>
          <div className="stage-viewport">
            {activeMp4Url ? (
              <video
                ref={videoRef}
                key={activeMp4Url}
                src={activeMp4Url}
                muted
                playsInline
                preload="auto"
                aria-label={`${clipKey} local Blender MP4 reference`}
                onLoadedMetadata={() => syncGlbAndVideoToFrame(frameRef.current, clipKey)}
                onError={() =>
                  setMp4Errors((prev) => ({
                    ...prev,
                    [clipKey]: "Could not decode this video file.",
                  }))
                }
              />
            ) : (
              <div className="stage-empty">
                <strong>No {clipKey} MP4 selected</strong>
                <span>
                  Choose <code>schoolboy_{clipKey.toLowerCase()}.mp4</code> above to compare
                  frame-for-frame against the GLB.
                </span>
              </div>
            )}
          </div>
          <p className="file-status" style={{ marginTop: 10 }}>
            {clipMeta.note}
          </p>
        </div>
      </section>

      <section className="transport-panel" aria-label="Synchronized playback controls">
        <div className="scrubber-row">
          <input
            type="range"
            min={clipMeta.startFrame}
            max={clipMeta.endFrame}
            step={1}
            value={roundedFrame}
            aria-label={`Scrub ${clipKey} frames ${clipMeta.startFrame} to ${clipMeta.endFrame}`}
            onChange={(e) => {
              setPlaying(false);
              setFrame(Number(e.target.value));
            }}
          />
          <span className="frame-readout">
            Frame {roundedFrame} ({clipMeta.startFrame}–{clipMeta.endFrame})
          </span>
        </div>

        <div className="transport-row">
          <div className="btn-group">
            <button
              type="button"
              className="lab-btn"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause playback" : "Play playback"}
            >
              {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              <span>{playing ? "Pause" : "Play"}</span>
            </button>

            <button
              type="button"
              className="lab-btn"
              onClick={replayClip}
              aria-label="Replay current clip from first frame"
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              className="lab-btn"
              onClick={() => stepFrame(-1)}
              disabled={roundedFrame <= clipMeta.startFrame}
              aria-label="Step back one frame"
            >
              <SkipBack size={16} aria-hidden="true" />
              <span>-1f</span>
            </button>

            <button
              type="button"
              className="lab-btn"
              onClick={() => stepFrame(1)}
              disabled={roundedFrame >= clipMeta.endFrame}
              aria-label="Step forward one frame"
            >
              <SkipForward size={16} aria-hidden="true" />
              <span>+1f</span>
            </button>

            <button
              type="button"
              className="lab-btn"
              aria-pressed={loop}
              onClick={() => setLoop((v) => !v)}
              aria-label="Loop within clip window"
            >
              <Repeat size={16} aria-hidden="true" />
              <span>Loop</span>
            </button>
          </div>

          <div className="btn-group" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                className="lab-btn"
                aria-pressed={speed === s}
                onClick={() => setSpeed(s)}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>

        <div className="quick-jumps" role="group" aria-label="Quick verification frames">
          <span className="quick-jumps-label">Inspect frame:</span>
          <button
            type="button"
            className="lab-btn"
            onClick={() => {
              setPlaying(false);
              setFrame(clipMeta.startFrame);
            }}
          >
            First ({clipMeta.startFrame})
          </button>
          <button
            type="button"
            className="lab-btn"
            onClick={() => {
              setPlaying(false);
              setFrame(clipMeta.keyFrame);
            }}
          >
            Key ({clipMeta.keyFrame})
          </button>
          <button
            type="button"
            className="lab-btn"
            onClick={() => {
              setPlaying(false);
              setFrame(clipMeta.endFrame);
            }}
          >
            Last ({clipMeta.endFrame})
          </button>
        </div>
      </section>

      <details className="expr-details">
        <summary>
          Synthetic Facial Expression Rig Controls ({morphNames.length} loaded — not FSL facial grammar)
        </summary>
        {morphNames.length === 0 ? (
          <p className="file-status" style={{ marginTop: 10 }}>
            Load <code>UGNAI-Schoolboy.glb</code> to test its 11 synthetic facial shape keys.
          </p>
        ) : (
          <>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="lab-btn"
                onClick={() =>
                  setMorphValues(Object.fromEntries(morphNames.map((n) => [n, 0])))
                }
              >
                Reset expressions to neutral
              </button>
            </div>
            <div className="expr-grid">
              {morphNames.map((name) => (
                <label key={name} className="expr-item">
                  <span>
                    {name}: {(morphValues[name] ?? 0).toFixed(2)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={morphValues[name] ?? 0}
                    onChange={(e) =>
                      setMorphValues((prev) => ({
                        ...prev,
                        [name]: Number(e.target.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </details>
    </main>
  );
}
