"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Star,
} from "lucide-react";
import {
  SOLVER_REVISION,
  applyPlaybackPose,
  REST_TRANSITION_SEC,
  buildPrecomputedPoseClip,
  createRestSkeletonFactory,
  type PrecomputedPoseClip,
} from "../../../lib/motion/deterministicPoseClip";
import {
  auditCameraFraming,
  computeAutoFrontCamera,
  measureBakedClipFramingBounds,
  type ClipFramingBounds,
} from "../../../lib/motion/cameraFraming";
import { repairMotionClip } from "../../../lib/motion/repairMotionClip";
import { SchoolboyRetargeter } from "../../../lib/motion/retargetThree";
import type { MotionClip, MotionFrame, Vec3 } from "../../../lib/motion/types";
import type { SignLibraryEntry } from "../../../lib/signLibrary";
import "./sign-library.css";

const SPEEDS = [0.25, 0.5, 0.75, 1] as const;
const PAGE_SIZE = 12;

const CANDIDATE_FLAGS: Array<{ id: string; label: string }> = [
  { id: "handshape", label: "Handshape" },
  { id: "contact", label: "Contact" },
  { id: "tracking_gap", label: "Tracking gap" },
  { id: "framing", label: "Framing" },
  { id: "variant_check", label: "Variant check" },
];

function isEntryUnresolved(entry: SignLibraryEntry): boolean {
  if (entry.qaClassification !== "Ready for visual review") return true;
  if (entry.manualReviewStatus === "needs_adjustment" || entry.manualReviewStatus === "rejected") {
    return true;
  }
  const candNotes = entry.candidateNotes || {};
  for (const rec of Object.values(candNotes)) {
    if (rec.status === "needs_adjustment" || rec.status === "rejected" || rec.flags.length > 0) {
      return true;
    }
  }
  return false;
}

type CamPreset = "front" | "side" | "closeup";
const CAM_PRESETS: Record<
  CamPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { label: "Front", pos: [0, 1.38, 2.15], target: [0, 1.32, 0] },
  side: { label: "Side", pos: [1.85, 1.38, 1.15], target: [0, 1.32, 0] },
  closeup: { label: "Close-up", pos: [0, 1.48, 1.25], target: [0, 1.42, 0] },
};

const HAND_EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const POSE_EDGES: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m?.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

function updateLandmarkDebugGroup(
  group: THREE.Group,
  frame: MotionFrame | null,
  shoulderY: number,
) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
  if (!frame) return;

  const toWorld = (p: Vec3): THREE.Vector3 =>
    new THREE.Vector3(
      p[0] * 0.001,
      shoulderY + (p[2] - 60) * 0.00095,
      -p[1] * 0.001 - 0.15,
    );

  const addTrackLines = (
    pts: Vec3[] | null,
    edges: Array<[number, number]>,
    color: number,
  ) => {
    if (!pts) return;
    const linePts: THREE.Vector3[] = [];
    for (const [a, b] of edges) {
      if (pts[a] && pts[b]) {
        linePts.push(toWorld(pts[a]), toWorld(pts[b]));
      }
    }
    if (linePts.length > 0) {
      const geo = new THREE.BufferGeometry().setFromPoints(linePts);
      const mat = new THREE.LineBasicMaterial({ color });
      group.add(new THREE.LineSegments(geo, mat));
    }
    const ptPositions = pts.map(toWorld);
    const ptGeo = new THREE.BufferGeometry().setFromPoints(ptPositions);
    const ptMat = new THREE.PointsMaterial({ color, size: 0.014 });
    group.add(new THREE.Points(ptGeo, ptMat));
  };

  addTrackLines(frame.pose, POSE_EDGES, 0x22c55e);
  addTrackLines(frame.leftHand, HAND_EDGES, 0x38bdf8);
  addTrackLines(frame.rightHand, HAND_EDGES, 0xf59e0b);
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function SignLibraryGallery() {
  const [entries, setEntries] = useState<SignLibraryEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  // Search & filters
  const [search, setSearch] = useState("");
  const [datasetFilter, setDatasetFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [reviewFilter, setReviewFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  // Selected sign + sample path + A/B compare state
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeClipPath, setActiveClipPath] = useState<string>("");
  const [compareAPath, setCompareAPath] = useState<string>("");
  const [compareBPath, setCompareBPath] = useState<string>("");
  const [clip, setClip] = useState<MotionClip | null>(null);
  const [clipLoading, setClipLoading] = useState(false);
  const [clipError, setClipError] = useState("");
  const [clipRetryCount, setClipRetryCount] = useState(0);
  const [listRetryCount, setListRetryCount] = useState(0);

  // 3D Stage & playback controls
  const [glbReady, setGlbReady] = useState(false);
  const [glbError, setGlbError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [frameIndex, setFrameIndex] = useState(0);
  const [camPreset, setCamPreset] = useState<CamPreset>("front");
  const [showOverlay, setShowOverlay] = useState(false);
  const [renderMs, setRenderMs] = useState<number>(0);
  const [framingSummary, setFramingSummary] = useState<string>("");

  // Local per-candidate review notes state
  const [reviewStatus, setReviewStatus] = useState("unreviewed");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewFlags, setReviewFlags] = useState<string[]>([]);
  const [savingReview, setSavingReview] = useState(false);
  const [reviewSavedMsg, setReviewSavedMsg] = useState("");
  const [hasUnsavedReview, setHasUnsavedReview] = useState(false);

  const pendingProgressRef = useRef<{ progress01: number; resumePlay: boolean } | null>(null);
  const prefersReducedMotionRef = useRef(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const newSolveRoot = useRef<(() => THREE.Group) | null>(null);
  const loadedRootRef = useRef<THREE.Object3D | null>(null);
  const boneLookupRef = useRef<Map<string, THREE.Bone>>(new Map());
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const landmarkGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const shoulderYRef = useRef<number>(1.38);

  const clipCacheRef = useRef<Map<string, MotionClip>>(new Map());
  const poseCacheRef = useRef<Map<string, PrecomputedPoseClip>>(new Map());
  const boundsCacheRef = useRef<Map<string, ClipFramingBounds>>(new Map());
  const currentBoundsRef = useRef<ClipFramingBounds | null>(null);
  const camPresetRef = useRef<CamPreset>("front");
  const userOrbitedRef = useRef(false);
  const bakedPoseRef = useRef<PrecomputedPoseClip | null>(null);
  const loadTokenRef = useRef(0);
  const clipRef = useRef<MotionClip | null>(null);
  const playingRef = useRef(false);
  const loopRef = useRef(true);
  const speedRef = useRef(1);
  const frameRef = useRef(0);
  const elapsedRef = useRef(0);
  const showOverlayRef = useRef(false);

  clipRef.current = clip;
  playingRef.current = playing;
  loopRef.current = loop;
  speedRef.current = speed;
  frameRef.current = frameIndex;
  showOverlayRef.current = showOverlay;
  camPresetRef.current = camPreset;

  // Load manifest list (supports retry)
  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    setListError("");
    fetch("/api/lab/sign-library")
      .then(async (res) => {
        const data = (await res.json()) as { entries?: SignLibraryEntry[]; error?: string };
        if (cancelled) return;
        if (!res.ok || !data.entries) {
          setListError(data.error || "Could not load sign library manifest.");
          return;
        }
        setEntries(data.entries);
        setSelectedId((prev) => {
          if (prev && data.entries!.some((e) => e.id === prev)) return prev;
          const firstPlayable = data.entries!.find((e) => e.outputLocation) || data.entries![0];
          return firstPlayable ? firstPlayable.id : "";
        });
      })
      .catch(() => {
        if (!cancelled) setListError("Failed to fetch /api/lab/sign-library.");
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listRetryCount]);

  const categories = useMemo(() => {
    const s = new Set<string>();
    for (const e of entries) s.add(e.category);
    return ["ALL", ...Array.from(s).sort()];
  }, [entries]);

  const stats = useMemo(() => {
    const total = entries.length;
    const processed = entries.filter((e) => Boolean(e.outputLocation)).length;
    const ready = entries.filter((e) => e.qaClassification === "Ready for visual review").length;
    const needsAdj = entries.filter((e) => e.qaClassification === "Needs adjustment").length;
    const failed = entries.filter(
      (e) =>
        e.qaClassification === "Tracking failed" ||
        e.qaClassification === "Insufficient source information" ||
        e.qaClassification === "Blocked",
    ).length;
    return { total, processed, ready, needsAdj, failed };
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (datasetFilter !== "all" && e.sourceDataset !== datasetFilter) return false;
      if (categoryFilter !== "ALL" && e.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && e.qaClassification !== statusFilter) return false;
      if (reviewFilter === "UNRESOLVED" && !isEntryUnresolved(e)) return false;
      if (reviewFilter === "UNREVIEWED" && e.manualReviewStatus !== "unreviewed") return false;
      if (reviewFilter === "FIDELITY_READY" && e.manualReviewStatus !== "fidelity_ready") return false;
      if (reviewFilter === "NEEDS_ADJ" && e.manualReviewStatus !== "needs_adjustment") return false;
      if (reviewFilter === "HAS_PROPOSED" && !e.proposedPreferredPath) return false;
      if (q) {
        const hay = [
          e.sourceLabel,
          e.normalizedLabel,
          e.category,
          e.dictionaryMapping?.english || "",
          e.dictionaryMapping?.filipino || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, search, datasetFilter, categoryFilter, statusFilter, reviewFilter]);

  const unresolvedCount = useMemo(
    () => entries.filter((e) => isEntryUnresolved(e)).length,
    [entries],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) || null,
    [entries, selectedId],
  );

  const selectedFilteredIdx = useMemo(
    () => filtered.findIndex((e) => e.id === selectedId),
    [filtered, selectedId],
  );

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [search, datasetFilter, categoryFilter, statusFilter, reviewFilter]);

  // Reset active clip path and A/B candidates when selectedEntry changes
  useEffect(() => {
    if (!selectedEntry) return;
    pendingProgressRef.current = null;
    const primary = selectedEntry.outputLocation || "";
    const firstAlt = selectedEntry.alternateSamples?.[0]?.outputLocation || "";
    setActiveClipPath(primary);
    setCompareAPath(primary);
    setCompareBPath(firstAlt);
  }, [selectedEntry?.id]);

  // Sync per-candidate review form whenever selectedEntry OR activeClipPath changes
  useEffect(() => {
    if (!selectedEntry) return;
    const pathKey = activeClipPath || selectedEntry.outputLocation || "";
    const isPrimary = !pathKey || pathKey === selectedEntry.outputLocation;
    const candNote = pathKey ? selectedEntry.candidateNotes?.[pathKey] : undefined;
    if (candNote) {
      setReviewStatus(candNote.status || "unreviewed");
      setReviewNotes(candNote.notes || "");
      setReviewFlags(candNote.flags || []);
    } else if (isPrimary) {
      setReviewStatus(selectedEntry.manualReviewStatus || "unreviewed");
      setReviewNotes(selectedEntry.manualReviewNotes || "");
      setReviewFlags([]);
    } else {
      setReviewStatus("unreviewed");
      setReviewNotes("");
      setReviewFlags([]);
    }
    setHasUnsavedReview(false);
    setReviewSavedMsg("");
  }, [selectedEntry, activeClipPath]);

  const sampleClipPoseAt = useCallback(
    (
      baked: PrecomputedPoseClip,
      rawClip: MotionClip,
      timeSec: number,
      options: { loop: boolean; interpolate: boolean },
    ) => {
      const root = loadedRootRef.current;
      if (!root) return null;
      const sample = applyPlaybackPose(baked, root, timeSec, {
        loop: options.loop,
        interpolate: options.interpolate,
        boneLookup: boneLookupRef.current,
        morphMeshes: morphMeshesRef.current,
      });
      frameRef.current = sample.frameIndex;
      setFrameIndex(sample.frameIndex);
      if (showOverlayRef.current && landmarkGroupRef.current && rawClip.frames[sample.frameIndex]) {
        updateLandmarkDebugGroup(
          landmarkGroupRef.current,
          rawClip.frames[sample.frameIndex],
          shoulderYRef.current,
        );
      }
      return sample;
    },
    [],
  );

  const fitFrontCamera = useCallback((bounds: ClipFramingBounds | null) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const container = mountRef.current;
    if (!cam || !ctrl || !container) return;
    if (!bounds) {
      cam.position.set(...CAM_PRESETS.front.pos);
      ctrl.target.set(...CAM_PRESETS.front.target);
      ctrl.update();
      setFramingSummary("");
      return;
    }
    const w = container.clientWidth || 560;
    const h = container.clientHeight || 380;
    const fitted = computeAutoFrontCamera(bounds, w, h, { topHudReserve: 0.09 });
    cam.position.set(...fitted.pos);
    ctrl.target.set(...fitted.target);
    ctrl.update();
    const audit = auditCameraFraming(bounds, fitted, w, h);
    setFramingSummary(
      audit.croppedFrames.length === 0
        ? `Auto-framed (${fitted.distance.toFixed(2)}m · 0 cropped)`
        : `${audit.croppedFrames.length} cropped frame(s)`,
    );
  }, []);

  const ensureBakedAndApply = useCallback(
    (rawClip: MotionClip, clipPath: string, token: number) => {
      const createRoot = newSolveRoot.current;
      if (!createRoot || token !== loadTokenRef.current) return;
      const cacheKey = `${clipPath}::mirror=${Boolean(rawClip.mirrored)}::${SOLVER_REVISION}`;
      let baked = poseCacheRef.current.get(cacheKey);
      let bounds = boundsCacheRef.current.get(cacheKey) || null;
      if (!baked) {
        const { clip: playbackClip } = repairMotionClip(rawClip);
        const scratch = createRoot();
        baked = buildPrecomputedPoseClip(playbackClip, scratch, {
          cacheKey,
          createRetargeter: (r) => new SchoolboyRetargeter(r),
          solverRevision: SOLVER_REVISION,
        });
        bounds = measureBakedClipFramingBounds(baked, createRoot());
        if (poseCacheRef.current.size > 24) {
          const oldest = poseCacheRef.current.keys().next().value;
          if (oldest) {
            poseCacheRef.current.delete(oldest);
            boundsCacheRef.current.delete(oldest);
          }
        }
        poseCacheRef.current.set(cacheKey, baked);
        boundsCacheRef.current.set(cacheKey, bounds);
      } else if (!bounds) {
        bounds = measureBakedClipFramingBounds(baked, createRoot());
        boundsCacheRef.current.set(cacheKey, bounds);
      }
      if (token !== loadTokenRef.current) return;
      bakedPoseRef.current = baked;
      currentBoundsRef.current = bounds;
      if (camPresetRef.current === "front") {
        userOrbitedRef.current = false;
        fitFrontCamera(bounds);
      }
      const pending = pendingProgressRef.current;
      pendingProgressRef.current = null;
      if (pending && baked.durationSec > 0) {
        const targetTime = REST_TRANSITION_SEC + pending.progress01 * baked.durationSec;
        elapsedRef.current = targetTime;
        sampleClipPoseAt(baked, rawClip, targetTime, { loop: false, interpolate: false });
        if (pending.resumePlay) {
          playingRef.current = true;
          setPlaying(true);
        }
      } else {
        elapsedRef.current = 0;
        sampleClipPoseAt(baked, rawClip, 0, { loop: false, interpolate: false });
      }
    },
    [sampleClipPoseAt, fitFrontCamera],
  );

  // Lazy-load the active MotionClip whenever activeClipPath changes
  useEffect(() => {
    const token = ++loadTokenRef.current;
    bakedPoseRef.current = null;

    if (!activeClipPath) {
      setClip(null);
      setClipError("");
      setPlaying(false);
      setFrameIndex(0);
      elapsedRef.current = 0;
      return;
    }

    const cached = clipCacheRef.current.get(activeClipPath);
    if (cached) {
      setClip(cached);
      setClipError("");
      setPlaying(false);
      setFrameIndex(0);
      elapsedRef.current = 0;
      ensureBakedAndApply(cached, activeClipPath, token);
      return;
    }

    setClipLoading(true);
    setClipError("");
    setPlaying(false);
    setFrameIndex(0);
    elapsedRef.current = 0;

    fetch(`/api/lab/sign-library/clip?path=${encodeURIComponent(activeClipPath)}`)
      .then(async (res) => {
        const data = (await res.json()) as { clip?: MotionClip; error?: string };
        if (token !== loadTokenRef.current) return;
        if (!res.ok || !data.clip) {
          setClip(null);
          setClipError(data.error || "Failed to load animation clip.");
          return;
        }
        if (clipCacheRef.current.size > 24) {
          const oldest = clipCacheRef.current.keys().next().value;
          if (oldest) clipCacheRef.current.delete(oldest);
        }
        clipCacheRef.current.set(activeClipPath, data.clip);
        setClip(data.clip);
        ensureBakedAndApply(data.clip, activeClipPath, token);
      })
      .catch(() => {
        if (token !== loadTokenRef.current) return;
        setClip(null);
        setClipError("Network error while loading animation clip.");
      })
      .finally(() => {
        if (token === loadTokenRef.current) setClipLoading(false);
      });

    return () => {
      loadTokenRef.current++;
    };
  }, [activeClipPath, clipRetryCount, ensureBakedAndApply]);

  // Mount ONE shared Three.js canvas and load UGNAI-Habi.glb ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setGlbError("WebGL is unavailable in this browser.");
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x132622);

    const initW = container.clientWidth || 560;
    const initH = container.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.05, 50);
    camera.position.set(...CAM_PRESETS.front.pos);
    cameraRef.current = camera;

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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(...CAM_PRESETS.front.target);
    controls.update();
    const onOrbitStart = () => {
      userOrbitedRef.current = true;
    };
    controls.addEventListener("start", onOrbitStart);
    controlsRef.current = controls;

    const landmarkGroup = new THREE.Group();
    landmarkGroup.visible = showOverlayRef.current;
    scene.add(landmarkGroup);
    landmarkGroupRef.current = landmarkGroup;

    let disposed = false;
    let loadedRoot: THREE.Object3D | null = null;
    const loader = new GLTFLoader();

    const model = new URLSearchParams(window.location.search).get("rig") === "v2"
      ? "/lab/UGNAI-Habi-v2.glb" : "/lab/UGNAI-Habi.glb";
    loader.load(
      model,
      (gltf) => {
        if (disposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        loadedRoot = gltf.scene;
        loadedRootRef.current = gltf.scene;
        newSolveRoot.current = createRestSkeletonFactory(gltf.scene);
        scene.add(gltf.scene);

        const boneLookup = new Map<string, THREE.Bone>();
        const morphMeshes: THREE.Mesh[] = [];
        gltf.scene.traverse((obj) => {
          if ((obj as THREE.Bone).isBone && obj.name) {
            boneLookup.set(obj.name, obj as THREE.Bone);
          }
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            if (m.morphTargetDictionary && m.morphTargetInfluences) {
              morphMeshes.push(m);
            }
          }
        });
        boneLookupRef.current = boneLookup;
        morphMeshesRef.current = morphMeshes;

        const shBone = gltf.scene.getObjectByName("mixamorig:LeftArm");
        if (shBone) {
          const v = new THREE.Vector3();
          shBone.getWorldPosition(v);
          shoulderYRef.current = v.y;
        }

        const helper = new THREE.SkeletonHelper(gltf.scene);
        helper.visible = showOverlayRef.current;
        scene.add(helper);
        skeletonHelperRef.current = helper;

        setGlbReady(true);
        setGlbError("");
        const currentClip = clipRef.current;
        if (currentClip && !bakedPoseRef.current) {
          const { clip: playbackClip } = repairMotionClip(currentClip);
          const scratch = newSolveRoot.current();
          const key = `initial::mirror=${Boolean(currentClip.mirrored)}::${SOLVER_REVISION}`;
          const baked = buildPrecomputedPoseClip(playbackClip, scratch, {
            cacheKey: key,
            createRetargeter: (r) => new SchoolboyRetargeter(r),
            solverRevision: SOLVER_REVISION,
          });
          const bounds = measureBakedClipFramingBounds(baked, newSolveRoot.current());
          bakedPoseRef.current = baked;
          currentBoundsRef.current = bounds;
          elapsedRef.current = 0;
          if (camPresetRef.current === "front") {
            userOrbitedRef.current = false;
            fitFrontCamera(bounds);
          }
          applyPlaybackPose(baked, gltf.scene, 0, {
            loop: false,
            interpolate: false,
            boneLookup,
            morphMeshes,
          });
          if (showOverlayRef.current) {
            updateLandmarkDebugGroup(
              landmarkGroup,
              currentClip.frames[0] || null,
              shoulderYRef.current,
            );
          }
        }
      },
      undefined,
      () => {
        if (!disposed) setGlbError(`Could not load ${model}.`);
      },
    );

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (camPresetRef.current === "front" && !userOrbitedRef.current && currentBoundsRef.current) {
        fitFrontCamera(currentBoundsRef.current);
      }
    });
    ro.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    let frameCounter = 0;
    prefersReducedMotionRef.current =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dtSec = Math.min((now - lastTs) / 1000, 0.5);
      lastTs = now;

      const tRender0 = performance.now();
      const currentClip = clipRef.current;
      const baked = bakedPoseRef.current;
      const root = loadedRootRef.current;
      if (playingRef.current && currentClip && baked && baked.frameCount > 0 && root) {
        elapsedRef.current += dtSec * speedRef.current;
        if (loopRef.current && baked.playbackDurationSec > 0) {
          elapsedRef.current = ((elapsedRef.current % baked.playbackDurationSec) + baked.playbackDurationSec) % baked.playbackDurationSec;
        }
        const sample = applyPlaybackPose(baked, root, elapsedRef.current, {
          loop: loopRef.current,
          interpolate: true,
          idleBlink: !prefersReducedMotionRef.current,
          boneLookup: boneLookupRef.current,
          morphMeshes: morphMeshesRef.current,
        });
        if (!loopRef.current && sample.finished) {
          elapsedRef.current = baked.playbackDurationSec;
          playingRef.current = false;
          setPlaying(false);
        }
        if (sample.frameIndex !== frameRef.current) {
          frameRef.current = sample.frameIndex;
          setFrameIndex(sample.frameIndex);
          if (showOverlayRef.current && landmarkGroupRef.current && currentClip.frames[sample.frameIndex]) {
            updateLandmarkDebugGroup(
              landmarkGroupRef.current,
              currentClip.frames[sample.frameIndex],
              shoulderYRef.current,
            );
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      frameCounter++;
      if (frameCounter % 15 === 0) {
        setRenderMs(Number((performance.now() - tRender0).toFixed(2)));
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("start", onOrbitStart);
      controls.dispose();
      newSolveRoot.current = null;
      loadedRootRef.current = null;
      boneLookupRef.current.clear();
      morphMeshesRef.current = [];
      bakedPoseRef.current = null;
      if (skeletonHelperRef.current) {
        scene.remove(skeletonHelperRef.current);
        skeletonHelperRef.current.dispose();
      }
      if (landmarkGroupRef.current) {
        scene.remove(landmarkGroupRef.current);
        disposeObject3D(landmarkGroupRef.current);
      }
      if (loadedRoot) {
        scene.remove(loadedRoot);
        disposeObject3D(loadedRoot);
      }
      renderer.dispose();
    };
  }, []);

  // Toggle skeleton & landmark overlay visibility without remounting renderer
  useEffect(() => {
    if (skeletonHelperRef.current) skeletonHelperRef.current.visible = showOverlay;
    if (landmarkGroupRef.current) {
      landmarkGroupRef.current.visible = showOverlay;
      if (showOverlay && clip?.frames[frameIndex]) {
        updateLandmarkDebugGroup(
          landmarkGroupRef.current,
          clip.frames[frameIndex],
          shoulderYRef.current,
        );
      }
    }
  }, [showOverlay, clip, frameIndex]);

  const applyCamPreset = useCallback((preset: CamPreset) => {
    setCamPreset(preset);
    camPresetRef.current = preset;
    userOrbitedRef.current = false;
    if (preset === "front" && currentBoundsRef.current) {
      fitFrontCamera(currentBoundsRef.current);
      return;
    }
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const cfg = CAM_PRESETS[preset];
    cam.position.set(...cfg.pos);
    ctrl.target.set(...cfg.target);
    ctrl.update();
  }, [fitFrontCamera]);

  function scrubTo(nextIdx: number) {
    if (!clip || !clip.frames[nextIdx]) return;
    const clamped = Math.max(0, Math.min(clip.frames.length - 1, nextIdx));
    setPlaying(false);
    const baked = bakedPoseRef.current;
    if (baked && baked.frameStarts[clamped] !== undefined) {
      elapsedRef.current = REST_TRANSITION_SEC + baked.frameStarts[clamped];
      sampleClipPoseAt(baked, clip, elapsedRef.current, { loop: false, interpolate: false });
    }
  }

  function handleReplay() {
    if (!clip || clip.frames.length === 0) return;
    elapsedRef.current = 0;
    const baked = bakedPoseRef.current;
    if (baked) {
      sampleClipPoseAt(baked, clip, 0, { loop: false, interpolate: false });
    } else {
      setFrameIndex(0);
    }
    setPlaying(true);
  }

  function navigateSign(delta: number) {
    if (filtered.length === 0) return;
    const cur = selectedFilteredIdx >= 0 ? selectedFilteredIdx : 0;
    const nextIdx = (cur + delta + filtered.length) % filtered.length;
    const nextEntry = filtered[nextIdx];
    setSelectedId(nextEntry.id);
    const targetPage = Math.floor(nextIdx / PAGE_SIZE) + 1;
    if (targetPage !== safePage) setPage(targetPage);
  }

  function navigateFlagged(delta: number) {
    const flagged = filtered.filter((e) => isEntryUnresolved(e));
    if (flagged.length === 0) return;
    const curFlagIdx = flagged.findIndex((e) => e.id === selectedId);
    const nextFlagIdx =
      curFlagIdx >= 0
        ? (curFlagIdx + delta + flagged.length) % flagged.length
        : delta > 0
          ? 0
          : flagged.length - 1;
    const target = flagged[nextFlagIdx];
    setSelectedId(target.id);
    const idxInFiltered = filtered.findIndex((e) => e.id === target.id);
    if (idxInFiltered >= 0) {
      const targetPage = Math.floor(idxInFiltered / PAGE_SIZE) + 1;
      if (targetPage !== safePage) setPage(targetPage);
    }
  }

  function switchCandidateAtMatchedProgress(nextPath: string) {
    if (!nextPath || nextPath === activeClipPath) return;
    const baked = bakedPoseRef.current;
    if (baked && baked.durationSec > 0) {
      const signTime = Math.max(0, Math.min(baked.durationSec, elapsedRef.current - REST_TRANSITION_SEC));
      pendingProgressRef.current = {
        progress01: signTime / baked.durationSec,
        resumePlay: playingRef.current,
      };
    }
    setActiveClipPath(nextPath);
  }

  function handleToggleAB() {
    if (!compareAPath || !compareBPath) return;
    const nextPath = activeClipPath === compareAPath ? compareBPath : compareAPath;
    switchCandidateAtMatchedProgress(nextPath);
  }

  function toggleReviewFlag(flagId: string) {
    setReviewFlags((prev) =>
      prev.includes(flagId) ? prev.filter((f) => f !== flagId) : [...prev, flagId],
    );
    setHasUnsavedReview(true);
    setReviewSavedMsg("");
  }

  async function saveCandidateReview(overrideProposed?: string | null) {
    if (!selectedEntry) return;
    const candPath = activeClipPath || selectedEntry.outputLocation || "";
    const isPrimary = !candPath || candPath === selectedEntry.outputLocation;
    const proposed =
      overrideProposed !== undefined
        ? overrideProposed
        : selectedEntry.proposedPreferredPath ?? null;

    setSavingReview(true);
    setReviewSavedMsg("");
    try {
      const res = await fetch("/api/lab/sign-library", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedEntry.id,
          manualReviewStatus: reviewStatus,
          manualReviewNotes: reviewNotes,
          candidatePath: candPath,
          flags: reviewFlags,
          isPrimaryCandidate: isPrimary,
          proposedPreferredPath: proposed,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            manualReviewStatus?: string;
            manualReviewNotes?: string;
            proposedPreferredPath?: string | null;
            candidateNotes?: SignLibraryEntry["candidateNotes"];
            error?: string;
          }
        | null;
      if (res.ok && data?.ok) {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === selectedEntry.id
              ? {
                  ...item,
                  manualReviewStatus: data.manualReviewStatus ?? item.manualReviewStatus,
                  manualReviewNotes: data.manualReviewNotes ?? item.manualReviewNotes,
                  proposedPreferredPath: data.proposedPreferredPath ?? null,
                  candidateNotes: data.candidateNotes ?? item.candidateNotes,
                }
              : item,
          ),
        );
        setHasUnsavedReview(false);
        setReviewSavedMsg(
          overrideProposed !== undefined
            ? proposed
              ? "Saved reversible proposed preference."
              : "Cleared proposed preference."
            : "Saved local review note for displayed sample.",
        );
      } else {
        setReviewSavedMsg(data?.error || "Could not save review note.");
      }
    } catch {
      setReviewSavedMsg("Network error saving review note.");
    } finally {
      setSavingReview(false);
    }
  }

  async function handleSaveReview(e: React.FormEvent) {
    e.preventDefault();
    await saveCandidateReview();
  }

  const totalFrames = clip?.frames.length || 0;
  const qa = selectedEntry?.animationQuality;
  const tr = selectedEntry?.trackingQuality;

  const sampleOptions = useMemo(() => {
    if (!selectedEntry) return [];
    const list: Array<{
      role: "Primary" | "Alt";
      sampleName: string;
      label: string;
      path: string;
      qaClassification: string;
      score?: number;
    }> = [];
    if (selectedEntry.outputLocation) {
      list.push({
        role: "Primary",
        sampleName: selectedEntry.selectedSample || "selected",
        label: `Primary: ${selectedEntry.selectedSample || "selected"} (${selectedEntry.qaClassification})`,
        path: selectedEntry.outputLocation,
        qaClassification: selectedEntry.qaClassification,
        score: selectedEntry.animationQuality?.score,
      });
    }
    for (const alt of selectedEntry.alternateSamples || []) {
      list.push({
        role: "Alt",
        sampleName: alt.sample,
        label: `Alt: ${alt.sample} (${alt.qaClassification}, ${alt.score})`,
        path: alt.outputLocation,
        qaClassification: alt.qaClassification,
        score: alt.score,
      });
    }
    return list;
  }, [selectedEntry]);

  const activeSampleOption = useMemo(
    () => sampleOptions.find((o) => o.path === activeClipPath) || sampleOptions[0] || null,
    [sampleOptions, activeClipPath],
  );

  const isDisplayedProposed = Boolean(
    selectedEntry?.proposedPreferredPath &&
      activeClipPath &&
      selectedEntry.proposedPreferredPath === activeClipPath,
  );

  return (
    <main className="sign-lib-page" id="main-content">
      <header className="sign-lib-header">
        <div className="sign-lib-header-top">
          <span className="sign-lib-pill">
            <ShieldAlert size={14} aria-hidden="true" />
            <span>Private Dev Review Gallery · Not for Public Release</span>
          </span>
          <Link href="/" className="sign-lib-back">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to UGN.AI</span>
          </Link>
        </div>
        <h1>Habi Sign Reference Conversion Gallery</h1>
        <p>
          Inspect converted FSL-105 and Transactional FSL reference signs performed by Habi.
          Technical QA passing does not establish linguistic accuracy—Deaf FSL educator review
          and source rights confirmation remain required before public dictionary linking.
        </p>
      </header>

      <section className="sign-lib-stats" aria-label="Conversion coverage summary">
        <div className="stat-card">
          <span className="stat-label">Total source signs</span>
          <span className="stat-value">{stats.total}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Processed animations</span>
          <span className="stat-value">{stats.processed}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Ready for visual review</span>
          <span className="stat-value">{stats.ready}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Needs adjustment</span>
          <span className="stat-value">{stats.needsAdj}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Failed / Blocked</span>
          <span className="stat-value">{stats.failed}</span>
        </div>
      </section>

      <section className="sign-lib-filters" aria-label="Filter reference signs">
        <div className="filter-field">
          <label htmlFor="lib-search">Search sign or meaning</label>
          <input
            id="lib-search"
            type="search"
            placeholder="e.g. HELLO, Kumusta, THANK YOU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="lib-dataset">Dataset</label>
          <select
            id="lib-dataset"
            value={datasetFilter}
            onChange={(e) => setDatasetFilter(e.target.value)}
          >
            <option value="all">All datasets</option>
            <option value="fsl-105">FSL-105 (video)</option>
            <option value="transactional-fsl">Transactional FSL (NumPy)</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="lib-category">Category</label>
          <select
            id="lib-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === "ALL" ? "All categories" : c}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="lib-status">QA Classification</label>
          <select
            id="lib-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="Ready for visual review">Ready for visual review</option>
            <option value="Needs adjustment">Needs adjustment</option>
            <option value="Insufficient source information">Insufficient source info</option>
            <option value="Tracking failed">Tracking failed</option>
            <option value="Blocked">Blocked</option>
            <option value="Pending">Pending</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="lib-review-filter">Review Queue ({unresolvedCount} flagged)</label>
          <select
            id="lib-review-filter"
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value)}
          >
            <option value="ALL">All review states</option>
            <option value="UNRESOLVED">Unresolved / Flagged</option>
            <option value="UNREVIEWED">Unreviewed</option>
            <option value="NEEDS_ADJ">Flagged: Needs adjustment</option>
            <option value="FIDELITY_READY">Human Fidelity Ready</option>
            <option value="HAS_PROPOSED">Has Proposed Alt</option>
          </select>
        </div>
      </section>

      {listError && (
        <div className="detail-box" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
          <span>{listError}</span>
          <button
            type="button"
            className="lib-btn"
            onClick={() => setListRetryCount((c) => c + 1)}
          >
            Retry loading
          </button>
        </div>
      )}

      <div className="sign-lib-workspace">
        <aside className="sign-list-panel" aria-label="Filtered sign list">
          <div className="sign-list-head">
            <span>
              {loadingList ? "Loading…" : `${filtered.length} matching signs`}
            </span>
            <span>
              Page {safePage} / {totalPages}
            </span>
          </div>

          <ul className="sign-list-items">
            {!loadingList && pagedEntries.length === 0 && (
              <li className="sign-list-empty">
                <p>No signs match the current filters.</p>
                <button
                  type="button"
                  className="lib-btn"
                  onClick={() => {
                    setSearch("");
                    setDatasetFilter("all");
                    setCategoryFilter("ALL");
                    setStatusFilter("ALL");
                    setReviewFilter("ALL");
                  }}
                >
                  Reset filters
                </button>
              </li>
            )}
            {pagedEntries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="sign-list-btn"
                  aria-current={entry.id === selectedId ? "true" : undefined}
                  onClick={() => setSelectedId(entry.id)}
                >
                  <div className="sign-list-row-top">
                    <span className="sign-list-title">{entry.sourceLabel}</span>
                    {entry.animationQuality && (
                      <span className="sign-list-score">
                        {entry.animationQuality.score}
                      </span>
                    )}
                  </div>
                  <div className="sign-list-meta">
                    <span className="qa-badge" data-status={entry.qaClassification}>
                      {entry.qaClassification}
                    </span>
                    <span>{entry.sourceDataset}</span>
                    <span>· {entry.category}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="pagination-bar">
            <button
              type="button"
              className="lib-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span style={{ fontSize: 13 }}>
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              className="lib-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </aside>

        <section className="viewer-panel" aria-label="Habi 3D animation inspector">
          <div className="viewer-head">
            <div>
              <h2>{selectedEntry ? selectedEntry.sourceLabel : "Select a sign"}</h2>
              {selectedEntry && (
                <div className="viewer-sub">
                  <span className="qa-badge" data-status={selectedEntry.qaClassification}>
                    {selectedEntry.qaClassification}
                  </span>
                  <span>
                    Source: <strong>{selectedEntry.sourceDataset}</strong> ({selectedEntry.category})
                  </span>
                  {selectedEntry.dictionaryMapping?.english && (
                    <span>
                      Dictionary match: {selectedEntry.dictionaryMapping.english} /{" "}
                      {selectedEntry.dictionaryMapping.filipino}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="viewer-nav-btns">
              <button
                type="button"
                className="lib-btn"
                disabled={filtered.length === 0}
                onClick={() => navigateFlagged(-1)}
                aria-label="Previous flagged sign"
                title="Jump to previous unresolved or flagged sign"
              >
                <Flag size={14} aria-hidden="true" />
                <span>Prev flagged</span>
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={filtered.length === 0}
                onClick={() => navigateFlagged(1)}
                aria-label="Next flagged sign"
                title="Jump to next unresolved or flagged sign"
              >
                <span>Next flagged</span>
                <Flag size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={filtered.length === 0}
                onClick={() => navigateSign(-1)}
                aria-label="Previous sign in list"
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={filtered.length === 0}
                onClick={() => navigateSign(1)}
                aria-label="Next sign in list"
              >
                <span>Next</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className="habi-gallery-stage"
            role="img"
            aria-label={`Habi 3D demonstration stage for ${selectedEntry?.sourceLabel || "selected sign"}`}
          >
            <div className="habi-stage-mount" ref={mountRef} />
            <div className="habi-stage-overlay">
              <span className="habi-stage-tag">
                {clipLoading
                  ? "Loading animation…"
                  : clipError
                    ? clipError
                    : totalFrames > 0
                      ? `${activeSampleOption ? `${activeSampleOption.role}: ${activeSampleOption.sampleName} · ` : ""}Frame ${frameIndex + 1} / ${totalFrames} (${clip?.fps || 24} fps)`
                      : "No converted animation selected"}
              </span>
              <span className="habi-stage-tag">
                {framingSummary ? `${framingSummary} · ` : ""}Drag to orbit · {renderMs} ms/f
              </span>
            </div>
          </div>

          {clipError && (
            <div className="detail-box" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
              <span>{clipError}</span>
              <button
                type="button"
                className="lib-btn"
                onClick={() => setClipRetryCount((c) => c + 1)}
              >
                Retry clip
              </button>
            </div>
          )}

          {glbError && (
            <p role="alert" style={{ color: "#841b26", fontSize: 13 }}>
              {glbError}
            </p>
          )}

          <div className="controls-row">
            <div className="controls-group" role="group" aria-label="Playback controls">
              <button
                type="button"
                className="lib-btn is-primary"
                disabled={!glbReady || totalFrames === 0}
                onClick={() => {
                  const poses = bakedPoseRef.current;
                  if (!playing && poses && elapsedRef.current >= poses.playbackDurationSec) handleReplay();
                  else setPlaying(!playing);
                }}
              >
                {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                <span>{playing ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={!glbReady || totalFrames === 0}
                onClick={handleReplay}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                className="lib-btn"
                aria-pressed={loop}
                onClick={() => setLoop((v) => !v)}
              >
                <Repeat size={16} aria-hidden="true" />
                <span>Loop</span>
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={!glbReady || totalFrames === 0}
                onClick={() => scrubTo(frameIndex - 1)}
                aria-label="Step back one frame"
              >
                <SkipBack size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="lib-btn"
                disabled={!glbReady || totalFrames === 0}
                onClick={() => scrubTo(frameIndex + 1)}
                aria-label="Step forward one frame"
              >
                <SkipForward size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="controls-group" role="group" aria-label="Playback speed">
              {SPEEDS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="lib-btn"
                  aria-pressed={speed === r}
                  onClick={() => setSpeed(r)}
                >
                  {r}×
                </button>
              ))}
            </div>
          </div>

          <div className="controls-row">
            <div className="controls-group" role="group" aria-label="Camera perspective">
              {(Object.keys(CAM_PRESETS) as CamPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="lib-btn"
                  aria-pressed={camPreset === preset}
                  onClick={() => applyCamPreset(preset)}
                >
                  {CAM_PRESETS[preset].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="lib-btn"
              aria-pressed={showOverlay}
              onClick={() => setShowOverlay((v) => !v)}
            >
              <Eye size={16} aria-hidden="true" />
              <span>{showOverlay ? "Hide skeleton & landmarks" : "Skeleton & landmarks"}</span>
            </button>
          </div>

          <div className="scrubber-row">
            <label htmlFor="frame-scrub" className="sr-only">
              Scrub animation frames
            </label>
            <input
              id="frame-scrub"
              type="range"
              min={0}
              max={Math.max(0, totalFrames - 1)}
              value={frameIndex}
              disabled={!glbReady || totalFrames === 0}
              onChange={(e) => scrubTo(Number(e.target.value))}
            />
          </div>

          {sampleOptions.length > 1 && (
            <div className="detail-box" style={{ marginBottom: 14 }}>
              <div className="ab-header">
                <h3>Alternative converted samples ({sampleOptions.length})</h3>
                <button
                  type="button"
                  className="lib-btn is-primary"
                  disabled={!compareAPath || !compareBPath}
                  onClick={handleToggleAB}
                  title="Switch between Candidate A and Candidate B at matched playback progress"
                >
                  <ArrowLeftRight size={15} aria-hidden="true" />
                  <span>
                    Compare A ↔ B ({activeClipPath === compareBPath ? "showing B" : "showing A"})
                  </span>
                </button>
              </div>
              <div className="ab-selectors">
                <label className="ab-select-field">
                  <span>Candidate A</span>
                  <select
                    aria-label="Candidate A sample"
                    value={compareAPath}
                    onChange={(e) => setCompareAPath(e.target.value)}
                  >
                    {sampleOptions.map((opt) => (
                      <option key={`a-${opt.path}`} value={opt.path}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ab-select-field">
                  <span>Candidate B</span>
                  <select
                    aria-label="Candidate B sample"
                    value={compareBPath}
                    onChange={(e) => setCompareBPath(e.target.value)}
                  >
                    {sampleOptions.map((opt) => (
                      <option key={`b-${opt.path}`} value={opt.path}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="alt-samples-list">
                {sampleOptions.map((opt) => {
                  const isProposed = selectedEntry?.proposedPreferredPath === opt.path;
                  return (
                    <button
                      key={opt.path}
                      type="button"
                      className="lib-btn"
                      aria-pressed={activeClipPath === opt.path}
                      onClick={() => switchCandidateAtMatchedProgress(opt.path)}
                    >
                      <span>{opt.label}</span>
                      {isProposed && <Star size={13} aria-label="Proposed preferred" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selectedEntry && (
            <div className="details-grid">
              <div className="detail-box">
                <h3>Technical quality benchmark</h3>
                {qa ? (
                  <>
                    <dl className="metrics-kv">
                      <dt>QA Score</dt>
                      <dd>{qa.score} / 100</dd>
                      <dt>File size</dt>
                      <dd>{formatBytes(qa.fileSizeBytes)}</dd>
                      <dt>Duration / Frames</dt>
                      <dd>
                        {qa.durationSec}s ({qa.frameCount}f @ {qa.fps}fps)
                      </dd>
                      <dt>Pose / L / R / Face</dt>
                      <dd>
                        {Math.round((tr?.poseTrackedRatio ?? 0) * 100)}% /{" "}
                        {Math.round((tr?.leftTrackedRatio ?? 0) * 100)}% /{" "}
                        {Math.round((tr?.rightTrackedRatio ?? 0) * 100)}% /{" "}
                        {Math.round((tr?.faceTrackedRatio ?? 0) * 100)}%
                      </dd>
                      <dt>Max wrist jump</dt>
                      <dd>{qa.maxWristJumpCm} cm</dd>
                      <dt>Wrist jitter RMS</dt>
                      <dd>{qa.wristJitterRmsCm} cm</dd>
                      <dt>Max joint clamp</dt>
                      <dd>{qa.maxClampDeg}°</dd>
                      <dt>Max arm extension</dt>
                      <dd>{qa.maxArmExtensionPct}%</dd>
                    </dl>
                    {qa.issues.length > 0 && (
                      <ul className="issues-list">
                        {qa.issues.map((iss) => (
                          <li key={iss}>{iss}</li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p style={{ margin: 0, fontSize: 13 }}>
                    {selectedEntry.failureReason || "Not converted yet."}
                  </p>
                )}
              </div>

              <div className="detail-box">
                <h3>Review layers &amp; displayed sample</h3>
                <div className="review-tiers">
                  <div>
                    <strong>1. Automated findings:</strong> {selectedEntry.qaClassification}
                    {framingSummary ? ` · ${framingSummary}` : ""}
                  </div>
                  <div>
                    <strong>2. Human fidelity review (displayed sample):</strong>{" "}
                    <code>{activeSampleOption?.sampleName || selectedEntry.selectedSample || "none"}</code>{" "}
                    ({activeSampleOption?.role || "Primary"})
                  </div>
                  <div>
                    <strong>3. Qualified Deaf FSL linguistic review:</strong>{" "}
                    <span>Pending Deaf FSL educator review (technical status never grants validation)</span>
                  </div>
                </div>
                <p style={{ margin: "6px 0 10px", fontSize: 12, color: "var(--muted)" }}>
                  Dataset: <strong>{selectedEntry.sourceDataset}</strong> · Original primary:{" "}
                  <code>{selectedEntry.selectedSample || "none"}</code>
                  {selectedEntry.proposedPreferredPath && (
                    <>
                      {" "}· Proposed alt: <code>{selectedEntry.proposedPreferredPath}</code>
                    </>
                  )}
                </p>
                <form className="review-form" onSubmit={handleSaveReview}>
                  <div>
                    <label
                      htmlFor="review-status"
                      style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}
                    >
                      Human fidelity status for displayed sample
                    </label>
                    <select
                      id="review-status"
                      value={reviewStatus}
                      onChange={(e) => {
                        setReviewStatus(e.target.value);
                        setHasUnsavedReview(true);
                        setReviewSavedMsg("");
                      }}
                    >
                      <option value="unreviewed">Unreviewed</option>
                      <option value="fidelity_ready">
                        Fidelity Ready (Still needs Deaf FSL review)
                      </option>
                      <option value="needs_adjustment">Needs adjustment</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      Candidate issue flags
                    </span>
                    <div className="flag-chips" role="group" aria-label="Candidate issue flags">
                      {CANDIDATE_FLAGS.map((flag) => (
                        <button
                          key={flag.id}
                          type="button"
                          className="flag-chip"
                          aria-pressed={reviewFlags.includes(flag.id)}
                          onClick={() => toggleReviewFlag(flag.id)}
                        >
                          {flag.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="review-notes"
                      style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4 }}
                    >
                      Notes for {activeSampleOption?.sampleName || "displayed sample"}
                    </label>
                    <textarea
                      id="review-notes"
                      rows={3}
                      value={reviewNotes}
                      onChange={(e) => {
                        setReviewNotes(e.target.value);
                        setHasUnsavedReview(true);
                        setReviewSavedMsg("");
                      }}
                      placeholder="Record handshape, palm orientation, contact, framing, or variant notes…"
                    />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <button type="submit" className="lib-btn is-primary" disabled={savingReview}>
                      <Save size={15} aria-hidden="true" />
                      <span>{savingReview ? "Saving…" : "Save candidate note"}</span>
                    </button>
                    {activeClipPath && sampleOptions.length > 1 && (
                      <button
                        type="button"
                        className="lib-btn"
                        disabled={savingReview}
                        aria-pressed={isDisplayedProposed}
                        onClick={() =>
                          saveCandidateReview(isDisplayedProposed ? null : activeClipPath)
                        }
                        title="Record a reversible preference for human review without changing manifest.json"
                      >
                        <Star size={14} aria-hidden="true" />
                        <span>
                          {isDisplayedProposed ? "Clear proposed pref" : "Propose preferred"}
                        </span>
                      </button>
                    )}
                    {hasUnsavedReview && (
                      <span className="review-unsaved-msg" role="status">
                        Unsaved changes
                      </span>
                    )}
                    {reviewSavedMsg && (
                      <span className="review-saved-msg" role="status">
                        {reviewSavedMsg}
                      </span>
                    )}
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
