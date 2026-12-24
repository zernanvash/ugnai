"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  AlertCircle,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ChevronLeft, ChevronRight, Maximize2, Minimize2, GraduationCap,
} from "lucide-react";
import { SchoolboyRetargeter } from "../../lib/motion/retargetThree";
import {
  applyPlaybackPose,
  REST_TRANSITION_SEC,
  buildPrecomputedPoseClip,
  cloneSkeletonHierarchy,
  type PrecomputedPoseClip,
} from "../../lib/motion/deterministicPoseClip";
import {
  computeAutoFrontCamera,
  measureBakedClipFramingBounds,
  type ClipFramingBounds,
} from "../../lib/motion/cameraFraming";
import type { MotionClip } from "../../lib/motion/types";

import { createHandGuide, front, type Inspection } from "../../lib/motion/habiInspection";
import styles from "./HabiPlayer.module.css";

const SPEEDS = [0.25, 0.5, 0.75, 1] as const;

export type PilotPreviewResponse = {
  available: boolean;
  conceptId?: string;
  pilotStatus?: string;
  sourceLabel?: string;
  missingApprovals?: string[];
  reason?: string;
  clip?: MotionClip;
};

export function HabiPlayer({
  conceptId,
  english,
  filipino,
  compact = false,
  reference,
  onPilotLoaded,
}: {
  conceptId: string;
  english: string;
  filipino: string;
  compact?: boolean;
  reference?: MotionClip;
  onPilotLoaded?: (clip: MotionClip) => void;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [meta, setMeta] = useState<PilotPreviewResponse | null>(null);
  const [clip, setClip] = useState<MotionClip | null>(null);
  const [inspect, setInspect] = useState(false);
  const [view, setView] = useState(front);
  const viewRef = useRef(front);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const section = useRef<{ start: number; end: number; last: number } | null>(null);
  const comparison = useRef<[number,number] | null>(null);
  const [comparing, setComparing] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const needsDraw = useRef(true);
  const [glbReady, setGlbReady] = useState(false);
  const [glbError, setGlbError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [frameIndex, setFrameIndex] = useState(0);

  const [study, setStudy] = useState<"normal" | "slow" | null>(null);
  const studyRef = useRef(study);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [time, setTime] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const playbackRef = useRef<{ poses: PrecomputedPoseClip; root: THREE.Object3D } | null>(null);
  const playingRef = useRef(false);
  const loopRef = useRef(true);
  const speedRef = useRef(1);
  const frameRef = useRef(0);
  const elapsedRef = useRef(0);

  playingRef.current = playing;
  loopRef.current = loop;
  speedRef.current = speed;
  frameRef.current = frameIndex;

  function changeView(part: Partial<Inspection>) {
    viewRef.current = {...viewRef.current, ...part};
    setView(viewRef.current);
    needsDraw.current = true;
  }

  function stopSection() {
    section.current = null;
    setRepeating(false);
  }

  function closeComparison() {
    comparison.current = null;
    setComparing(false);
    needsDraw.current = true;
  }

  function resetTools() {
    closeComparison();
    changeView(front);
    stopSection();
    setA(null);
    setB(null);
  }

  function setPass(pass: typeof study) {
    studyRef.current = pass;
    setStudy(pass);
  }

  useEffect(() => {
    setCanExpand(Boolean(document.fullscreenEnabled));
    const sync = () => setExpanded(!!cardRef.current && document.fullscreenElement === cardRef.current);
    const pauseHidden = () => {
      if (document.hidden) {
        playingRef.current = false;
        setPlaying(false);
      }
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("visibilitychange", pauseHidden);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("visibilitychange", pauseHidden);
    };
  }, []);

  // Fetch private local pilot motion clip (never bundled in public/)
  useEffect(() => {
    // Ignore stale responses without rejecting fetch observers installed by browser extensions.
    let stale = false;
    setStatus("loading");
    setClip(null);
    resetTools();
    setInspect(false);
    setPass(null);
    setTime(0);
    setGlbReady(false);
    setGlbError("");
    setPlaying(false);
    setFrameIndex(0);
    elapsedRef.current = 0;

    if (reference && process.env.NODE_ENV !== "production") {
      setClip(reference);
      setMeta({ available: true, sourceLabel: english, pilotStatus: "Private reference" });
      setStatus("ready");
      return;
    }

    // Skip the discarded Strict Mode mount before starting network work.
    Promise.resolve()
      .then(() => stale ? null : fetch(`/api/pilot/preview/${encodeURIComponent(conceptId)}`))
      .then(async (res) => {
        if (stale || !res) return;
        const data = (await res.json()) as PilotPreviewResponse;
        if (stale) return;
        setMeta(data);
        if (res.ok && data.available && data.clip) {
          setClip(data.clip);
          onPilotLoaded?.(data.clip);
          setStatus("ready");
        } else {
          setStatus("unavailable");
        }
      })
      .catch(() => {
        if (!stale) setStatus("error");
      });

    return () => { stale = true; };
  }, [conceptId, reference, english, onPilotLoaded]);

  // Mount Three.js WebGL stage and load existing Habi GLB
  useEffect(() => {
    if (status !== "ready" || !clip) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setGlbError("WebGL is unavailable in this browser.");
      return;
    }

    const scene = new THREE.Scene();


    const initW = container.clientWidth || 420;
    const initH = container.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.05, 50);
    camera.position.set(0, 1.38, 2.15);
    camera.lookAt(0, 1.32, 0);

    scene.add(new THREE.HemisphereLight(0xf6faf8, 0x8ea39c, 1.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(-1.1, 2.3, 1.9);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xf2f7f5, 0.9);
    fill.position.set(1.4, 1.6, 1.5);
    scene.add(fill);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    let disposed = false;
    let loadedRoot: THREE.Object3D | null = null;
    let guide: ReturnType<typeof createHandGuide> | undefined;
    let fitted: ReturnType<typeof computeAutoFrontCamera> | undefined;
    let framingBounds: ClipFramingBounds | null = null;
    const fitCamera = () => {
      if (!container || !framingBounds) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 300;
      fitted = computeAutoFrontCamera(framingBounds, w, h, { topHudReserve: 0.04 });
      camera.position.set(...fitted.pos);
      camera.lookAt(...fitted.target);
    };
    const loader = new GLTFLoader();

    loader.load(
      "/lab/UGNAI-Habi.glb",
      (gltf) => {
        if (disposed) return;
        loadedRoot = gltf.scene;
        scene.add(gltf.scene);
        guide = createHandGuide(gltf.scene);
        scene.add(guide.dots);
        const poses = buildPrecomputedPoseClip(clip, cloneSkeletonHierarchy(gltf.scene), {
          cacheKey: conceptId,
          createRetargeter: root => new SchoolboyRetargeter(root),
        });
        framingBounds = measureBakedClipFramingBounds(poses, cloneSkeletonHierarchy(gltf.scene));
        fitCamera();
        playbackRef.current = { poses, root: gltf.scene };
        applyPlaybackPose(poses, gltf.scene, 0);
        needsDraw.current = true;
        setGlbReady(true);
        setGlbError("");
      },
      undefined,
      () => {
        if (!disposed) {
          setGlbError("Could not load Habi 3D model.");
        }
      },
    );

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      fitCamera();
      needsDraw.current = true;
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dtSec = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      const player = playbackRef.current;
      if (!player || (!playingRef.current && !needsDraw.current)) return;
      needsDraw.current = false;
      if (playingRef.current) {
        const duration = player.poses.playbackDurationSec;
        const pass = studyRef.current;
        const rate = pass === "slow" ? 0.5 : pass === "normal" ? 1 : speedRef.current;
        elapsedRef.current += dtSec * rate;
        const range = section.current;
        if (range) {
          if (elapsedRef.current >= range.end)
            elapsedRef.current = range.start + (elapsedRef.current - range.start) % (range.end - range.start);
        } else if (elapsedRef.current >= duration) {
          if (pass === "normal") {
            setPass("slow");
            elapsedRef.current = 0;
          } else if (!pass && loopRef.current) {
            elapsedRef.current = elapsedRef.current % duration;
          } else {
            setPass(null);
            elapsedRef.current = duration;
            playingRef.current = false;
            setPlaying(false);
          }
        }
        setTime(Math.round(elapsedRef.current * 10) / 10);
        const sample = applyPlaybackPose(player.poses, player.root,
          range ? Math.min(range.last, elapsedRef.current) : elapsedRef.current, {
          idleBlink: !prefersReducedMotion,
        });
        if (sample.frameIndex !== frameRef.current) {
          frameRef.current = sample.frameIndex;
          setFrameIndex(sample.frameIndex);
        }
      }
      if (!framingBounds || !fitted || !guide) return;
      const pair = comparison.current;
      if (!pair) {
        guide.update(camera,viewRef.current,framingBounds,fitted);
        renderer.render(scene, camera);
        return;
      }

      // Two views share a single WebGL context and the same baked skeleton.
      const width = container.clientWidth, height = container.clientHeight;
      const stacked = width < 440;
      const w = stacked ? width : width / 2, h = stacked ? height / 2 : height;
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
      const halfFit = computeAutoFrontCamera(framingBounds,w,h,{topHudReserve:.04});
      renderer.setScissorTest(true);
      for (let i = 0; i < 2; i++) {
        const x = stacked ? 0 : i*w, y = stacked ? (1-i)*h : 0;
        renderer.setScissor(x,y,w,h);
        renderer.setViewport(x,y,w,h);
        const t = REST_TRANSITION_SEC + player.poses.frameStarts[pair[i]];
        applyPlaybackPose(player.poses,player.root,t);
        guide.update(camera,viewRef.current,framingBounds,halfFit);
        renderer.render(scene,camera);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0,0,width,height);
      camera.aspect = width/height;
      camera.updateProjectionMatrix();
      applyPlaybackPose(player.poses,player.root,elapsedRef.current);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      playbackRef.current = null;
      if (loadedRoot) scene.remove(loadedRoot);
      guide?.dispose();
      renderer.dispose();
    };
  }, [status, clip, conceptId]);

  function handleScrub(nextIdx: number) {
    const player = playbackRef.current;
    if (!player || nextIdx < 0 || nextIdx >= player.poses.frameCount) return;
    setPlaying(false);
    closeComparison();
    stopSection();
    setPass(null);
    needsDraw.current = true;
    frameRef.current = nextIdx;
    setFrameIndex(nextIdx);
    elapsedRef.current = REST_TRANSITION_SEC + player.poses.frameStarts[nextIdx];
    setTime(elapsedRef.current);
    applyPlaybackPose(player.poses, player.root, elapsedRef.current);
  }

  function repeatSelection() {
    const poses = playbackRef.current?.poses;
    if (!poses || a === null || b === null || b <= a) return;
    if (section.current) {
      stopSection();
      setPlaying(false);
      return;
    }
    handleScrub(a);
    section.current = {
      start: REST_TRANSITION_SEC + poses.frameStarts[a],
      last: REST_TRANSITION_SEC + poses.frameStarts[b],
      end: REST_TRANSITION_SEC + (poses.frameStarts[b+1] ?? poses.durationSec),
    };
    setRepeating(true);
    setPlaying(true);
  }

  function handleReplay(asStudy = false) {
    const player = playbackRef.current;
    if (!player) return;
    closeComparison();
    stopSection();
    setPass(asStudy ? "normal" : null);
    setTime(0);
    elapsedRef.current = 0;
    setFrameIndex(0);
    applyPlaybackPose(player.poses, player.root, 0);
    setPlaying(true);
  }

  if (status === "loading") {
    return (
      <div className="habi-card" role="status" aria-live="polite">
        <p className="habi-loading">Preparing Habi 3D preview…</p>
      </div>
    );
  }

  if (status === "unavailable" || status === "error" || !clip) {
    return (
      <div className="habi-card habi-unavailable">
        <AlertCircle size={18} aria-hidden="true" />
        <div>
          <strong>Habi 3D preview unavailable</strong>
          <p>
            {meta?.reason ||
              "This entry is browse-only until a permitted, reviewed Habi animation is ready."}
          </p>
        </div>
      </div>
    );
  }

  const totalFrames = clip.frames.length;
  const duration = playbackRef.current?.poses.playbackDurationSec ?? 0;
  const rate = study === "normal" ? 1 : study === "slow" ? 0.5 : speed;
  function togglePlayback() {
    if (!glbReady) return;
    closeComparison();
    if (!playing && elapsedRef.current >= duration) handleReplay();
    else setPlaying(!playing);
  }

  return (
    <div ref={cardRef} className={"habi-card " + styles.player + (compact ? " is-compact" : "")}
      onKeyDown={e => {
        if (e.target instanceof HTMLInputElement || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          handleScrub(frameIndex + (e.key === "ArrowLeft" ? -1 : 1));
        }
      }}>
      <div className={styles.stage} data-compare={comparing}>
        <div className={styles.canvas} ref={mountRef} role="img"
          data-inspect={inspect}
          onPointerDown={e => {
            if (!inspect || !e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {x:e.clientX,angle:view.angle};
          }}
          onPointerMove={e => {
            if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const delta = (e.clientX - drag.current.x) * 180 / e.currentTarget.clientWidth;
            changeView({angle:Math.max(-90,Math.min(90,Math.round(drag.current.angle - delta)))});
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          aria-label={`Habi 3D demonstration preview for ${english} (${filipino})`}/>
        {comparing && a !== null && b !== null ? <>
          <span className={styles.first}>A · {a+1}</span>
          <span className={styles.second}>B · {b+1}</span>
        </> : <div className={styles.brand}>Habi <span>3D</span></div>}
        {inspect && !comparing && <span className={styles.angle}>{view.angle}° · {view.focus === "Both" ? "Full view" : view.focus+" hand"}</span>}
        {canExpand && <button type="button" className={styles.expand}
          aria-label={expanded ? "Exit fullscreen" : "Enter fullscreen"}
          onClick={async () => {
            try {
              if (expanded) await document.exitFullscreen();
              else await cardRef.current?.requestFullscreen();
            } catch { setCanExpand(false); }
          }}>
          {expanded ? <Minimize2/> : <Maximize2/>}
        </button>}
        {glbError ? <div role="alert" className={styles.loading}>{glbError}</div>
          : !glbReady && <div role="status" className={styles.loading}>Preparing Habi…</div>}
      </div>

      <div className={styles.panel}>
        <div className={styles.readout}>
          <span className="habi-frame-readout">Frame {frameIndex + 1} / {totalFrames}</span>
          <span>{time.toFixed(1)} / {duration.toFixed(1)} s</span>
        </div>
        <input className={styles.seek} aria-label="Scrub Habi demonstration frame" type="range"
          min={0} max={Math.max(0,totalFrames-1)} value={frameIndex} disabled={!glbReady}
          aria-valuetext={`Frame ${frameIndex+1} of ${totalFrames}`}
          onChange={e => handleScrub(Number(e.target.value))}/>

        <div className={styles.controls} role="group" aria-label="Habi playback">
          <button type="button" disabled={!glbReady} onClick={() => handleReplay()}
            title="Replay" aria-label="Replay Habi demonstration from start"><RotateCcw/></button>
          <button type="button" disabled={!glbReady || frameIndex === 0} onClick={() => handleScrub(frameIndex-1)}
            title="Previous frame" aria-label="Previous frame"><ChevronLeft/></button>
          <button type="button" className={styles.play} disabled={!glbReady} onClick={togglePlayback}
            aria-label={playing ? "Pause Habi demonstration" : "Play Habi demonstration"}>
            {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
          </button>
          <button type="button" disabled={!glbReady || frameIndex >= totalFrames-1} onClick={() => handleScrub(frameIndex+1)}
            title="Next frame" aria-label="Next frame"><ChevronRight/></button>
          <button type="button" aria-pressed={!study && !repeating && loop} title="Loop" aria-label="Loop Habi demonstration"
            onClick={() => {setLoop(study || repeating ? true : !loop); stopSection(); setPass(null);}}><Repeat/></button>
        </div>
        <div className={styles.rates} role="group" aria-label="Habi playback speed">
          {SPEEDS.map(value => <button type="button" key={value} aria-pressed={value === rate}
            onClick={() => {setPass(null); setSpeed(value);}}>{value}×</button>)}
        </div>
        <button type="button" className={styles.study} disabled={!glbReady} aria-pressed={!!study}
          onClick={() => study ? setPass(null) : handleReplay(true)}>
          <GraduationCap/> {study ? "Exit study" : "Study replay"}
          <span aria-live="polite">{study === "normal" ? "1 of 2 · Normal" : study === "slow" ? "2 of 2 · Slow" : "1× then 0.5×"}</span>
        </button>
        <button type="button" className={styles.inspect} disabled={!glbReady} aria-expanded={inspect}
          onClick={() => { if (inspect) resetTools(); setInspect(!inspect); }}>
          {inspect ? "Close inspection" : "Inspect · View & loop"}
        </button>
        {inspect && <div className={styles.tools}>
          <div className={styles.line}>
            <strong>Drag Habi to rotate</strong>
            <button type="button" onClick={resetTools}>Reset all</button>
          </div>
          <div className={styles.group} role="group" aria-label="View angle">
            {[-90,-45,0,45,90].map(value => <button key={value} type="button" aria-pressed={view.angle === value}
              onClick={() => changeView({angle:value})}>{value === 0 ? "Front" : value+"°"}</button>)}
          </div>
          <div className={styles.group} role="group" aria-label="Focus on Habi's hand">
            {(["Left","Both","Right"] as const).map(focus => <button type="button" key={focus}
              aria-pressed={view.focus === focus} onClick={() => changeView({focus})}>
              {focus === "Both" ? "Full view" : focus+" hand"}
            </button>)}
          </div>
          <button type="button" className={styles.joints} aria-pressed={view.joints}
            onClick={() => changeView({joints:!view.joints})}>Show rig joints</button>
          <strong>Compare frames</strong>
          <p>Pause on a frame and set A. Move ahead and set B.</p>
          <div className={styles.group}>
            <button type="button" onClick={() => {
              handleScrub(frameIndex); setA(frameIndex);
              if (b !== null && b <= frameIndex) setB(null);
            }}>Set A</button>
            <button type="button" disabled={a === null || frameIndex <= a}
              onClick={() => {handleScrub(frameIndex); setB(frameIndex);}}>Set B</button>
            <button type="button" disabled={a === null || b === null} aria-pressed={repeating}
              onClick={repeatSelection}>{repeating ? "Stop A–B" : "Loop A–B"}</button>
          </div>
          {a !== null && b !== null && <button type="button" className={styles.joints} aria-pressed={comparing}
            onClick={() => {
              if (comparing) return closeComparison();
              handleScrub(b);
              comparison.current = [a,b];
              setComparing(true);
            }}>{comparing ? "Exit comparison" : "Compare A and B"}</button>}
          {a !== null && <div className={styles.group}>
            <button type="button" onClick={() => handleScrub(a)}>Go to A · {a+1}</button>
            {b !== null && <button type="button" onClick={() => handleScrub(b)}>Go to B · {b+1}</button>}
          </div>}
        </div>}
        <div className={styles.note}>
          {meta?.pilotStatus || "Private preview"} · Unverified
          {!compact && <details><summary>About this preview</summary>
            <p>Source: {meta?.sourceLabel}. Original video stays private. Rights, animation fidelity and Deaf FSL expert review are pending.</p>
          </details>}
        </div>
      </div>
    </div>
  );
}
