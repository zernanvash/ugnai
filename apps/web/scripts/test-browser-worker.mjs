// Real-browser Module Web Worker parity & latency harness for UGN.AI Recognition V3.
// Runs in local Chrome/Edge headless via CDP over an ephemeral 127.0.0.1 server.
// Uses deterministic synthetic fixtures ONLY (zero private references, zero webcam, zero public routes).
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  RECOGNITION_V3_CONFIG,
  extractV3Sequence,
  percentile,
  predictFromRanked,
  rankConcepts,
} from "../lib/motion/recognitionV3.mjs";
import { buildSyntheticClip } from "./evaluate-independent.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTION_DIR = path.resolve(__dirname, "..", "lib", "motion");
const FP_TOLERANCE = 1e-12;

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function mirrorClip(clip) {
  return {
    ...clip,
    frames: clip.frames.map((f) => ({
      ...f,
      leftHand: f.rightHand ? f.rightHand.map(([x, y, z]) => [-x, y, z]) : null,
      rightHand: f.leftHand ? f.leftHand.map(([x, y, z]) => [-x, y, z]) : null,
      confidence: { pose: f.confidence.pose, left: f.confidence.right, right: f.confidence.left },
    })),
  };
}

function resampleClipTempo(clip, factor) {
  // factor = 2 -> 2x slower (twice as many frames at 24fps); factor = 0.5 -> 2x faster (half frames)
  const src = clip.frames;
  const targetLen = Math.max(8, Math.round(src.length * factor));
  const frames = [];
  for (let i = 0; i < targetLen; i++) {
    const srcIdx = Math.min(src.length - 1, Math.round((i / (targetLen - 1)) * (src.length - 1)));
    frames.push({ ...src[srcIdx], t: i / 24 });
  }
  return { ...clip, frames };
}

function buildParitySuite() {
  const templates = [];
  for (const cid of RECOGNITION_V3_CONFIG.concepts) {
    for (const idx of [1, 2]) {
      templates.push({
        conceptId: cid,
        sourceId: `syn_tpl_${cid}_${idx}`,
        frames: buildSyntheticClip(cid, idx * 0.2).frames,
      });
    }
  }

  const helloClip = buildSyntheticClip("hello", 0.35);
  const twoClip = buildSyntheticClip("two", 0.35);
  const missingHandClip = {
    frames: helloClip.frames.map((f) => ({ ...f, leftHand: null, rightHand: null, confidence: { pose: 1, left: 0, right: 0 } })),
  };
  const nanClip = structuredClone(helloClip);
  nanClip.frames[5].rightHand[4][0] = NaN;

  // Threshold-boundary and exact-tie synthetic vector cases
  const tieTemplates = [
    { conceptId: "hello", sourceId: "tie_h", vector: [[0.1, 0], [0.1, 0]] },
    { conceptId: "thanks", sourceId: "tie_t", vector: [[0.3, 0], [0.3, 0]] },
  ];
  const boundaryTemplates = [
    { conceptId: "hello", sourceId: "bnd_h", vector: [[0.0, 0], [0.0, 0]] },
    { conceptId: "thanks", sourceId: "bnd_t", vector: [[2.0, 0], [2.0, 0]] },
  ];

  const frameCases = [
    { name: "target_hello", query: { sourceId: "q_hello", frames: helloClip.frames } },
    { name: "target_thanks", query: { sourceId: "q_thanks", frames: buildSyntheticClip("thanks", 0.35).frames } },
    { name: "target_one", query: { sourceId: "q_one", frames: buildSyntheticClip("one", 0.35).frames } },
    { name: "target_two", query: { sourceId: "q_two", frames: twoClip.frames } },
    { name: "target_three", query: { sourceId: "q_three", frames: buildSyntheticClip("three", 0.35).frames } },
    { name: "mirrored_left_two", query: { sourceId: "q_two_mirror", frames: mirrorClip(twoClip).frames } },
    { name: "slow_tempo_hello", query: { sourceId: "q_hello_slow", frames: resampleClipTempo(helloClip, 1.8).frames } },
    { name: "fast_tempo_hello", query: { sourceId: "q_hello_fast", frames: resampleClipTempo(helloClip, 0.6).frames } },
    { name: "missing_hand", query: { sourceId: "q_missing", frames: missingHandClip.frames } },
    { name: "invalid_nan_frame", query: { sourceId: "q_nan", frames: nanClip.frames } },
    { name: "unrelated_motion", query: { sourceId: "q_unrelated", frames: buildSyntheticClip("ctrl_static_palm", 0).frames } },
  ];

  const vectorCases = [
    { name: "exact_tie", templates: tieTemplates, query: { sourceId: "q_tie", vector: [[0.2, 0], [0.2, 0]] } },
    { name: "boundary_just_below_035", templates: boundaryTemplates, query: { sourceId: "q_b_in", vector: [[0.349, 0], [0.349, 0]] } },
    { name: "boundary_just_above_035", templates: boundaryTemplates, query: { sourceId: "q_b_out", vector: [[0.351, 0], [0.351, 0]] } },
  ];

  return { templates, frameCases, vectorCases };
}

function runInNode(suite) {
  const tplVectors = suite.templates.map((t) => ({
    ...t,
    vector: extractV3Sequence(t.frames, RECOGNITION_V3_CONFIG),
  }));

  const results = {};
  for (const c of suite.frameCases) {
    const vector = extractV3Sequence(c.query.frames, RECOGNITION_V3_CONFIG);
    const r = rankConcepts({ sourceId: c.query.sourceId, vector }, tplVectors, {
      k: RECOGNITION_V3_CONFIG.matching.k,
      selectionMode: RECOGNITION_V3_CONFIG.matching.selectionMode,
    });
    const d = predictFromRanked(r, RECOGNITION_V3_CONFIG.matching);
    results[c.name] = { vector, ranked: r.ranked, decision: d };
  }
  for (const c of suite.vectorCases) {
    const r = rankConcepts(c.query, c.templates, {
      k: RECOGNITION_V3_CONFIG.matching.k,
      selectionMode: RECOGNITION_V3_CONFIG.matching.selectionMode,
    });
    const d = predictFromRanked(r, RECOGNITION_V3_CONFIG.matching);
    results[c.name] = { vector: c.query.vector, ranked: r.ranked, decision: d };
  }
  return results;
}

function maxVectorDiff(a, b) {
  if (a === null && b === null) return 0;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return Infinity;
  let maxD = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return Infinity;
    for (let j = 0; j < a[i].length; j++) {
      const diff = Math.abs(a[i][j] - b[i][j]);
      if (diff > maxD) maxD = diff;
    }
  }
  return maxD;
}

function createHarnessHtml() {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>UGN.AI V3 Worker Parity Harness</title></head>
<body>
<script type="module">
// Spy on getUserMedia to verify zero camera requests.
window.__cameraRequests = 0;
if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
  const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (...args) => {
    window.__cameraRequests++;
    return orig(...args);
  };
}

function createWorkerClient() {
  const worker = new Worker("/recognitionWorker.mjs", { type: "module" });
  const waiters = new Map();
  let nextId = 1;
  const droppedEvents = [];

  worker.addEventListener("message", (ev) => {
    const msg = ev.data;
    if (msg.type === "dropped") droppedEvents.push(msg);
    const w = waiters.get(msg.requestId);
    if (w) {
      waiters.delete(msg.requestId);
      w.resolve(msg);
    }
  });

  function send(payload) {
    const requestId = nextId++;
    return new Promise((resolve, reject) => {
      waiters.set(requestId, { resolve, reject });
      worker.postMessage({ ...payload, requestId });
    });
  }

  return { worker, send, droppedEvents };
}

window.runBrowserSuite = async (suite, benchSamples = 60) => {
  // 1. Measure cold startup
  const tCold0 = performance.now();
  const client = createWorkerClient();
  const ready = await client.send({ type: "init", templates: suite.templates });
  const coldStartupMs = performance.now() - tCold0;

  // 2. Run parity frame cases
  const parity = {};
  let epoch = 1;
  for (const c of suite.frameCases) {
    const res = await client.send({ type: "score", epoch: epoch++, query: c.query, includeVector: true });
    parity[c.name] = { vector: res.vector ?? null, ranked: res.ranked, decision: res.decision };
  }

  // 3. Run vector boundary / tie cases
  for (const c of suite.vectorCases) {
    const vecClient = createWorkerClient();
    await vecClient.send({ type: "init", templates: c.templates });
    const res = await vecClient.send({ type: "score", epoch: 1, query: c.query, includeVector: false });
    parity[c.name] = { vector: c.query.vector, ranked: res.ranked, decision: res.decision };
    vecClient.worker.terminate();
  }

  // 4. Test bounded pending work & stale-result rejection (burst of 8 rapid epochs)
  const burstPromises = [];
  const baseEpoch = epoch + 10;
  for (let i = 0; i < 8; i++) {
    burstPromises.push(
      client.send({ type: "score", epoch: baseEpoch + i, query: suite.frameCases[0].query, includeVector: false }),
    );
  }
  const burstResponses = await Promise.all(burstPromises);
  const droppedCount = burstResponses.filter((r) => r.type === "dropped").length;
  const lastResp = burstResponses[burstResponses.length - 1];

  // 5. Warm latency benchmark (N = benchSamples)
  const workerTimes = [];
  const rttTimes = [];
  const benchEpochStart = baseEpoch + 100;
  for (let i = 0; i < benchSamples; i++) {
    const q = suite.frameCases[i % 5].query;
    const t0 = performance.now();
    const res = await client.send({ type: "score", epoch: benchEpochStart + i, query: q, includeVector: false });
    rttTimes.push(performance.now() - t0);
    workerTimes.push(res.workerMs);
  }

  // 6. Test worker termination
  client.worker.terminate();
  let pingAfterTerminateResponded = false;
  const pingDone = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 150);
    client.send({ type: "ping" }).then(() => {
      clearTimeout(timer);
      pingAfterTerminateResponded = true;
      resolve(true);
    });
  });
  await pingDone;

  return {
    configVersion: ready.configVersion,
    templateCount: ready.templateCount,
    coldStartupMs,
    workerInitMs: ready.initMs,
    parity,
    lifecycle: {
      burstTotal: burstResponses.length,
      droppedCount,
      latestEpochSucceeded: lastResp.type === "result" && lastResp.epoch === baseEpoch + 7,
      terminatedCleanly: !pingAfterTerminateResponded,
    },
    bench: {
      sampleCount: benchSamples,
      workerTimes,
      rttTimes,
    },
    cameraRequests: window.__cameraRequests,
  };
};
</script>
</body>
</html>`;
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    close() {
      ws.close();
    },
  };
}

async function main() {
  const browserExe = findBrowserExecutable();
  if (!browserExe) {
    console.error("BLOCKED: No local Chrome or Edge binary found for real-browser Web Worker verification.");
    process.exit(1);
  }

  // Ephemeral local-only HTTP server serving pure V3 core + worker + harness
  const server = http.createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(createHarnessHtml());
      return;
    }
    if (req.url === "/recognitionV3.mjs") {
      res.writeHead(200, { "content-type": "application/javascript; charset=utf-8" });
      res.end(fs.readFileSync(path.join(MOTION_DIR, "recognitionV3.mjs")));
      return;
    }
    if (req.url === "/recognitionWorker.mjs") {
      res.writeHead(200, { "content-type": "application/javascript; charset=utf-8" });
      res.end(fs.readFileSync(path.join(MOTION_DIR, "recognitionWorker.mjs")));
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-cdp-v3-"));

  const chrome = spawn(
    browserExe,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      `${origin}/`,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  let wsUrl = null;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Timed out waiting for DevTools WebSocket")), 15000);
    const onData = (chunk) => {
      const m = String(chunk).match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        wsUrl = m[1];
        clearTimeout(timeout);
        resolve();
      }
    };
    chrome.stderr.on("data", onData);
    chrome.stdout.on("data", onData);
    chrome.on("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Browser exited early with code ${code}`));
    });
  });

  let browserCdp;
  let pageCdp;
  try {
    browserCdp = await createCdpClient(wsUrl);
    const versionInfo = await browserCdp.send("Browser.getVersion");

    // Find page target
    const httpPort = new URL(wsUrl).port;
    const targetsResp = await fetch(`http://127.0.0.1:${httpPort}/json/list`);
    const targets = await targetsResp.json();
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error("No CDP page target found");

    pageCdp = await createCdpClient(pageTarget.webSocketDebuggerUrl);
    const externalRequests = [];
    await pageCdp.send("Network.enable");
    pageCdp.on("Network.requestWillBeSent", (params) => {
      const url = params.request?.url ?? "";
      if (url && !url.startsWith(origin) && !url.startsWith("data:") && !url.startsWith("blob:")) {
        externalRequests.push(url);
      }
    });

    await pageCdp.send("Page.enable");
    await pageCdp.send("Page.navigate", { url: `${origin}/` });
    // Wait until window.runBrowserSuite is defined
    for (let i = 0; i < 40; i++) {
      const check = await pageCdp.send("Runtime.evaluate", {
        expression: "typeof window.runBrowserSuite === 'function'",
        returnByValue: true,
      });
      if (check.result?.value === true) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    const suite = buildParitySuite();
    const nodeResults = runInNode(suite);

    const evalRes = await pageCdp.send("Runtime.evaluate", {
      expression: `window.runBrowserSuite(${JSON.stringify(suite)}, 60)`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (evalRes.exceptionDetails) {
      throw new Error(`Browser harness exception: ${JSON.stringify(evalRes.exceptionDetails)}`);
    }
    const browserData = evalRes.result.value;

    // Compare Node vs Browser parity across all cases
    const mismatches = [];
    let maxObservedVectorDiff = 0;
    let maxObservedScoreDiff = 0;

    for (const [name, nodeRes] of Object.entries(nodeResults)) {
      const bRes = browserData.parity[name];
      if (!bRes) {
        mismatches.push(`${name}: missing browser result`);
        continue;
      }
      const vDiff = maxVectorDiff(nodeRes.vector, bRes.vector);
      if (vDiff > maxObservedVectorDiff) maxObservedVectorDiff = vDiff;
      if (vDiff > FP_TOLERANCE) {
        mismatches.push(`${name}: feature vector maxAbsDiff=${vDiff} > ${FP_TOLERANCE}`);
      }
      const nodeOrder = nodeRes.ranked.map((r) => r.conceptId);
      const browserOrder = bRes.ranked.map((r) => r.conceptId);
      if (JSON.stringify(nodeOrder) !== JSON.stringify(browserOrder)) {
        mismatches.push(`${name}: candidate order mismatch node=${nodeOrder} vs browser=${browserOrder}`);
      }
      for (let i = 0; i < nodeRes.ranked.length; i++) {
        const sDiff = Math.abs(nodeRes.ranked[i].score - bRes.ranked[i].score);
        if (sDiff > maxObservedScoreDiff) maxObservedScoreDiff = sDiff;
        if (sDiff > FP_TOLERANCE) {
          mismatches.push(`${name}: score[${i}] diff=${sDiff} > ${FP_TOLERANCE}`);
        }
      }
      if (
        nodeRes.decision.prediction !== bRes.decision.prediction ||
        nodeRes.decision.outcome !== bRes.decision.outcome ||
        nodeRes.decision.reason !== bRes.decision.reason
      ) {
        mismatches.push(
          `${name}: decision mismatch node=${JSON.stringify(nodeRes.decision)} vs browser=${JSON.stringify(bRes.decision)}`,
        );
      }
    }

    if (browserData.configVersion !== RECOGNITION_V3_CONFIG.version) {
      mismatches.push(`configVersion mismatch: ${browserData.configVersion}`);
    }
    if (!browserData.lifecycle.latestEpochSucceeded || browserData.lifecycle.droppedCount < 1) {
      mismatches.push(`bounded queue / stale-epoch check failed: ${JSON.stringify(browserData.lifecycle)}`);
    }
    if (!browserData.lifecycle.terminatedCleanly) {
      mismatches.push("worker.terminate() did not stop worker cleanly");
    }
    if (browserData.cameraRequests !== 0) {
      mismatches.push(`Unexpected camera requests: ${browserData.cameraRequests}`);
    }
    if (externalRequests.length !== 0) {
      mismatches.push(`Unexpected external network requests: ${externalRequests.join(", ")}`);
    }

    const report = {
      browser: versionInfo.product,
      device: `${os.platform()} ${os.arch()} | ${os.cpus().length} logical CPUs | Node ${process.version}`,
      configVersion: browserData.configVersion,
      parityCasesChecked: Object.keys(nodeResults).length,
      fpTolerance: FP_TOLERANCE,
      maxObservedVectorDiff,
      maxObservedScoreDiff,
      lifecycle: browserData.lifecycle,
      cameraRequests: browserData.cameraRequests,
      externalNetworkRequests: externalRequests.length,
      timing: {
        sampleCount: browserData.bench.sampleCount,
        coldStartupMs: +browserData.coldStartupMs.toFixed(2),
        workerInitMs: +browserData.workerInitMs.toFixed(2),
        warmWorkerP50Ms: +percentile(browserData.bench.workerTimes, 0.5).toFixed(3),
        warmWorkerP95Ms: +percentile(browserData.bench.workerTimes, 0.95).toFixed(3),
        warmRoundTripP50Ms: +percentile(browserData.bench.rttTimes, 0.5).toFixed(3),
        warmRoundTripP95Ms: +percentile(browserData.bench.rttTimes, 0.95).toFixed(3),
      },
      mismatches,
    };

    console.log("Browser Module Web Worker Parity & Latency Report");
    console.log(JSON.stringify(report, null, 2));
    if (mismatches.length > 0) {
      console.error("BROWSER PARITY FAILED!");
      process.exitCode = 1;
    } else {
      console.log("BROWSER PARITY & WORKER READINESS PASSED (0 mismatches).");
    }
  } finally {
    pageCdp?.close();
    browserCdp?.close();
    chrome.kill();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore transient Windows file lock on browser teardown
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
