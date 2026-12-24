/**
 * Offline, resumable FSL-105 batch motion extraction pipeline.
 *
 * - Reads ONLY research/experiments/habi-library/fsl-105-queue.json (train split only; test split untouched).
 * - Decodes original .MOV video frames via OpenCV (preserving timestamps & aspect ratio).
 * - Runs local MediaPipe HandLandmarker, PoseLandmarker, and FaceLandmarker inside headless Chrome
 *   using apps/web/public/mediapipe/{wasm,models} and @mediapipe/tasks-vision (zero external uploads).
 * - Normalizes landmarks using the exact apps/web/lib/motion/{handTracker.ts,normalize.ts} modules.
 * - Evaluates multiple candidate samples per sign via SchoolboyRetargeter + qaBenchmark,
 *   selecting the strongest technically suitable demonstration and retrying alternatives on failures.
 *
 * Usage:
 *   node scripts/extract-fsl105.mjs [--ids 0,3,7] [--min-candidates 2] [--max-candidates 4] [--workers 3] [--force]
 */

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { buildHabiSkeletonFromGlb } from "../lib/motion/habiSkeleton.ts";
import { evaluateClipAgainstHabi } from "../lib/motion/qaBenchmark.ts";
import { SchoolboyRetargeter } from "../lib/motion/retargetThree.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(webDir, "..", "..");
const fslDatasetDir = path.join(repoRoot, "research", "datasets", "fsl-105");
const libDir = path.join(repoRoot, "research", "experiments", "habi-library");
const outDir = path.join(libDir, "fsl-105");
const queuePath = path.join(libDir, "fsl-105-queue.json");
const statePath = path.join(outDir, "_extract_state.json");
const glbPath = path.join(webDir, "public", "lab", "UGNAI-Habi.glb");

const FPS = 24;

function parseArgs(argv) {
  const opts = {
    ids: null,
    minCandidates: 2,
    maxCandidates: 4,
    workers: 3,
    force: false,
    onlyUnready: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ids" && argv[i + 1]) {
      opts.ids = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (a === "--min-candidates" && argv[i + 1]) {
      opts.minCandidates = Math.max(1, Number(argv[++i]) || 2);
    } else if (a === "--max-candidates" && argv[i + 1]) {
      opts.maxCandidates = Math.max(1, Number(argv[++i]) || 4);
    } else if (a === "--workers" && argv[i + 1]) {
      opts.workers = Math.max(1, Math.min(6, Number(argv[++i]) || 3));
    } else if (a === "--force") {
      opts.force = true;
    } else if (a === "--only-unready") {
      opts.onlyUnready = true;
    }
  }
  return opts;
}

function findChromePath() {
  const candidates = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("Chrome or Edge executable not found.");
  return found;
}

const PY_DECODE_SCRIPT = `
import cv2, json, base64, sys
video_path = sys.argv[1]
target_fps = float(sys.argv[2])
cap = cv2.VideoCapture(video_path)
if not cap.isOpened():
    raise RuntimeError(f"Cannot open {video_path}")
src_fps = cap.get(cv2.CAP_PROP_FPS) or 60.0
total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
if total <= 0 or w <= 0 or h <= 0:
    cap.release()
    raise RuntimeError(f"Empty video {video_path}")
dur = total / src_fps
n_out = max(1, min(360, int(round(dur * target_fps))))
wanted = {}
for i in range(n_out):
    idx = min(total - 1, int(round(i * src_fps / target_fps)))
    wanted.setdefault(idx, []).append((i, round(i / target_fps, 5)))
frames = []
idx = 0
while True:
    ok, frame = cap.read()
    if not ok:
        break
    if idx in wanted:
        ok_enc, buf = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 90])
        if not ok_enc:
            continue
        b64 = base64.b64encode(buf.tobytes()).decode('ascii')
        for out_i, t_sec in wanted[idx]:
            frames.append({"i": out_i, "t": t_sec, "b64": b64})
    idx += 1
cap.release()
frames.sort(key=lambda r: r["i"])
print(json.dumps({"w": w, "h": h, "src_fps": round(src_fps, 3), "total": total, "frames": frames}))
`;

function decodeVideoFrames(videoAbsPath) {
  const res = spawnSync("python", ["-c", PY_DECODE_SCRIPT, videoAbsPath, String(FPS)], {
    maxBuffer: 96 * 1024 * 1024,
    encoding: "utf8",
  });
  if (res.status !== 0) {
    throw new Error(res.stderr?.trim() || "OpenCV decode failed");
  }
  return JSON.parse(res.stdout);
}

const WORKER_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"></head>
<body>
<canvas id="c"></canvas>
<script type="module">
import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from "/mp/vision_bundle.mjs";
import { HandIdentityTracker } from "/motion/handTracker.js";
import { mapBlendshapesToSchoolboy, normalizeClip, resolveAspectRatio } from "/motion/normalize.js";

let hand = null;
let pose = null;
let face = null;
let lastTs = 0;

window.__initWorker = async () => {
  const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const mk = async (fn) => {
    try { return await fn("GPU"); } catch { return await fn("CPU"); }
  };
  hand = await mk((d) => HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: "/mediapipe/models/hand_landmarker.task", delegate: d },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.42,
    minHandPresenceConfidence: 0.42,
    minTrackingConfidence: 0.42,
  }));
  pose = await mk((d) => PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: "/mediapipe/models/pose_landmarker_lite.task", delegate: d },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  }));
  face = await mk((d) => FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: "/mediapipe/models/face_landmarker.task", delegate: d },
    runningMode: "VIDEO",
    numFaces: 1,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.45,
    minFacePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  }));
  return true;
};

window.__extractJob = async (jobUrl) => {
  const data = await (await fetch(jobUrl)).json();
  const canvas = document.getElementById("c");
  canvas.width = data.w;
  canvas.height = data.h;
  const ctx = canvas.getContext("2d");
  const aspect = resolveAspectRatio(data.w, data.h);
  const tracker = new HandIdentityTracker();
  const rawFrames = [];
  let lastFace = null;

  // Ensure strictly monotonic timestamps across sequential videos in the same worker
  lastTs += 1000;

  for (let i = 0; i < data.frames.length; i++) {
    const f = data.frames[i];
    const bin = atob(f.b64);
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
    ctx.drawImage(bmp, 0, 0);
    bmp.close();

    lastTs = Math.max(lastTs + 1, lastTs + Math.round(1000 / ${FPS}));
    const poseRes = pose.detectForVideo(canvas, lastTs);
    const handRes = hand.detectForVideo(canvas, lastTs);
    const runFace = i % 2 === 0;
    const faceRes = runFace ? face.detectForVideo(canvas, lastTs) : null;

    let posePts = null;
    let poseVis = null;
    let poseConf = 0;
    if (poseRes.landmarks && poseRes.landmarks.length > 0) {
      const lm = poseRes.landmarks[0];
      posePts = lm.map((p) => [p.x, p.y, p.z]);
      poseVis = lm.slice(0, 17).map((p) => p.visibility ?? 0.85);
      poseConf = lm.slice(11, 17).reduce((acc, p) => acc + (p.visibility ?? 0.8), 0) / 6;
    }

    const candidates =
      handRes.landmarks && handRes.handedness
        ? handRes.landmarks.map((lm, idx) => ({
            pts: lm.map((p) => [p.x, p.y, p.z]),
            worldPts: handRes.worldLandmarks?.[idx]
              ? handRes.worldLandmarks[idx].map((p) => [p.x, p.y, p.z])
              : null,
            score: handRes.handedness[idx]?.[0]?.score ?? 0,
            rawLabel: handRes.handedness[idx]?.[0]?.categoryName ?? "",
          }))
        : [];

    const assigned = tracker.assign(candidates, posePts, poseVis, aspect, f.t, false);
    if (runFace) {
      const mapped = mapBlendshapesToSchoolboy(faceRes?.faceBlendshapes?.[0]?.categories);
      if (mapped) lastFace = mapped;
    }

    rawFrames.push({
      t: f.t,
      videoWidth: data.w,
      videoHeight: data.h,
      pose: posePts,
      poseVisibility: poseVis,
      leftHand: assigned.leftHand,
      rightHand: assigned.rightHand,
      leftHandWorld: assigned.leftHandWorld,
      rightHandWorld: assigned.rightHandWorld,
      face: lastFace,
      confidence: {
        pose: Number(poseConf.toFixed(3)),
        left: Number(assigned.leftConf.toFixed(3)),
        right: Number(assigned.rightConf.toFixed(3)),
        face: lastFace ? 1 : 0,
      },
    });
  }

  return normalizeClip(rawFrames, {
    fps: ${FPS},
    mirrored: false,
    source: "upload",
    videoWidth: data.w,
    videoHeight: data.h,
  });
};
</script>
</body>
</html>`;

async function startServer(jobsMap) {
  const handTrackerJs = stripTypeScriptTypes(
    fs.readFileSync(path.join(webDir, "lib/motion/handTracker.ts"), "utf8"),
    { mode: "strip" },
  );
  const normalizeJs = stripTypeScriptTypes(
    fs.readFileSync(path.join(webDir, "lib/motion/normalize.ts"), "utf8"),
    { mode: "strip" },
  );

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    if (urlPath === "/") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(WORKER_HTML);
      return;
    }
    if (urlPath === "/motion/handTracker.js") {
      res.writeHead(200, { "Content-Type": "application/javascript" });
      res.end(handTrackerJs);
      return;
    }
    if (urlPath === "/motion/normalize.js") {
      res.writeHead(200, { "Content-Type": "application/javascript" });
      res.end(normalizeJs);
      return;
    }
    if (urlPath === "/mp/vision_bundle.mjs") {
      res.writeHead(200, { "Content-Type": "application/javascript" });
      fs.createReadStream(
        path.join(webDir, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"),
      ).pipe(res);
      return;
    }
    if (urlPath.startsWith("/mediapipe/")) {
      const filePath = path.join(webDir, "public", urlPath);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const ext = path.extname(filePath);
      const ct =
        ext === ".js"
          ? "application/javascript"
          : ext === ".wasm"
            ? "application/wasm"
            : "application/octet-stream";
      res.writeHead(200, { "Content-Type": ct });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (urlPath.startsWith("/job/")) {
      const jobId = urlPath.slice(5);
      const payload = jobsMap.get(jobId);
      if (!payload) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(payload);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return server;
}

async function createChromeWorker(chromePath, port, workerId) {
  const userData = path.join(os.tmpdir(), `ugnai-mp-worker-${process.pid}-${workerId}`);
  fs.mkdirSync(userData, { recursive: true });
  const proc = spawn(
    chromePath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${userData}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      `http://127.0.0.1:${port}/`,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome launch timeout")), 15000);
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });

  const targets = await (
    await fetch(wsUrl.replace("ws://", "http://").replace(/\/devtools\/browser\/.*/, "/json"))
  ).json();
  const pageTarget = targets.find((t) => t.type === "page");
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));

  let msgId = 0;
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++msgId;
      const handler = (ev) => {
        const data = JSON.parse(ev.data);
        if (data.id === id) {
          ws.removeEventListener("message", handler);
          if (data.error) reject(new Error(JSON.stringify(data.error)));
          else resolve(data.result);
        }
      };
      ws.addEventListener("message", handler);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await cdp("Runtime.enable");
  for (let i = 0; i < 80; i++) {
    const check = await cdp("Runtime.evaluate", {
      expression: "typeof window.__initWorker",
      returnByValue: true,
    });
    if (check.result.value === "function") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await cdp("Runtime.evaluate", {
    expression: "window.__initWorker()",
    awaitPromise: true,
    returnByValue: true,
  });

  return {
    async extract(jobId) {
      const res = await cdp("Runtime.evaluate", {
        expression: `window.__extractJob("/job/${jobId}")`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text || "Extraction JS error");
      }
      return res.result.value;
    },
    close() {
      try { ws.close(); } catch {}
      try { proc.kill(); } catch {}
      try { fs.rmSync(userData, { recursive: true, force: true }); } catch {}
    },
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });
  const queue = JSON.parse(fs.readFileSync(queuePath, "utf8"));
  const glbBytes = fs.readFileSync(glbPath);
  const makeSkeleton = () => buildHabiSkeletonFromGlb(glbBytes);
  const makeRetargeter = (root) => new SchoolboyRetargeter(root);

  const state = fs.existsSync(statePath)
    ? JSON.parse(fs.readFileSync(statePath, "utf8"))
    : { labels: {} };

  const targetIds = Object.keys(queue)
    .sort((a, b) => Number(a) - Number(b))
    .filter((id) => !opts.ids || opts.ids.has(id))
    .filter((id) => {
      if (!opts.onlyUnready) return true;
      const tried = state.labels[id]?.tried;
      if (!tried) return true;
      return !Object.values(tried).some((t) => t.classification === "Ready for visual review");
    });

  console.log(
    `FSL-105 extraction: labels=${targetIds.length}, minCandidates=${opts.minCandidates}, maxCandidates=${opts.maxCandidates}, workers=${opts.workers}`,
  );

  const jobsMap = new Map();
  const server = await startServer(jobsMap);
  const port = server.address().port;
  const chromePath = findChromePath();

  const workers = [];
  for (let w = 0; w < opts.workers; w++) {
    workers.push(await createChromeWorker(chromePath, port, w));
  }
  console.log(`Started ${workers.length} Chrome MediaPipe worker(s) on port ${port}.`);

  const saveState = () => {
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
  };

  // Process labels in parallel using the worker pool
  let nextLabelIdx = 0;
  let completedCount = 0;

  async function runWorkerLoop(worker, workerIdx) {
    while (nextLabelIdx < targetIds.length) {
      const id = targetIds[nextLabelIdx++];
      const entry = queue[id];
      const candidates = entry.train || [];
      const limit = Math.min(candidates.length, opts.maxCandidates);

      if (!state.labels[id]) {
        state.labels[id] = { label: entry.label.trim(), category: entry.category, tried: {} };
      }

      let bestReady = null;
      let readyCount = 0;

      for (let ci = 0; ci < limit; ci++) {
        const relMov = candidates[ci];
        const sampleStem = path.basename(relMov, path.extname(relMov));
        const outFile = `${id}__${sampleStem}.json`;
        const outAbs = path.join(outDir, outFile);

        let clip = null;
        if (!opts.force && fs.existsSync(outAbs)) {
          try {
            clip = JSON.parse(fs.readFileSync(outAbs, "utf8"));
          } catch {
            clip = null;
          }
        }

        if (!clip) {
          try {
            const movAbs = path.join(fslDatasetDir, relMov);
            const decoded = decodeVideoFrames(movAbs);
            const jobId = `${workerIdx}-${id}-${sampleStem}`;
            jobsMap.set(jobId, JSON.stringify(decoded));
            try {
              clip = await worker.extract(jobId);
              clip.sourceDataset = "fsl-105";
              clip.sourceId = Number(id);
              clip.sourceLabel = entry.label.trim();
              clip.sourceSample = relMov;
              clip.srcFps = decoded.src_fps;
              fs.writeFileSync(outAbs, JSON.stringify(clip), "utf8");
            } finally {
              jobsMap.delete(jobId);
            }
          } catch (err) {
            state.labels[id].tried[relMov] = {
              classification: "Tracking failed",
              score: 0,
              issues: [err instanceof Error ? err.message : "Extraction error"],
            };
            continue;
          }
        }

        const qa = evaluateClipAgainstHabi(clip, makeSkeleton, makeRetargeter);
        state.labels[id].tried[relMov] = {
          file: `fsl-105/${outFile}`,
          classification: qa.classification,
          score: qa.score,
          activeHandFrames: qa.activeHandFrames,
          poseTrackedRatio: qa.poseTrackedRatio,
          faceTrackedRatio: qa.faceTrackedRatio,
          maxClampDeg: qa.maxClampDeg,
          maxWristJumpCm: qa.maxWristJumpCm,
          issues: qa.issues,
        };

        if (qa.classification === "Ready for visual review") {
          readyCount++;
          if (!bestReady || qa.score > bestReady.score) {
            bestReady = { sample: relMov, score: qa.score };
          }
        }

        // Stop early once we have evaluated at least minCandidates AND found a strong Ready clip
        if (ci + 1 >= opts.minCandidates && bestReady && bestReady.score >= 88) {
          break;
        }
      }

      completedCount++;
      const bestTried = Object.entries(state.labels[id].tried).sort(
        (a, b) => b[1].score - a[1].score,
      )[0];
      console.log(
        `[${completedCount}/${targetIds.length}] id=${id.padStart(3)} ${entry.label.trim().padEnd(18)} | tried=${Object.keys(state.labels[id].tried).length} | best=${bestTried?.[1].classification} (${bestTried?.[1].score}) | active=${bestTried?.[1].activeHandFrames}`,
      );
      saveState();
    }
  }

  try {
    await Promise.all(workers.map((w, idx) => runWorkerLoop(w, idx)));
  } finally {
    workers.forEach((w) => w.close());
    server.close();
    saveState();
  }

  console.log("FSL-105 extraction batch complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
