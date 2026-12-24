/**
 * Browser visual verification & evidence capture for /lab/sign-library (Hydrogen handout).
 *
 * Uses headless Chrome + WebGL (ANGLE D3D11) via Node 24 CDP WebSocket.
 * Captures private PNG evidence under research/visualizations/motion-repair/<mode>/
 * (git-ignored, never inside apps/web/public/ or .cache/).
 *
 * Usage:
 *   node scripts/verify-gallery-visual.mjs --mode before|after [--url http://127.0.0.1:3001]
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");

function parseArgs(argv) {
  let mode = "before";
  let baseUrl = "http://127.0.0.1:3001";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--mode" && argv[i + 1]) mode = argv[++i];
    if (argv[i] === "--url" && argv[i + 1]) baseUrl = argv[++i];
  }
  return { mode, baseUrl };
}

function findChrome() {
  const candidates = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("Chrome or Edge not found.");
  return found;
}

async function main() {
  const { mode, baseUrl } = parseArgs(process.argv.slice(2));
  const outDir = path.join(repoRoot, "research", "visualizations", "motion-repair", mode);
  fs.mkdirSync(outDir, { recursive: true });

  const userData = path.join(os.tmpdir(), `ugnai-visual-${mode}-${process.pid}`);
  fs.mkdirSync(userData, { recursive: true });

  const chrome = spawn(
    findChrome(),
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
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome launch timeout")), 15000);
    chrome.stderr.on("data", (d) => {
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

  const consoleErrors = [];
  const pageErrors = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params?.exceptionDetails?.text || "Exception");
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      consoleErrors.push(
        (msg.params.args || []).map((a) => a.value || a.description || "").join(" "),
      );
    }
  });

  await cdp("Runtime.enable");
  await cdp("Page.enable");

  // Instrument getUserMedia detection via Page.addScriptToEvaluateOnNewDocument
  await cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      window.__cameraRequested = false;
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = (...args) => {
          window.__cameraRequested = true;
          return orig(...args);
        };
      }
    `,
  });

  async function waitFor(expr, timeoutMs = 25000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      const r = await cdp("Runtime.evaluate", { expression: expr, returnByValue: true });
      if (r.result?.value) return r.result.value;
      await new Promise((res) => setTimeout(res, 120));
    }
    throw new Error("Timeout waiting for: " + expr);
  }

  async function evalJs(expression) {
    const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error("Browser JS error: " + JSON.stringify(r.exceptionDetails));
    }
    return r.result?.value;
  }

  async function captureStage(fileName) {
    const clip = await evalJs(`(() => {
      const el = document.querySelector('.habi-gallery-stage');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height, scale: 1 };
    })()`);
    const shot = await cdp("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" });
    fs.writeFileSync(path.join(outDir, fileName), Buffer.from(shot.data, "base64"));
  }

  async function selectSign(labelText, datasetValue = "all") {
    await evalJs(`(() => {
      const sel = document.getElementById('lib-dataset');
      if (sel && sel.value !== '${datasetValue}') {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, '${datasetValue}');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const inp = document.getElementById('lib-search');
      const inpSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      inpSetter.call(inp, ${JSON.stringify(labelText)});
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitFor(
      `Array.from(document.querySelectorAll('.sign-list-title')).some(el => el.textContent.trim().toUpperCase() === ${JSON.stringify(labelText.toUpperCase())})`,
    );
    await evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('.sign-list-btn')).find(b =>
        b.querySelector('.sign-list-title')?.textContent?.trim().toUpperCase() === ${JSON.stringify(labelText.toUpperCase())}
      );
      if (!btn) throw new Error('Sign button not found: ${labelText}');
      btn.click();
    })()`);
    await waitFor(
      `document.querySelector('.viewer-head h2')?.textContent?.trim().toUpperCase() === ${JSON.stringify(labelText.toUpperCase())} && Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Play'))?.disabled === false && !(document.querySelector('.habi-stage-tag')?.textContent || '').includes('Loading')`,
    );
    await new Promise((r) => setTimeout(r, 150));
  }

  async function setViewPreset(presetLabel) {
    await evalJs(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === ${JSON.stringify(presetLabel)});
      if (!b) throw new Error('Preset not found: ${presetLabel}');
      b.click();
    })()`);
    await new Promise((r) => setTimeout(r, 120));
  }

  async function setFrameViaScrub(frame1Based) {
    await evalJs(`(() => {
      const el = document.getElementById('frame-scrub');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(${frame1Based - 1}));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await waitFor(
      `(document.querySelector('.habi-stage-tag')?.textContent || '').startsWith('Frame ${frame1Based} /')`,
    );
    await new Promise((r) => setTimeout(r, 80));
  }

  async function stepFrames(steps) {
    for (let s = 0; s < steps; s++) {
      await evalJs(`document.querySelector('button[aria-label="Step forward one frame"]')?.click()`);
      await new Promise((r) => setTimeout(r, 40));
    }
  }

  const report = { mode, baseUrl, checks: {}, consoleErrors, pageErrors };

  try {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp("Page.navigate", { url: `${baseUrl}/lab/sign-library` });
    await waitFor("document.readyState === 'complete'");
    await waitFor("document.querySelectorAll('.sign-list-btn').length > 0");
    await waitFor("document.querySelector('.habi-gallery-stage canvas') !== null");

    // 1. Inspect HOW_MANY (frames 21..30 at 0.25x, front + side, stepping vs playback)
    await selectSign("HOW_MANY", "transactional-fsl");
    const howManyMeta = await evalJs(`(() => ({
      heading: document.querySelector('.viewer-head h2')?.textContent,
      sub: document.querySelector('.viewer-sub')?.textContent,
      provenance: Array.from(document.querySelectorAll('.detail-box')).map(d => d.textContent).join(' | '),
    }))()`);
    report.checks.howManyConfirmed = howManyMeta.provenance.includes("HOW_MANY_17.npy");

    // Step frames 21..30 from Front
    await setViewPreset("Front");
    await setFrameViaScrub(21);
    const stepLabels = [];
    for (let f = 21; f <= 30; f++) {
      if (f > 21) await stepFrames(1);
      const tag = await evalJs(`document.querySelector('.habi-stage-tag')?.textContent`);
      stepLabels.push(tag);
      if ([21, 22, 24, 25, 26, 27, 28, 30].includes(f)) {
        await captureStage(`how_many_step_front_f${f}.png`);
      }
    }

    // Side view on key HOW_MANY frames 21, 25, 26, 28
    await setViewPreset("Side");
    for (const f of [21, 25, 26, 28]) {
      await setFrameViaScrub(f);
      await captureStage(`how_many_scrub_side_f${f}.png`);
    }

    // 0.25x playback starting from frame 20 and capturing frames around 22-28
    await setViewPreset("Front");
    await setFrameViaScrub(20);
    await evalJs(`(() => {
      Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === '0.25×')?.click();
      Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === 'Play')?.click();
    })()`);
    const playObserved = [];
    for (let k = 0; k < 10; k++) {
      await new Promise((r) => setTimeout(r, 180));
      const tag = await evalJs(`document.querySelector('.habi-stage-tag')?.textContent`);
      playObserved.push(tag);
      if (k === 2 || k === 5 || k === 8) {
        await captureStage(`how_many_play025_k${k}.png`);
      }
    }
    await evalJs(`Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === 'Pause')?.click()`);

    // 1x playback check
    await evalJs(`(() => {
      Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === '1×')?.click();
      Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === 'Replay')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 350));
    const play1xTag = await evalJs(`document.querySelector('.habi-stage-tag')?.textContent`);
    await evalJs(`Array.from(document.querySelectorAll('button')).find(x => x.textContent?.trim() === 'Pause')?.click()`);

    report.checks.howMany = { stepLabels, playObserved, play1xTag };

    // 2. Capture nominated key frames across front, side, close-up
    const targets = [
      { label: "COIN", ds: "transactional-fsl", frame: 46, views: ["Front", "Side", "Close-up"] },
      { label: "MAN", ds: "fsl-105", frame: 37, views: ["Front", "Close-up"] },
      { label: "UNCLE", ds: "fsl-105", frame: 51, views: ["Front", "Side"] },
      { label: "WHITE", ds: "fsl-105", frame: 38, views: ["Front", "Side"] },
      { label: "KNOW", ds: "fsl-105", frame: 50, views: ["Front", "Close-up"] },
      { label: "HELLO", ds: "transactional-fsl", frame: 8, views: ["Front"] },
      { label: "TWO", ds: "fsl-105", frame: 47, views: ["Front"] },
      { label: "BLACK", ds: "fsl-105", frame: 48, views: ["Front"] },
      { label: "SEPTEMBER", ds: "fsl-105", frame: 43, views: ["Front"] },
    ];
    for (const item of targets) {
      await selectSign(item.label, item.ds);
      for (const v of item.views) {
        await setViewPreset(v);
        await setFrameViaScrub(item.frame);
        await captureStage(`${item.ds}_${item.label}_f${item.frame}_${v.toLowerCase()}.png`);
      }
    }

    report.checks.cameraRequested = await evalJs(`window.__cameraRequested`);
    report.checks.desktopOverflow = await evalJs(
      `document.documentElement.scrollWidth > window.innerWidth`,
    );

    // Narrow mobile check (375px)
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 812,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await new Promise((r) => setTimeout(r, 200));
    report.checks.mobileOverflow = await evalJs(
      `document.documentElement.scrollWidth > window.innerWidth`,
    );
  } finally {
    fs.writeFileSync(path.join(outDir, "_visual_report.json"), JSON.stringify(report, null, 2), "utf8");
    try { ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { fs.rmSync(userData, { recursive: true, force: true }); } catch {}
  }

  console.log("Visual verification complete:", JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
