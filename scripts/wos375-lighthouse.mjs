// WOS-375: Lighthouse runner for the Phase-3 performance/SEO audit — the
// in-scope company/legal pages only (see e2e/wos375-audit.spec.ts's own
// header for the page set and why /work is excluded).
//
//   node scripts/wos375-lighthouse.mjs --out docs/qa/wos375/before \
//     [--base http://127.0.0.1:3100] [--runs 5] [--form-factor mobile|desktop|both] \
//     [--only company-story]
//   node scripts/wos375-lighthouse.mjs --compare docs/qa/wos375/before docs/qa/wos375/after
//
// Each URL is measured --runs times (default 5) per form factor and the
// MEDIAN is what gets recorded — a single Lighthouse run on a dev laptop is
// noise even under its own simulated throttling. Full per-run reports go to
// e2e/screenshots/wos375/lighthouse/ (gitignored, ~1MB each); only the
// median summary is committed, to docs/qa/wos375/<out>/summary.json.
//
// Drives Playwright's own bundled Chromium via chrome-launcher, so there is
// no dependency on a system Chrome install and the binary matches the one
// e2e/wos375-audit.spec.ts measures with.
import { chromium } from "@playwright/test";
import * as chromeLauncher from "chrome-launcher";
import lighthouse, { defaultConfig, desktopConfig } from "lighthouse";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
function argValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}
function argAll(flag) {
  return args.filter((_, i) => args[i - 1] === flag);
}

const OUT = argValue("--out");
const COMPARE = argValue("--compare");
const COMPARE_B = args[args.indexOf("--compare") + 2];
const BASE = argValue("--base") || `http://127.0.0.1:${process.env.E2E_PORT || "3100"}`;
const RUNS = Number(argValue("--runs") || 5);
const FORM_FACTOR = argValue("--form-factor") || "both";
const ONLY = new Set(argAll("--only"));

// Single source of truth for the in-scope route list — kept in sync with
// e2e/wos375-audit.spec.ts's ROUTES by hand (both are short, see that file's
// header comment for why they aren't literally shared: one is a Playwright
// module, the other a plain Node script with no test-runner dependency).
const ROUTES = [
  // WOS-379: home is measured to prove the company/team watermark fix does not
  // regress the other page that carries the same globe pseudo (.company-teaser).
  { id: "home", path: (l) => `/${l}` },
  { id: "company-story", path: (l) => `/${l}/company/story` },
  { id: "company-team", path: (l) => `/${l}/company/team` },
  { id: "company-insights", path: (l) => `/${l}/company/insights` },
  { id: "legal-privacy", path: (l) => `/${l}/legal/privacy` },
  { id: "legal-terms", path: (l) => `/${l}/legal/terms` },
];
const LOCALES = ["ko", "en"];
const FORM_FACTORS = FORM_FACTOR === "both" ? ["mobile", "desktop"] : [FORM_FACTOR];

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function gitInfo() {
  const run = (cmd) => {
    try {
      return execSync(cmd, { encoding: "utf8" }).trim();
    } catch {
      return null;
    }
  };
  return {
    commit: run("git rev-parse HEAD"),
    dirty: Boolean(run("git status --porcelain")),
  };
}

function buildId() {
  try {
    return fs.readFileSync(".next/BUILD_ID", "utf8").trim();
  } catch {
    return null;
  }
}

function saveReport(outDir, rows) {
  const reportPath = path.join(outDir, "summary.json");
  fs.mkdirSync(outDir, { recursive: true });
  let existing = [];
  try {
    existing = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  } catch {}
  const key = (r) => `${r.route}|${r.locale}|${r.formFactor}`;
  const merged = new Map(existing.map((r) => [key(r), r]));
  for (const r of rows) merged.set(key(r), r);
  fs.writeFileSync(reportPath, JSON.stringify([...merged.values()], null, 2));
  return reportPath;
}

async function measureOne({ chromePort, url, formFactor, rawOutDir, id, locale }) {
  const config = formFactor === "desktop" ? desktopConfig : defaultConfig;
  const flags = {
    port: chromePort,
    output: "json",
    onlyCategories: ["performance", "seo", "best-practices", "accessibility"],
    logLevel: "error",
  };

  // One warm-up navigation — next start still pays a cold module load on the
  // very first hit even though the page itself isn't prerendered (see the
  // plan's note: nothing in this app's build output is actually static).
  await lighthouse(url, flags, config);

  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const result = await lighthouse(url, flags, config);
    const lhr = result.lhr;
    fs.mkdirSync(rawOutDir, { recursive: true });
    fs.writeFileSync(
      path.join(rawOutDir, `${id}-${locale}-${formFactor}-run${i + 1}.report.json`),
      result.report,
    );
    const audits = lhr.audits;
    runs.push({
      performance: lhr.categories.performance.score * 100,
      seo: lhr.categories.seo.score * 100,
      bestPractices: lhr.categories["best-practices"].score * 100,
      accessibility: lhr.categories.accessibility.score * 100,
      lcp: audits["largest-contentful-paint"].numericValue,
      cls: audits["cumulative-layout-shift"].numericValue,
      tbt: audits["total-blocking-time"].numericValue,
      fcp: audits["first-contentful-paint"].numericValue,
      si: audits["speed-index"].numericValue,
      ttfb: audits["server-response-time"]?.numericValue ?? null,
      transferBytes: audits["total-byte-weight"]?.numericValue ?? null,
    });
  }

  const pick = (key) => runs.map((r) => r[key]).filter((v) => v !== null);
  const row = { route: id, locale, formFactor, url };
  for (const key of Object.keys(runs[0])) {
    const vals = pick(key);
    row[key] = { median: median(vals), min: Math.min(...vals), max: Math.max(...vals) };
  }
  return row;
}

async function run() {
  if (!OUT) {
    console.error("Usage: node scripts/wos375-lighthouse.mjs --out <dir> [--base <url>] ...");
    process.exit(1);
  }

  const { commit, dirty } = gitInfo();
  const bid = buildId();

  const existingSummaryPath = path.join(OUT, "summary.json");
  if (fs.existsSync(existingSummaryPath)) {
    const existing = JSON.parse(fs.readFileSync(existingSummaryPath, "utf8"));
    const existingBuildId = existing[0]?.meta?.buildId;
    if (existingBuildId && bid && existingBuildId === bid) {
      console.error(
        `--out ${OUT} already holds a summary for buildId ${bid} — ` +
          `rebuild (or pick a different --out) before re-measuring the same build.`,
      );
      process.exit(1);
    }
  }
  if (dirty) {
    console.warn(
      "WARNING: working tree is dirty — this run's evidence will not be reproducible from a commit.",
    );
  }

  const chrome = await chromeLauncher.launch({
    chromePath: chromium.executablePath(),
    chromeFlags: [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
    ],
  });

  const rawOutDir = argValue("--raw-out") || "e2e/screenshots/wos375/lighthouse";
  const rows = [];
  try {
    for (const route of ROUTES) {
      if (ONLY.size && !ONLY.has(route.id)) continue;
      for (const locale of LOCALES) {
        for (const formFactor of FORM_FACTORS) {
          const url = `${BASE}${route.path(locale)}`;
          process.stdout.write(`${route.id} ${locale}/${formFactor} … `);
          const row = await measureOne({
            chromePort: chrome.port,
            url,
            formFactor,
            rawOutDir,
            id: route.id,
            locale,
          });
          row.meta = { buildId: bid, commit, dirty, timestamp: new Date().toISOString() };
          rows.push(row);
          console.log(`perf=${row.performance.median.toFixed(0)} lcp=${row.lcp.median.toFixed(0)}ms`);
        }
      }
    }
  } finally {
    await chrome.kill();
  }

  const reportPath = saveReport(OUT, rows);
  console.log(`\nSummary written to ${reportPath}`);
}

function fmtDelta(before, after, key, unit = "") {
  if (!before?.[key] || !after?.[key]) return "n/a";
  const b = before[key].median;
  const a = after[key].median;
  const delta = a - b;
  const pct = b !== 0 ? (delta / b) * 100 : 0;
  const sign = delta > 0 ? "+" : "";
  return `${b.toFixed(1)}${unit} → ${a.toFixed(1)}${unit} (${sign}${delta.toFixed(1)}${unit}, ${sign}${pct.toFixed(0)}%)`;
}

function compare() {
  const beforeRows = JSON.parse(fs.readFileSync(path.join(COMPARE, "summary.json"), "utf8"));
  const afterRows = JSON.parse(fs.readFileSync(path.join(COMPARE_B, "summary.json"), "utf8"));

  const beforeBuildId = beforeRows[0]?.meta?.buildId;
  const afterBuildId = afterRows[0]?.meta?.buildId;
  if (beforeBuildId && afterBuildId && beforeBuildId === afterBuildId) {
    console.error(
      `${COMPARE} and ${COMPARE_B} share buildId ${beforeBuildId} — ` +
        `this is not a real before/after (rebuild between passes).`,
    );
    process.exit(1);
  }
  if (beforeRows.some((r) => r.meta?.dirty) || afterRows.some((r) => r.meta?.dirty)) {
    console.warn("WARNING: at least one side was captured from a dirty working tree.");
  }

  const key = (r) => `${r.route}|${r.locale}|${r.formFactor}`;
  const afterByKey = new Map(afterRows.map((r) => [key(r), r]));

  console.log("| route | locale | device | performance | LCP (ms) | CLS | TBT (ms) |");
  console.log("|---|---|---|---|---|---|---|");
  for (const b of beforeRows) {
    const a = afterByKey.get(key(b));
    if (!a) continue;
    console.log(
      `| ${b.route} | ${b.locale} | ${b.formFactor} | ${fmtDelta(b, a, "performance")} | ` +
        `${fmtDelta(b, a, "lcp")} | ${fmtDelta(b, a, "cls")} | ${fmtDelta(b, a, "tbt")} |`,
    );
  }
}

if (COMPARE) {
  compare();
} else {
  await run();
}
