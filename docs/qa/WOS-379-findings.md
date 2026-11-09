# WOS-379 — company/team mobile LCP

`/company/team` scored mobile Lighthouse perf 80-83 with LCP ~4.8s while the other four
WOS-375 in-scope pages sat at 93-99 / 1.66-1.82s. WOS-378's static prerendering moved it by
4ms; an earlier experiment swapping the 22 team photos from `next/image` to plain `<img>`
moved nothing.

**Result: ko/mobile 80 → 99, LCP 4752ms → 1661ms (−65%). en/mobile 83 → 99, LCP 4299ms →
1662ms (−61%).** Desktop unchanged at 98. Home unchanged at 97. The fix is one declaration.

---

## Root cause

`.team-panel::before` — the decorative dot-matrix globe watermark at `site.css:2919-2933`.

Blink records a **CSS mask image as an image paint on its originating element**. On phones
that pseudo-element lands 393px down the page, inside the first viewport, painting 379×379.
So the watermark — not the roster text — became the page's LCP element. Chrome's own LCP
entry says so directly:

```
{ size: 42448,  url: null,                              t: 252, tag: "P",   cls: "lead" }
{ size: 143641, url: "http://…/site/img/globe.webp",    t: 360, tag: "DIV", cls: "panel wrap team-panel" }
```

`143641` ≈ 379.031² — the exact computed paint box (`width:min(92%,420px)` of a 412px
viewport). The resource URL is attached by the browser, so no inference is involved.

### Why an image LCP costs 3.1 seconds

`trace_engine/models/trace/lantern/metrics/LargestContentfulPaint.js` branches binarily:

```js
if (fcp === lcp && processedNavigation.largestContentfulPaintEvt?.args?.data?.type === 'text') {
  return FirstContentfulPaint.getPessimisticGraph(...);          // cheap graph
}
return FirstContentfulPaint.getFirstPaintBasedGraph(dependencyGraph, {
  cutoffTimestamp: lcp,
  treatNodeAsRenderBlocking: _ => true,                          // EVERY request before LCP
  additionalCpuNodesToTreatAsRenderBlocking: node => node.didPerformLayout(),
});
```

The cheap collapse requires observed FCP === observed LCP **and** an LCP of type `text`.
Miss it and every request before observed LCP is treated as render-blocking and serialised
at the simulated 1638.4kbps (~200 KB/s). company-team carried 677KB across 58 requests
before its observed LCP, and 842KB in total: 842,670B ÷ 200KB/s + ~0.6s ≈ **4.8s**, against
a page that actually finished painting at `observedLastVisualChange` 1225ms.

The size of the FCP→LCP gap is irrelevant — only its existence. `/company/insights` has a
**16ms** gap and a 6319ms simulated LCP for the same reason (its `span.ins-shot`
background-image), while story and legal have gap 0 and text LCPs and score 93-99.

---

## What the ticket assumed, and what profiling found

The ticket named `Masthead`'s `parkAboveFooter()` as the leading suspect and "3.0s of Style
& Layout" as the thing to remove. Both are wrong, and the measurements are reproducible with
`scripts/wos379-trace.mjs`.

**The 3.0s figure is one outlier run, quadrupled.** It is `company-team-ko-mobile-run3`
alone — perf 55 / TBT 1689ms — while runs 1-2 of the same pass were 76/300 and 74/352 with
Style & Layout at 1345ms and 1414ms. And `lighthouse/core/lib/emulation.js:104` shows
`simulate` mode **never calls `Emulation.setCPUThrottlingRate`**; the gather runs unthrottled
(the report's own diagnostics: `rtt 0.042ms`, `throughput 41.9Mbps`) and
`core/audits/mainthread-work-breakdown.js:103-104` multiplies each bucket by
`cpuSlowdownMultiplier` afterwards. Real Style & Layout was ~262ms.

**Style & Layout was never the differentiator.** `/company/story` has more of it — 1884ms vs
team's 1345ms, both as-reported — and scores 93 with a 1815ms LCP.

**Only 8% of it was JS-forced.** The trace splits `Layout`/`UpdateLayoutTree` by whether a JS
invocation is in the ancestry: **21ms forced across 11 calls, 240ms browser-scheduled across
51**. The forced remainder attributes mostly to `3888-….js:52` (Next's client runtime /
React hydration), with 2-4ms to `6773-….js` — the chunk the chrome sampler lives in. The
harness detects forced layout fine: the sanity variant (200 forced reflows/frame) reports
259ms forced / 2ms scheduled with attribution.

**The named suspects don't run on mobile the way the ticket assumed.** `site.css:119` makes
`.header{display:none}` the mobile base, and `Header.tsx:79-82` returns on a zero-height rect
*before* `isDarkAtLines` — so Header's 6-point sampler never executes below 744px and its
`setInterval(ask, 600)` degrades to one `getBoundingClientRect()` per tick on a hidden
element. `Masthead` has no interval, and a Lighthouse navigation never scrolls, so
`parkAboveFooter()` + `isDarkAt()` run about twice per load. (`Header.tsx` never calls
`parkAboveFooter()` at all — only `Masthead.tsx:62` does.)

---

## Ablation matrix

Mobile emulation (412×823 @1.75), unthrottled to match how Lighthouse gathers, 3 runs per
variant, medians. `S&L×4` is the figure comparable to `mainthread-work-breakdown`.
Captured by `scripts/wos379-trace.mjs`, read back through Lighthouse's own tracehouse by
`scripts/wos379-trace-analyze.mjs` so the numbers are the same quantity the audit reports.

| variant | what it removes | S&L | S&L×4 | forced | sched | lcpType | FCP | LCP | gap |
|---|---|---|---|---|---|---|---|---|---|
| baseline | — | 262 | 1047 | 21 | 240 | image | 264 | 377 | 141 |
| control | nothing (noise floor) | 262 | 1047 | 17 | 244 | image | 254 | 375 | 152 |
| **h8** | **`.team-panel::before` mask** | 260 | 1039 | 17 | 242 | **text** | 243 | 243 | **0** |
| **h5** | **the whole pseudo-element** | 260 | 1041 | 18 | 240 | **text** | 248 | 248 | **0** |
| h8b | mask inlined as a data URI | 251 | 1004 | 15 | 235 | image | 250 | 379 | 138 |
| h1 | `backdrop-filter` on 23 panes | 258 | 1031 | 17 | 240 | image | 257 | 366 | 109 |
| h2 | `setInterval(ask, 600)` | 270 | 1078 | 16 | 255 | image | 265 | 391 | 127 |
| h3 | `document.elementsFromPoint` | 262 | 1047 | 17 | 244 | image | 255 | 378 | 152 |
| h4 | `parkAboveFooter()` | 274 | 1094 | 16 | 250 | image | 255 | 394 | 119 |
| h6 | `content-visibility:auto` on `.member` | 266 | 1066 | 16 | 250 | image | 245 | 392 | 143 |
| sanity | *adds* 200 reflows/frame | 262 | 1046 | **259** | 2 | image | 235 | 396 | 161 |

Readings:

- **h8 ≡ h5.** Removing just the mask is as good as removing the pseudo entirely, so the
  globe was purely an **LCP candidacy** problem — not a compositing or layout cost.
- **h8b fails.** Inlining the mask as a data URI — the zero-visual-change option — keeps
  `lcpType: image` *and* a 138ms gap: the mask still decodes after first paint. Preloading
  fails for the same structural reason, since the collapse needs `text`, not a warmer cache.
  Both were ruled out by measurement rather than argument.
- **h1/h2/h3/h4/h6 all sit inside the baseline↔control noise band** (262 vs 262). The
  ticket's named suspects, the 23 `backdrop-filter` glass panes, and off-screen grid
  containment each change nothing measurable.
- `backdrop-filter`'s real cost is raster/composite, which `RasterTask` runs off the main
  thread; `HitTest` and `UpdateLayerTree` are in Lighthouse's `paintCompositeRender`
  ("Rendering") bucket — 20ms total — not `styleLayout`.

### Fidelity limits of the runtime ablations

Stated because they bound what the table can claim: injected CSS cannot remove
render-blocking **bytes**, so anything `render-blocking-insight` would report is invisible
here; `!important` overrides add a rule rather than removing one, so magnitude is indicative
and only direction is firm; monkey-patched globals are global, so each JS patch counts its
own interceptions and the capture asserts the ablation actually landed (an init script that
throws does so silently, and an "ablation" that quietly measures the baseline is the failure
mode — it happened once during this work and the assertion is what caught it).

H7 (`body:has()` root invalidation) was **not run**. It needs byte-padded stylesheet
rewriting to avoid confounding itself with a transfer-size change, and its prior was already
low: `/company/story` shares the same stylesheet and has more Style & Layout. With h8
conclusive it would not have changed the fix.

---

## Fix

`src/styles/site.css`, the existing `@media (max-width:743.98px)` block — the globe is
dropped on phones rather than resized:

```css
.team-panel::before{display:none}
```

Desktop keeps it (and `wos336-design-parity.spec.ts` asserts the mask there, at Desktop
Chrome width). `.company-teaser` keeps its globe at **every** width: on home that pseudo sits
**7948px** down, so it is never an LCP candidate and never had the problem — home's LCP is
already `p.lead` text. Verified rather than assumed, which is why the fix is scoped to one
selector instead of the shared rule.

The visual trade is a 0.15-opacity dot-matrix wash behind the roster on phones only.
Before/after screenshots are in the bilingual report
(`D:\Submit\Reports\2026-11-09-wsoftblog-v2-wos379-team-lcp.html`).

---

## Measured

`node scripts/wos375-lighthouse.mjs --compare docs/qa/wos379/before docs/qa/wos379/after`,
5-run medians, `--form-factor both`, both locales:

| route | locale | device | performance | LCP (ms) | CLS | TBT (ms) |
|---|---|---|---|---|---|---|
| **company-team** | **ko** | **mobile** | **80 → 99 (+19)** | **4751.8 → 1661.3 (−65%)** | 0.0 → 0.0 | 135.0 → 70.5 (−48%) |
| **company-team** | **en** | **mobile** | **83 → 99 (+16)** | **4298.5 → 1661.8 (−61%)** | 0.0 → 0.0 | 70.5 → 82.0 |
| company-team | ko | desktop | 98 → 98 | 1132.6 → 1051.9 (−7%) | 0.0 → 0.0 | 0 → 10 |
| company-team | en | desktop | 98 → 98 | 1159.7 → 1071.0 (−8%) | 0.0 → 0.0 | 0 → 5 |
| home | ko | mobile | 97 → 97 | 1808.5 → 1810.3 | 0.0 → 0.0 | 143.6 → 156.0 |
| home | ko | desktop | 100 → 100 | 449.0 → 451.6 | 0.0 → 0.0 | 0 → 0 |
| home | en | mobile | 98 → 97 | 1808.8 → 1810.2 | 0.0 → 0.0 | 64.5 → 128.5 |
| home | en | desktop | 100 → 100 | 449.4 → 448.7 | 0.0 → 0.0 | 0 → 0 |

LCP landed at 1661ms — the same ~1.66s floor legal-privacy, legal-terms and company-insights-en
already sit at, i.e. the page is now bounded by the shared FCP/render-blocking-CSS floor
rather than by its own watermark.

Home is untouched by the diff (the change is one `.team-panel` declaration), so its ±2ms LCP
and the en/mobile 98→97 are run-to-run variance. TBT is the metric this harness cannot
resolve at n=5 — en/mobile home moved +64ms with no code path to explain it — so it is
reported, not gated on. Mobile LCP and the performance score are the trustworthy deltas;
desktop's job here is to prove no regression.

**Why the home route was added to `scripts/wos375-lighthouse.mjs`:** `.company-teaser` carries
the same globe pseudo, so home is the page most able to regress from a change to that rule.
It is measured to prove it didn't. `--raw-out` was added at the same time because the raw
report filenames collide between passes and the earlier WOS-375 raw reports on disk had
already been overwritten by a later investigation pass.

---

## Follow-ups worth filing

- **`/company/insights` ko, LCP 6319ms.** Same mechanism, different resource:
  `span.ins-shot`'s `--shot: url(…)` background-image is an image LCP candidate with a 16ms
  gap. Already logged as WOS375-C02; the diagnosis above explains why its gap is 16ms and its
  LCP is 6.3s.
- **The ~1.66s FCP floor shared by every page.** `render-blocking-insight` puts ~380ms of it
  in three stylesheets, of which the 74,570B one is next/font's Noto Sans KR `@font-face`
  sheet (372 rules = 124 unicode-ranges × 3 weights, almost entirely unused) rather than
  `site.css` (26,716B). A self-hosted pre-subsetted Korean face is the biggest remaining
  global win and needs its own ticket (asset tooling, licence check, CMS/AISEN-prose
  fallback).
- **Chrome sampler cleanups.** Not shipped here: the measurements above show they buy nothing
  for Lighthouse, and bundling them would have muddied attribution for the fix that did work.
  Still genuine on real devices and worth their own ticket — `Masthead.tsx:63-64`'s
  all-zero-`DOMRect` truthiness bug (a `DOMRect` is always truthy, so the desktop sampler
  never bails), `Header.tsx:99`'s permanent 600ms interval, `parkAboveFooter`'s
  write→read→read→write interleave and uncached `querySelector`s, three unbatched rAF
  callbacks per scroll frame, and the `document.documentElement.scrollTop` fallback that
  forces layout on every scroll event while `scrollY === 0`. **Trap for whoever takes it:**
  `parkAboveFooter([bar, document.querySelector('.header')])` at `Masthead.tsx:62` is the only
  thing parking `.header` above the footer on desktop, nothing in e2e covers that, and an
  early return added above line 62 would break it silently.
