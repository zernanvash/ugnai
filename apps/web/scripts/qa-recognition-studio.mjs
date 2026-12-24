// Automated headless Chrome CDP browser QA for /lab/recognition (dev + production 404).
// Zero external network requests, zero hardware camera calls, 1280px & 320px responsive checks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");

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

async function waitForHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      return res.status;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();

    ws.addEventListener("open", () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(event, fn) {
          if (!listeners.has(event)) listeners.set(event, []);
          listeners.get(event).push(fn);
        },
        close() {
          ws.close();
        },
      });
    });

    ws.addEventListener("error", reject);
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    });
  });
}

async function evalJs(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS exception: ${res.exceptionDetails.text ?? JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

async function waitUntil(cdp, predicateExpr, timeoutMs = 10000, label = "condition") {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await evalJs(cdp, `Boolean(${predicateExpr})`);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  const snap = await evalJs(cdp, "document.body.innerText");
  throw new Error(`Timed out waiting for ${label}. Page text:\n${snap}`);
}

function killTree(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      proc.kill("SIGTERM");
    }
  } catch {
    // ignore
  }
}

function setSelectExpr(val) {
  return `(() => {
    const sel = document.querySelector("select");
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    setter.call(sel, ${JSON.stringify(val)});
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  })()`;
}

async function main() {
  const chromePath = findBrowserExecutable();
  if (!chromePath) throw new Error("No local Chrome/Edge executable found");

  const devPort = 3015;
  const prodPort = 3016;
  const cdpPort = 9235;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-studio-qa-"));

  const devServer = spawn("cmd.exe", ["/c", `npx next dev --webpack -H 127.0.0.1 -p ${devPort}`], {
    cwd: WEB_DIR,
    stdio: "ignore",
  });
  let prodServer = null;
  let chrome = null;
  let cdp = null;

  try {
    const devStatus = await waitForHttp(`http://127.0.0.1:${devPort}/lab/recognition`, 60000);
    if (devStatus !== 200) throw new Error(`Expected dev /lab/recognition 200, got ${devStatus}`);

    chrome = spawn(
      chromePath,
      [
        "--headless=new",
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${userDataDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--window-size=1280,800",
        "about:blank",
      ],
      { stdio: "ignore" },
    );

    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`, 20000);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json();
    const pageTarget = targets.find((t) => t.type === "page");
    cdp = await createCdpClient(pageTarget.webSocketDebuggerUrl);

    const externalRequests = [];
    const consoleErrors = [];
    const pageErrors = [];

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });

    // Spy on navigator.mediaDevices.getUserMedia before page load
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        window.__cameraCalls = 0;
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = function(...args) {
            window.__cameraCalls += 1;
            return orig(...args);
          };
        }
      `,
    });

    cdp.on("Network.requestWillBeSent", ({ request }) => {
      const url = request?.url ?? "";
      if (
        url.startsWith("http://") ||
        url.startsWith("https://")
      ) {
        if (!url.startsWith(`http://127.0.0.1:${devPort}`) && !url.startsWith(`http://localhost:${devPort}`)) {
          externalRequests.push(url);
        }
      }
    });
    cdp.on("Runtime.consoleAPICalled", ({ type, args }) => {
      if (type === "error") {
        consoleErrors.push(args.map((a) => a.value ?? a.description ?? "").join(" "));
      }
    });
    cdp.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      pageErrors.push(exceptionDetails?.text ?? "Uncaught exception");
    });

    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${devPort}/lab/recognition` });
    await waitUntil(cdp, `document.body?.innerText?.includes("Waiting")`, 25000, "worker ready");

    // 1. Desktop 1280px overflow check
    const desktopOverflow = await evalJs(
      cdp,
      `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
    );
    if (desktopOverflow) throw new Error("Horizontal overflow detected at 1280px");

    // 2. Full-clip mode: Analyze Hello, check collapsed diagnostics & Habi toggle
    const detailsInitiallyClosed = await evalJs(cdp, `!document.querySelector("details").open`);
    if (!detailsInitiallyClosed) throw new Error("Diagnostics <details> should be collapsed by default");

    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Analyze")).click()`);
    await waitUntil(cdp, `document.querySelector("h2")?.textContent === "Hello / Kumusta"`, 8000, "Full clip Hello result");

    await evalJs(cdp, `document.querySelector("details summary").click()`);
    const hasDistances = await evalJs(cdp, `document.querySelector("details").open && document.querySelectorAll("details ol li").length === 5`);
    if (!hasDistances) throw new Error("Expected 5 candidate distances inside diagnostics");

    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Compare with Habi")).click()`);
    await waitUntil(cdp, `document.body.innerText.includes("Habi · Hello")`, 5000, "Habi comparison open");
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Hide Habi")).click()`);

    // 3. Full-clip controls: Unrelated motion & Tracking loss
    await evalJs(cdp, setSelectExpr("ctrl_static_palm"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Analyze")).click()`);
    await waitUntil(cdp, `document.querySelector("h2")?.textContent === "No prediction"`, 8000, "Unrelated motion abstention");

    await evalJs(cdp, setSelectExpr("missing"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Analyze")).click()`);
    await waitUntil(cdp, `document.querySelector("h2")?.textContent === "Insufficient tracking"`, 8000, "Tracking loss state");

    // 4. Keyboard-only switch to Simulated stream tab
    await evalJs(cdp, `(() => {
      const tab = Array.from(document.querySelectorAll("[role='tab']")).find(b => b.textContent.includes("Simulated stream"));
      tab.focus();
    })()`);
    await cdp.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "char",
      key: "Enter",
      code: "Enter",
      text: "\r",
      unmodifiedText: "\r",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await waitUntil(cdp, `document.body.innerText.includes("Simulated timed frames")`, 5000, "Simulated stream mode active");

    // 5. Simulated stream (Manual): Hello attempt
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Start attempt")).click()`);
    await waitUntil(cdp, `document.querySelector("h2")?.textContent === "Hello / Kumusta"`, 8000, "Manual stream Hello match");

    // 6. Simulated stream (Cancel mid-capture): leading_trailing_rest
    await evalJs(cdp, setSelectExpr("leading_trailing_rest"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Start attempt")).click()`);
    await new Promise((r) => setTimeout(r, 150));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Cancel").click()`);
    await new Promise((r) => setTimeout(r, 400));
    const afterCancelHeading = await evalJs(cdp, `document.querySelector("h2")?.textContent`);
    if (afterCancelHeading !== "Awaiting attempt") {
      throw new Error(`Expected Awaiting attempt after cancel, got "${afterCancelHeading}"`);
    }

    // 7. Simulated stream (Auto-segment opt-in): two_adjacent_attempts, idle_only, prolonged_gaps
    await evalJs(cdp, `document.querySelector("input[type='checkbox']").click()`);
    await evalJs(cdp, setSelectExpr("two_adjacent_attempts"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Start auto stream")).click()`);
    await waitUntil(
      cdp,
      `document.body.innerText.includes("Hello / Kumusta -> One / Isa")`,
      12000,
      "Auto-segment two adjacent attempts",
    );

    await evalJs(cdp, setSelectExpr("idle_only"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Start auto stream")).click()`);
    await waitUntil(cdp, `document.body.innerText.includes("Stream frame: 28/28")`, 8000, "Idle only stream end");
    const idleHeading = await evalJs(cdp, `document.querySelector("h2")?.textContent`);
    if (idleHeading !== "Awaiting attempt") {
      throw new Error(`Expected zero false starts on idle_only, got "${idleHeading}"`);
    }

    await evalJs(cdp, setSelectExpr("prolonged_gaps"));
    await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Start auto stream")).click()`);
    await waitUntil(cdp, `document.querySelector("h2")?.textContent === "Insufficient tracking"`, 8000, "Prolonged gaps insufficient tracking");

    // 8. Mobile 320px overflow check (both modes)
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 320,
      height: 700,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await new Promise((r) => setTimeout(r, 150));
    const mobileStreamOverflow = await evalJs(
      cdp,
      `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
    );
    if (mobileStreamOverflow) throw new Error("Horizontal overflow detected at 320px in Simulated stream mode");

    await evalJs(cdp, `Array.from(document.querySelectorAll("[role='tab']")).find(b => b.textContent.includes("Full clip")).click()`);
    await new Promise((r) => setTimeout(r, 150));
    const mobileClipOverflow = await evalJs(
      cdp,
      `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
    );
    if (mobileClipOverflow) throw new Error("Horizontal overflow detected at 320px in Full clip mode");

    const cameraCalls = await evalJs(cdp, `window.__cameraCalls`);
    if (cameraCalls !== 0) throw new Error(`Expected 0 camera calls, got ${cameraCalls}`);
    if (externalRequests.length > 0) throw new Error(`Unexpected external requests: ${externalRequests.join(", ")}`);
    if (consoleErrors.length > 0) throw new Error(`Console errors: ${consoleErrors.join("; ")}`);
    if (pageErrors.length > 0) throw new Error(`Page errors: ${pageErrors.join("; ")}`);

    // 9. Production HTTP 404 check on /lab/recognition
    prodServer = spawn("cmd.exe", ["/c", `npx next start -H 127.0.0.1 -p ${prodPort}`], {
      cwd: WEB_DIR,
      stdio: "ignore",
    });
    const prodStatus = await waitForHttp(`http://127.0.0.1:${prodPort}/lab/recognition`, 30000);
    if (prodStatus !== 404) throw new Error(`Expected production /lab/recognition 404, got ${prodStatus}`);

    console.log(
      JSON.stringify(
        {
          ok: true,
          devStatus,
          prodStatus,
          desktopOverflow,
          mobileStreamOverflow,
          mobileClipOverflow,
          cameraCalls,
          externalRequests: externalRequests.length,
          consoleErrors: consoleErrors.length,
          pageErrors: pageErrors.length,
          checks: [
            "full_clip_hello",
            "diagnostics_collapsed_by_default",
            "habi_toggle",
            "full_clip_controls",
            "keyboard_tab_switch",
            "manual_stream_hello",
            "manual_stream_cancel",
            "auto_two_adjacent_attempts",
            "auto_idle_only_zero_false_starts",
            "auto_prolonged_gaps_insufficient",
            "mobile_320px_no_overflow",
            "reduced_motion_emulated",
            "production_404",
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    if (cdp) cdp.close();
    killTree(chrome);
    killTree(devServer);
    killTree(prodServer);
    await new Promise((r) => setTimeout(r, 800));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows file lock on headless Chrome temp profile
    }
  }
}

main().catch((err) => {
  console.error("QA FAILED:", err);
  process.exit(1);
});
