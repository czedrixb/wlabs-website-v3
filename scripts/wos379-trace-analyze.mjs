/**
 * WOS-379: read back the traces captured by wos379-trace.mjs.
 *
 * This deliberately imports Lighthouse's own tracehouse rather than
 * reimplementing self-time, so the group totals it prints are literally the
 * quantity mainthread-work-breakdown reports — which makes "does the harness
 * reproduce the stored reports" a checkable gate rather than a hope. (The
 * lighthouse package has no `exports` map, so these deep imports resolve.)
 *
 * The two numbers that actually decide WOS-379 are at the bottom of each
 * report: lcpType and gap. Lantern's LargestContentfulPaint.getPessimisticGraph
 * collapses onto the cheap FCP graph only when observed FCP === observed LCP
 * AND the LCP is text; otherwise every request before observed LCP is treated
 * as render-blocking and serialised at the simulated 1.6Mbps. The size of the
 * gap is irrelevant — only whether it exists.
 *
 * Usage:
 *   node scripts/wos379-trace-analyze.mjs e2e/screenshots/wos379/traces
 *   node scripts/wos379-trace-analyze.mjs <dir> --json docs/qa/wos379/traces.json
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { TraceProcessor } from "lighthouse/core/lib/tracehouse/trace-processor.js";
import { MainThreadTasks } from "lighthouse/core/lib/tracehouse/main-thread-tasks.js";
import { taskGroups } from "lighthouse/core/lib/tracehouse/task-groups.js";

const argv = process.argv.slice(2);
const argValue = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
};
const dir = argv.find((a) => !a.startsWith("--")) || "e2e/screenshots/wos379/traces";
const JSON_OUT = argValue("--json");
// The multiplier mainthread-work-breakdown applies in simulate mode. Applied
// here only so the printed numbers line up with summary.json; the x1 column is
// the real measured work.
const LH_MULTIPLIER = 4;

/** JS invocation events — a Layout nested inside one of these was forced by script. */
const JS_INVOCATION = new Set([
  "FunctionCall",
  "TimerFire",
  "FireAnimationFrame",
  "EvaluateScript",
  "EventDispatch",
  "RunMicrotasks",
  "v8.evaluateModule",
  "V8.Execute",
]);
const LAYOUT_EVENTS = new Set(["Layout", "UpdateLayoutTree"]);

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r0 = (n) => (n === null || n === undefined ? "—" : Math.round(n));

function analyzeTrace(traceFile) {
  const trace = JSON.parse(readFileSync(traceFile, "utf8"));
  const processed = TraceProcessor.processTrace(trace);
  const tasks = MainThreadTasks.getMainThreadTasks(
    processed.mainThreadEvents,
    processed.frames,
    processed.timestamps.traceEnd,
    processed.timestamps.timeOrigin,
  );

  // (A) Lighthouse-identical group totals.
  const byGroup = {};
  for (const id of Object.keys(taskGroups)) byGroup[id] = 0;
  // (B) self-time and count by raw event name.
  const byEvent = {};
  for (const task of tasks) {
    byGroup[task.group.id] = (byGroup[task.group.id] || 0) + task.selfTime;
    const e = (byEvent[task.event.name] ||= { self: 0, count: 0 });
    e.self += task.selfTime;
    e.count += 1;
  }

  // (C) forced vs browser-scheduled layout. A Layout/UpdateLayoutTree with a JS
  // invocation anywhere in its ancestry was forced by script; everything else is
  // the browser's own rendering lifecycle.
  let forcedMs = 0;
  let forcedCount = 0;
  let scheduledMs = 0;
  let scheduledCount = 0;
  const forcedBySource = {};
  const walk = (task, jsAncestor) => {
    const isJs = JS_INVOCATION.has(task.event.name);
    const nextJs = isJs ? task : jsAncestor;
    if (LAYOUT_EVENTS.has(task.event.name)) {
      if (jsAncestor) {
        forcedMs += task.selfTime;
        forcedCount += 1;
        const d = jsAncestor.event.args?.data || {};
        const key = d.url
          ? `${d.functionName || "(anon)"} @ ${d.url}:${d.lineNumber ?? "?"}`
          : jsAncestor.event.name;
        const s = (forcedBySource[key] ||= { ms: 0, count: 0 });
        s.ms += task.selfTime;
        s.count += 1;
      } else {
        scheduledMs += task.selfTime;
        scheduledCount += 1;
      }
    }
    for (const child of task.children) walk(child, nextJs);
  };
  for (const task of tasks) if (!task.parent) walk(task, null);

  // (E) timers: join TimerInstall -> TimerFire so a repeating 600ms timer is
  // identifiable as Header.tsx:99 by its delay alone, with no source map.
  const timerInstalls = {};
  const timerFires = {};
  // (F) layout shape — a function of the DOM and CSS, so near-deterministic
  // across runs, unlike durations.
  let elementCount = 0;
  let layoutRootCount = 0;
  const invalidationSelectors = {};
  for (const evt of processed.mainThreadEvents) {
    const d = evt.args?.data;
    if (evt.name === "TimerInstall" && d) {
      timerInstalls[d.timerId] = { timeout: d.timeout, singleShot: d.singleShot };
    } else if (evt.name === "TimerFire" && d) {
      timerFires[d.timerId] = (timerFires[d.timerId] || 0) + 1;
    } else if (evt.name === "UpdateLayoutTree") {
      elementCount += evt.args?.elementCount || 0;
    } else if (evt.name === "Layout") {
      layoutRootCount += evt.args?.endData?.layoutRoots?.length || 0;
    } else if (
      (evt.name === "ScheduleStyleInvalidationTracking" ||
        evt.name === "StyleInvalidatorInvalidationTracking") &&
      d
    ) {
      // (G) which selector invalidated what — the only direct evidence about
      // the :has() hypothesis.
      for (const part of d.selectorPart ? [d.selectorPart] : d.invalidationList || []) {
        const key = typeof part === "string" ? part : part?.selectorPart || d.reason || "?";
        invalidationSelectors[key] = (invalidationSelectors[key] || 0) + 1;
      }
    }
  }
  const timers = Object.entries(timerInstalls)
    .map(([id, t]) => ({ ...t, fires: timerFires[id] || 0 }))
    .filter((t) => t.fires > 0)
    .sort((a, b) => b.fires - a.fires);

  // (H) the decisive numbers.
  let nav = null;
  try {
    nav = TraceProcessor.processNavigation(processed);
  } catch {
    /* no navigation in trace */
  }
  const lcpEvt = nav?.largestContentfulPaintEvt;
  const obsFcp = nav?.timings?.firstContentfulPaint ?? null;
  const obsLcp = nav?.timings?.largestContentfulPaint ?? null;

  return {
    file: path.basename(traceFile),
    groups: byGroup,
    byEvent,
    forcedMs,
    forcedCount,
    scheduledMs,
    scheduledCount,
    forcedBySource,
    timers,
    elementCount,
    layoutRootCount,
    invalidationSelectors,
    obsFcp,
    obsLcp,
    gap: obsFcp !== null && obsLcp !== null ? obsLcp - obsFcp : null,
    lcpType: lcpEvt?.args?.data?.type ?? null,
    lcpSize: lcpEvt?.args?.data?.size ?? null,
    lcpNodeId: lcpEvt?.args?.data?.nodeId ?? null,
  };
}

// ---------------------------------------------------------------------------

const files = readdirSync(dir)
  .filter((f) => f.endsWith(".trace.json"))
  .sort();
if (!files.length) {
  console.error(`no .trace.json files in ${dir}`);
  process.exit(1);
}

const results = [];
for (const f of files) {
  const full = path.join(dir, f);
  process.stderr.write(`analyzing ${f} (${(statSync(full).size / 1048576).toFixed(1)}MB)…\n`);
  try {
    results.push(analyzeTrace(full));
  } catch (err) {
    console.error(`  FAILED: ${err.message}`);
  }
}

// Group runs by variant (filename prefix before -cpuN-runN).
const variants = {};
for (const r of results) {
  const id = r.file.replace(/-cpu\d+-run\d+\.trace\.json$/, "");
  (variants[id] ||= []).push(r);
}

const GROUP_ORDER = ["styleLayout", "scriptEvaluation", "paintCompositeRender", "parseHTML", "scriptParseCompile", "garbageCollection", "other"];

console.log("\n================ WOS-379 trace summary ================\n");
console.log("Medians across runs. styleLayout x4 is the figure comparable to");
console.log("mainthread-work-breakdown in summary.json (simulate mode multiplies");
console.log("an UNTHROTTLED gather by cpuSlowdownMultiplier).\n");

const header = [
  "variant".padEnd(10),
  "n".padStart(2),
  "S&L".padStart(6),
  "S&Lx4".padStart(6),
  "Rndr".padStart(5),
  "Eval".padStart(6),
  "forced".padStart(7),
  "sched".padStart(7),
  "elems".padStart(7),
  "lcpType".padStart(8),
  "FCP".padStart(5),
  "LCP".padStart(5),
  "gap".padStart(5),
].join(" ");
console.log(header);
console.log("-".repeat(header.length));

for (const [id, runs] of Object.entries(variants)) {
  const g = (k) => median(runs.map((r) => r.groups[k] || 0));
  const lcpTypes = [...new Set(runs.map((r) => r.lcpType ?? "none"))].join("/");
  console.log(
    [
      id.padEnd(10),
      String(runs.length).padStart(2),
      String(r0(g("styleLayout"))).padStart(6),
      String(r0(g("styleLayout") * LH_MULTIPLIER)).padStart(6),
      String(r0(g("paintCompositeRender"))).padStart(5),
      String(r0(g("scriptEvaluation"))).padStart(6),
      String(r0(median(runs.map((r) => r.forcedMs)))).padStart(7),
      String(r0(median(runs.map((r) => r.scheduledMs)))).padStart(7),
      String(r0(median(runs.map((r) => r.elementCount)))).padStart(7),
      lcpTypes.padStart(8),
      String(r0(median(runs.map((r) => r.obsFcp)))).padStart(5),
      String(r0(median(runs.map((r) => r.obsLcp)))).padStart(5),
      String(r0(median(runs.map((r) => r.gap)))).padStart(5),
    ].join(" "),
  );
}

// Per-variant detail: the evidence behind each row.
for (const [id, runs] of Object.entries(variants)) {
  console.log(`\n--- ${id} (${runs.length} run${runs.length > 1 ? "s" : ""}) ---`);
  const first = runs[0];

  const ev = {};
  for (const r of runs)
    for (const [name, v] of Object.entries(r.byEvent)) {
      const e = (ev[name] ||= { self: [], count: [] });
      e.self.push(v.self);
      e.count.push(v.count);
    }
  const top = Object.entries(ev)
    .map(([name, v]) => ({ name, self: median(v.self), count: median(v.count) }))
    .sort((a, b) => b.self - a.self)
    .slice(0, 8);
  console.log("  top events by self-time (median ms / count):");
  for (const t of top) console.log(`    ${t.name.padEnd(26)} ${String(r0(t.self)).padStart(6)}  x${r0(t.count)}`);

  console.log(
    `  layout: forced ${r0(median(runs.map((r) => r.forcedMs)))}ms/${r0(median(runs.map((r) => r.forcedCount)))} calls, ` +
      `scheduled ${r0(median(runs.map((r) => r.scheduledMs)))}ms/${r0(median(runs.map((r) => r.scheduledCount)))} calls, ` +
      `layoutRoots ${r0(median(runs.map((r) => r.layoutRootCount)))}`,
  );

  const sources = Object.entries(first.forcedBySource).sort((a, b) => b[1].ms - a[1].ms).slice(0, 5);
  if (sources.length) {
    console.log("  forced-layout attribution (run 1):");
    for (const [src, v] of sources) console.log(`    ${r0(v.ms)}ms x${v.count}  ${src}`);
  } else {
    console.log("  forced-layout attribution: none (all layout is browser-scheduled)");
  }

  const repeating = first.timers.filter((t) => !t.singleShot);
  if (repeating.length) {
    console.log("  repeating timers (run 1):");
    for (const t of repeating) console.log(`    every ${t.timeout}ms, fired ${t.fires}x`);
  }

  console.log(
    `  LCP: type=${first.lcpType ?? "none"} size=${first.lcpSize ?? "—"} nodeId=${first.lcpNodeId ?? "—"} ` +
      `| obsFCP=${r0(first.obsFcp)} obsLCP=${r0(first.obsLcp)} gap=${r0(first.gap)}`,
  );

  const inval = Object.entries(first.invalidationSelectors).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (inval.length) {
    console.log("  top style-invalidation selectors (run 1):");
    for (const [sel, n] of inval) console.log(`    x${String(n).padStart(5)}  ${sel}`);
  }
}

console.log("");

if (JSON_OUT) {
  mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  writeFileSync(JSON_OUT, JSON.stringify({ dir, variants }, null, 2));
  console.log(`json -> ${JSON_OUT}`);
}
