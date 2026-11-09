/**
 * WOS-379: Chrome trace capture for /company/team's client-side cost.
 *
 * WOS-379 was filed on the premise that Masthead's parkAboveFooter() drives a
 * 3.0s Style & Layout cost. Its AC #1 asks for that to be settled by real
 * profiling rather than assumption, which is what this captures: a raw Chrome
 * trace per variant, read back by wos379-trace-analyze.mjs through Lighthouse's
 * own tracehouse so the numbers are the same quantity mainthread-work-breakdown
 * reports.
 *
 * Two properties of the Lighthouse mobile config shape this harness:
 *
 *  1. throttlingMethod "simulate" never calls Emulation.setCPUThrottlingRate
 *     (lighthouse/core/lib/emulation.js:104) — the gather runs unthrottled, and
 *     mainthread-work-breakdown multiplies every bucket by cpuSlowdownMultiplier
 *     afterwards (core/audits/mainthread-work-breakdown.js:103-104). So the
 *     default here is --cpu 1; --cpu 4 is a separate realism pass whose numbers
 *     are NOT comparable to summary.json.
 *  2. wos375-lighthouse.mjs launches Chrome with --disable-gpu. The flag list
 *     below matches it, or backdrop-filter rasterisation moves between
 *     SwiftShader and the GPU process and the glass-pane variants stop
 *     corresponding to the Lighthouse pass.
 *
 * Usage:
 *   node scripts/wos379-trace.mjs --variant baseline [--variant h8 ...] \
 *     [--url http://127.0.0.1:3100/ko/company/team] \
 *     [--out e2e/screenshots/wos379/traces] [--runs 3] [--cpu 1] [--net none|lh]
 *   node scripts/wos379-trace.mjs --list
 */
import { chromium } from "@playwright/test";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { VARIANTS } from "./wos379-variants.mjs";

const argv = process.argv.slice(2);
const argValue = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const argAll = (flag) =>
  argv.reduce((acc, a, i) => (a === flag && argv[i + 1] ? [...acc, argv[i + 1]] : acc), []);

if (argv.includes("--list")) {
  for (const [id, v] of Object.entries(VARIANTS)) console.log(id.padEnd(10), v.label);
  process.exit(0);
}

const URL_UNDER_TEST = argValue("--url", "http://127.0.0.1:3100/ko/company/team");
const OUT = argValue("--out", "e2e/screenshots/wos379/traces");
const RUNS = Number(argValue("--runs", "3"));
const CPU = Number(argValue("--cpu", "1"));
const NET = argValue("--net", "none");
const WANTED = argAll("--variant");

if (!WANTED.length) {
  console.error("--variant is required (see --list)");
  process.exit(1);
}
const unknown = WANTED.filter((id) => !VARIANTS[id]);
if (unknown.length) {
  console.error(`unknown variant(s): ${unknown.join(", ")} (see --list)`);
  process.exit(1);
}

// Lighthouse's own category list (core/gather/gatherers/trace.js:20-71), minus
// the screenshot category (up to 450 JPEGs we never read), plus timeline.stack
// for JS attribution and blink.debug for style-invalidation reasons.
// disabled-by-default-lighthouse is MANDATORY: it emits the toplevel RunTask
// events MainThreadTasks builds its tree from. 'toplevel' is not a substitute.
const CATEGORIES = [
  "-*",
  "disabled-by-default-lighthouse",
  "loading",
  "v8",
  "v8.execute",
  "blink.user_timing",
  "blink.console",
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.stack",
  "disabled-by-default-devtools.timeline.frame",
  "latencyInfo",
  "blink.webdx_feature_usage",
  "disabled-by-default-blink.debug",
];

// Lighthouse mobile emulation: Moto G Power class, 412x823 @1.75.
const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36";

const CHROME_FLAGS = [
  "--no-sandbox",
  "--disable-gpu",
  "--disable-extensions",
  "--disable-background-networking",
  "--disable-sync",
];

function gitMeta() {
  try {
    return {
      commit: execSync("git rev-parse HEAD").toString().trim(),
      dirty: execSync("git status --porcelain").toString().trim().length > 0,
    };
  } catch {
    return { commit: null, dirty: null };
  }
}

function buildId() {
  try {
    return readFileSync(".next/BUILD_ID", "utf8").trim();
  } catch {
    return null;
  }
}

async function captureOnce(variantId, run) {
  const variant = VARIANTS[variantId];
  // Fresh process per run: Blink's style/layout caches and the V8 code cache
  // persist per-process and bias run 1 against run N.
  const browser = await chromium.launch({ headless: true, args: CHROME_FLAGS });
  const context = await browser.newContext({
    viewport: { width: 412, height: 823 },
    deviceScaleFactor: 1.75,
    isMobile: true,
    hasTouch: true,
    userAgent: MOBILE_UA,
  });
  const page = await context.newPage();

  // Each JS ablation counts what it intercepted and logs it, so the call sites
  // are recorded evidence rather than an assumption about what got patched.
  const notes = [];
  page.on("console", (m) => {
    const t = m.text();
    if (t.startsWith("[wos379]")) notes.push(t);
  });

  if (variant.initScript) await page.addInitScript(variant.initScript);
  if (variant.css) {
    await page.addInitScript((css) => {
      // An init script runs before <html> exists, so documentElement is null at
      // this point and a bare appendChild throws (silently, inside the init
      // script) — which is how an ablation ends up measuring the baseline.
      // Attach as soon as the parser creates documentElement, which is still
      // before the <link>s are parsed and before the first style recalc.
      const inject = () => {
        if (!document.documentElement) return false;
        const style = document.createElement("style");
        style.setAttribute("data-wos379", "");
        style.textContent = css;
        document.documentElement.appendChild(style);
        return true;
      };
      if (!inject()) {
        const obs = new MutationObserver(() => {
          if (inject()) obs.disconnect();
        });
        obs.observe(document, { childList: true, subtree: true });
      }
    }, variant.css);
  }
  if (variant.route) await variant.route(page);

  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (CPU > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  if (NET === "lh") {
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1638.4 * 1024) / 8,
      uploadThroughput: (675 * 1024) / 8,
    });
  }

  await cdp.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    options: "sampling-frequency=10000",
    categories: CATEGORIES.join(","),
  });

  await page.goto(URL_UNDER_TEST, { waitUntil: "commit" });

  // Settle on an LCP-quiet window rather than networkidle — what matters is the
  // last LCP candidate, not the last byte.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let timer = setTimeout(resolve, 2000);
        new PerformanceObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(resolve, 1200);
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  // Cover Header's setInterval(ask, 600) and the late hydration long task.
  await page.waitForTimeout(2500);

  // Prove the ablation actually landed. An init script that throws does so
  // silently, and the failure mode is an "ablation" that quietly measures the
  // baseline — so assert it instead of assuming it.
  const applied = await page.evaluate(() => ({
    styleTag: !!document.querySelector("style[data-wos379]"),
    counters: window.__wos379 ?? null,
  }));
  if (variant.css && !applied.styleTag) {
    throw new Error(`variant ${variantId}: CSS ablation did not apply — trace would be a baseline`);
  }
  if (applied.counters) notes.push(`[wos379] ${JSON.stringify(applied.counters)}`);

  const complete = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
  await cdp.send("Tracing.end");
  const { stream } = await complete;

  // Drain the stream (mirrors core/gather/gatherers/trace.js:76-116).
  let raw = "";
  for (;;) {
    const chunk = await cdp.send("IO.read", { handle: stream, size: 4 * 1024 * 1024 });
    raw += chunk.base64Encoded
      ? Buffer.from(chunk.data, "base64").toString("utf8")
      : chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send("IO.close", { handle: stream });
  await browser.close();

  mkdirSync(OUT, { recursive: true });
  const base = path.join(OUT, `${variantId}-cpu${CPU}-run${run}`);
  writeFileSync(`${base}.trace.json`, raw);
  writeFileSync(
    `${base}.meta.json`,
    JSON.stringify(
      {
        variant: variantId,
        label: variant.label,
        cpu: CPU,
        net: NET,
        url: URL_UNDER_TEST,
        run,
        buildId: buildId(),
        ...gitMeta(),
        notes,
      },
      null,
      2,
    ),
  );
  const mb = (raw.length / 1024 / 1024).toFixed(1);
  console.log(`  ${variantId} run${run}: ${mb}MB${notes.length ? `  ${notes.join(" | ")}` : ""}`);
}

for (const variantId of WANTED) {
  console.log(`\n${variantId} — ${VARIANTS[variantId].label}`);
  for (let run = 1; run <= RUNS; run++) await captureOnce(variantId, run);
}
console.log(`\ntraces -> ${OUT}`);
