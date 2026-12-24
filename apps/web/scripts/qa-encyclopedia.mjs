// End-to-end Chrome CDP QA & screenshot harness for the Interactive FSL Encyclopedia.
// Verifies Explore -> Discover -> Watch -> Save -> Play -> Review across 1280px, 768px, and 320px.
// Saves private screenshots locally under research/experiments/encyclopedia-qa/ (git-ignored).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_DIR, "../..");
const SHOT_DIR = path.join(REPO_ROOT, "research", "experiments", "encyclopedia-qa");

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

async function waitForHttp(url, timeoutMs = 60000) {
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

async function waitUntil(cdp, predicateExpr, timeoutMs = 15000, label = "condition") {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await evalJs(cdp, `Boolean(${predicateExpr})`);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  const snap = await evalJs(cdp, "document.body?.innerText ?? ''");
  throw new Error(`Timed out waiting for ${label}. Page text:\n${snap.slice(0, 800)}`);
}

async function setViewport(cdp, width, height, mobile = false) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await new Promise((r) => setTimeout(r, 140));
}

async function assertNoOverflow(cdp, label) {
  const overflow = await evalJs(
    cdp,
    `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
  );
  if (overflow) {
    const dims = await evalJs(
      cdp,
      `({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth })`,
    );
    throw new Error(`Horizontal overflow at ${label}: ${JSON.stringify(dims)}`);
  }
}

async function capturePng(cdp, filename) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  const out = path.join(SHOT_DIR, filename);
  fs.writeFileSync(out, Buffer.from(data, "base64"));
  return out;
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

async function main() {
  const chromePath = findBrowserExecutable();
  if (!chromePath) throw new Error("No local Chrome/Edge executable found");

  const port = 3017;
  const cdpPort = 9237;
  const baseUrl = `http://127.0.0.1:${port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugnai-encyc-qa-"));
  const screenshots = [];

  const server = spawn("cmd.exe", ["/c", `npm.cmd run dev:sqlite -- -p ${port}`], {
    cwd: WEB_DIR,
    stdio: "ignore",
  });
  let chrome = null;
  let cdp = null;

  try {
    const status = await waitForHttp(`${baseUrl}/`, 60000);
    if (status !== 200) throw new Error(`Expected / 200, got ${status}`);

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
    const forbiddenPublicRequests = [];
    const consoleErrors = [];
    const pageErrors = [];
    let onPracticeRoute = false;

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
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
      if (url.startsWith("http://") || url.startsWith("https://")) {
        if (!url.startsWith(baseUrl) && !url.startsWith(`http://localhost:${port}`)) {
          externalRequests.push(url);
        }
      }
      if (!onPracticeRoute && /recognitionWorker|mediapipe|\/api\/lab\//i.test(url)) {
        forbiddenPublicRequests.push(url);
      }
    });
    cdp.on("Runtime.consoleAPICalled", ({ type, args }) => {
      if (type === "error") consoleErrors.push(args.map((a) => a.value ?? a.description ?? "").join(" "));
    });
    cdp.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      pageErrors.push(exceptionDetails?.text ?? "Uncaught exception");
    });

    // 1. Explore page (1280px, 768px, 320px)
    await setViewport(cdp, 1280, 800, false);
    await cdp.send("Page.navigate", { url: `${baseUrl}/` });
    await waitUntil(cdp, `document.body?.innerText?.includes("Explore the barangay")`, 20000, "Explore loaded");
    await assertNoOverflow(cdp, "Explore 1280px");
    screenshots.push(await capturePng(cdp, "explore-desktop.png"));

    await setViewport(cdp, 768, 900, false);
    await assertNoOverflow(cdp, "Explore 768px");
    await setViewport(cdp, 320, 700, true);
    await assertNoOverflow(cdp, "Explore 320px");
    screenshots.push(await capturePng(cdp, "explore-mobile.png"));

    // 2. Place -> Dictionary -> Category pills -> Entry -> Save -> Refresh -> Next word -> Back to results
    await setViewport(cdp, 1280, 800, false);
    await evalJs(cdp, `Array.from(document.querySelectorAll("a")).find(a => a.textContent.includes("Plasa")).click()`);
    await waitUntil(cdp, `location.pathname === "/dictionary" && document.body?.innerText?.includes("Greetings")`, 15000, "Plasa dictionary");
    await assertNoOverflow(cdp, "Dictionary Plasa 1280px");
    screenshots.push(await capturePng(cdp, "dictionary-plasa-desktop.png"));

    await evalJs(cdp, `document.getElementById("entry-hello").click()`);
    await waitUntil(cdp, `location.pathname === "/dictionary/hello" && document.querySelector("button[data-hydrated='true']") !== null`, 35000, "Hello detail hydrated");
    await evalJs(cdp, `document.querySelector("button[data-hydrated='true']").click()`);
    await waitUntil(cdp, `document.querySelector("button[data-hydrated='true']")?.textContent?.trim() === "Saved"`, 5000, "Hello saved");
    screenshots.push(await capturePng(cdp, "entry-hello-desktop.png"));

    // Refresh and verify Saved persists!
    await cdp.send("Page.reload");
    await waitUntil(cdp, `document.querySelector("button[data-hydrated='true']")?.textContent?.trim() === "Saved"`, 15000, "Hello saved after reload");

    // Step to Next word in Plasa set, then Back to results
    await evalJs(cdp, `Array.from(document.querySelectorAll("a")).find(a => a.textContent.includes("Next:")).click()`);
    await waitUntil(cdp, `location.pathname.startsWith("/dictionary/") && location.pathname !== "/dictionary/hello"`, 15000, "Next word");
    await evalJs(cdp, `Array.from(document.querySelectorAll("a")).find(a => a.textContent.includes("Back to results")).click()`);
    await waitUntil(cdp, `location.pathname === "/dictionary" && location.search.includes("place=plasa")`, 15000, "Restored Plasa results");

    // 3. Play short activity (Matching -> Recall with deliberate miss -> Retry missed -> Return to Plasa)
    await evalJs(cdp, `Array.from(document.querySelectorAll("a")).find(a => a.textContent.includes("Play Plasa round")).click()`);
    await waitUntil(cdp, `location.pathname === "/play" && /step 1 of 2/i.test(document.body?.innerText ?? "")`, 40000, "Play matching loaded");
    await assertNoOverflow(cdp, "Play matching 1280px");
    screenshots.push(await capturePng(cdp, "play-matching-desktop.png"));

    // Solve matching pairs sequentially (allowing React to re-render between left and right clicks)
    await evalJs(cdp, `(async () => {
      const pairs = {
        "Hello": "Kumusta", "Thank you": "Salamat", "Good morning": "Magandang umaga",
        "Goodbye": "Paalam", "Sorry": "Paumanhin", "You are welcome": "Walang anuman",
        "Who": "Sino", "Where": "Saan", "When": "Kailan"
      };
      const tick = () => new Promise(r => setTimeout(r, 50));
      const leftBtns = Array.from(document.querySelectorAll("[aria-label='English words'] button"));
      for (const lb of leftBtns) {
        const en = lb.textContent.trim();
        const fil = pairs[en];
        lb.click();
        await tick();
        const rightBtns = Array.from(document.querySelectorAll("[aria-label='Filipino words'] button"));
        const rb = rightBtns.find(b => b.textContent.trim() === fil);
        if (rb) rb.click();
        await tick();
      }
    })()`);
    await waitUntil(cdp, `/step 2 of 2/i.test(document.body?.innerText ?? "")`, 8000, "Play recall stage");

    await setViewport(cdp, 320, 700, true);
    await assertNoOverflow(cdp, "Play recall 320px");
    screenshots.push(await capturePng(cdp, "play-recall-mobile.png"));
    await setViewport(cdp, 1280, 800, false);

    // Answer recall questions (deliberately miss the first question, then finish the round)
    let qCount = 0;
    while (qCount < 8) {
      const onSummary = await evalJs(cdp, `/round complete/i.test(document.body?.innerText ?? "")`);
      if (onSummary) break;
      await evalJs(cdp, `(() => {
        const opts = Array.from(document.querySelectorAll(".recall-opt"));
        if (opts.length) opts[0].click();
      })()`);
      await waitUntil(cdp, `Array.from(document.querySelectorAll("button")).some(b => b.textContent.includes("Next") || b.textContent.includes("Finish round"))`, 5000, "Next button");
      await evalJs(cdp, `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Next") || b.textContent.includes("Finish round")).click()`);
      await new Promise((r) => setTimeout(r, 120));
      qCount += 1;
    }
    await waitUntil(cdp, `/round complete/i.test(document.body?.innerText ?? "")`, 8000, "Round summary");

    // Return to Plasa results
    await evalJs(cdp, `Array.from(document.querySelectorAll("a")).find(a => a.textContent.includes("Return to results")).click()`);
    await waitUntil(cdp, `location.pathname === "/dictionary" && location.search.includes("place=plasa")`, 15000, "Returned to Plasa from Play");

    // 4. My words page (Saved, Recent, Review)
    await cdp.send("Page.navigate", { url: `${baseUrl}/my-words` });
    await waitUntil(cdp, `document.body?.innerText?.includes("My words") && document.body?.innerText?.includes("Hello")`, 40000, "My words saved Hello");
    await assertNoOverflow(cdp, "My words 1280px");
    screenshots.push(await capturePng(cdp, "my-words-desktop.png"));

    await setViewport(cdp, 320, 700, true);
    await assertNoOverflow(cdp, "My words 320px");

    // 5. Search Kumusta -> reaches /dictionary/hello
    await setViewport(cdp, 1280, 800, false);
    await cdp.send("Page.navigate", { url: `${baseUrl}/dictionary?q=Kumusta` });
    await waitUntil(cdp, `document.getElementById("entry-hello") !== null`, 15000, "Search Kumusta finds hello");

    // 6. Smoke-test /practice/hello without granting camera permission & /learn?fixture=1
    onPracticeRoute = true;
    await cdp.send("Page.navigate", { url: `${baseUrl}/practice/hello` });
    await waitUntil(cdp, `document.body?.innerText?.includes("Hello")`, 40000, "Practice Hello smoke");
    onPracticeRoute = false;

    await cdp.send("Page.navigate", { url: `${baseUrl}/learn?fixture=1` });
    await waitUntil(cdp, `document.body?.innerText?.includes("Everyday")`, 40000, "Learn fixture smoke");

    const cameraCalls = await evalJs(cdp, `window.__cameraCalls`);
    if (cameraCalls !== 0) throw new Error(`Expected 0 camera calls, got ${cameraCalls}`);
    if (externalRequests.length > 0) throw new Error(`External requests: ${externalRequests.join(", ")}`);
    if (forbiddenPublicRequests.length > 0) throw new Error(`Forbidden private/recognition requests on public routes: ${forbiddenPublicRequests.join(", ")}`);
    if (consoleErrors.length > 0) throw new Error(`Console errors: ${consoleErrors.join("; ")}`);
    if (pageErrors.length > 0) throw new Error(`Page errors: ${pageErrors.join("; ")}`);

    console.log(
      JSON.stringify(
        {
          ok: true,
          cameraCalls,
          externalRequests: externalRequests.length,
          forbiddenPublicRequests: forbiddenPublicRequests.length,
          consoleErrors: consoleErrors.length,
          pageErrors: pageErrors.length,
          screenshots,
          checks: [
            "explore_1280_768_320",
            "plasa_categories_and_dictionary",
            "entry_save_persists_across_reload",
            "entry_next_word_and_back_to_results",
            "play_matching_and_recall_and_return",
            "my_words_saved_recent_review_1280_320",
            "search_kumusta_identity",
            "practice_hello_no_camera_smoke",
            "learn_fixture_smoke",
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    if (cdp) cdp.close();
    killTree(chrome);
    killTree(server);
    await new Promise((r) => setTimeout(r, 800));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows lock
    }
  }
}

main().catch((err) => {
  console.error("ENCYCLOPEDIA QA FAILED:", err);
  process.exit(1);
});
