/**
 * WOS-379: the ablation matrix for /company/team's client-side cost.
 *
 * Each variant is applied at document-start by wos379-trace.mjs, so the trace
 * it captures answers one question: does removing this make the cost go away?
 *
 * Fidelity limits, true of every variant here and restated in the QA write-up:
 *  - Injected CSS cannot remove render-blocking BYTES. The stylesheets still
 *    download and parse, so anything render-blocking-insight would report is
 *    invisible to a CSS ablation.
 *  - `!important` overrides add a rule rather than removing one, so cascade
 *    cost differs from the shipped fix. Direction is meaningful; magnitude is
 *    indicative only.
 *  - Monkey-patched globals are global: if React or Next internals call them
 *    the ablation leaks. Each patch therefore counts its own calls and reports
 *    them on the console as `[wos379] …`, which the capture script records into
 *    the run's meta.json — so the call sites are evidence, not assumption.
 */

export const VARIANTS = {
  baseline: {
    label: "unmodified page",
  },

  // SANITY: the harness must be able to see a large, obviously-forced layout
  // cost with attribution. If this variant does not show one, nothing below is
  // trustworthy and the harness is broken.
  sanity: {
    label: "SANITY: 200 forced reflows/frame for 3s (harness must detect this)",
    initScript: () => {
      const start = Date.now();
      const spin = () => {
        if (Date.now() - start > 3000) return;
        for (let i = 0; i < 200; i++) void document.body?.offsetHeight;
        requestAnimationFrame(spin);
      };
      requestAnimationFrame(spin);
    },
  },

  // SANITY-2: a negative control. Identical to baseline under a different
  // name, so the baseline-vs-control delta quantifies the resolution floor.
  control: {
    label: "NEGATIVE CONTROL: identical to baseline (measures the noise floor)",
  },

  // H8 — the leading hypothesis. Blink records a CSS mask image as an image
  // paint on its originating element, which makes .team-panel an IMAGE LCP
  // candidate. Lantern then abandons the cheap text-collapse branch
  // (LargestContentfulPaint.js getPessimisticGraph) and serialises every
  // request before observed LCP. Removing just the mask should flip lcpType to
  // "text" and drive the FCP->LCP gap to 0.
  h8: {
    label: "H8: .team-panel::before mask removed (keeps the pseudo-element)",
    css: ".team-panel::before{-webkit-mask:none!important;mask:none!important;background:none!important}",
  },

  // H8b — the zero-visual-change candidate: same artwork, inlined so there is
  // no network resource. Worth measuring rather than assuming, because Lantern
  // collapses onto the cheap FCP graph only when obsFCP === obsLCP AND the LCP
  // is TEXT (LargestContentfulPaint.js). An inlined mask should paint in the
  // first frame (gap -> 0) but the element stays an IMAGE candidate, which may
  // not be enough. Supply the URI via WOS379_MASK_DATAURI.
  h8b: {
    label: "H8b: .team-panel::before mask inlined as a data URI (no network resource)",
    get css() {
      const uri = process.env.WOS379_MASK_DATAURI;
      if (!uri) throw new Error("h8b needs WOS379_MASK_DATAURI in the environment");
      return `.team-panel::before{-webkit-mask-image:url("${uri}")!important;mask-image:url("${uri}")!important}`;
    },
  },

  // H5 — superset of H8. If H5 helps and H8 helps equally, the globe is an LCP
  // problem; if H5 helps materially more, the pseudo also costs compositing.
  h5: {
    label: "H5: .team-panel::before removed entirely",
    css: ".team-panel::before{display:none!important}",
  },

  // H9 — a BOUND, not a candidate fix: aborting fonts changes FCP and text
  // rendering, so it cannot be read as a fix measurement. It answers only
  // "how much of the pessimistic payload is the 11 woff2 files".
  h9: {
    label: "H9 (bound only): woff2 aborted — sizes the font share of the payload",
    route: async (page) => {
      await page.route("**/_next/static/media/*.woff2", (r) => r.abort());
    },
  },

  // H1 — the 23 backdrop-filter glass panes. Expected to be near-zero for the
  // Lighthouse number: backdrop-filter is raster/composite work, RasterTask
  // runs off the main thread, and HitTest/UpdateLayerTree are in Lighthouse's
  // paintCompositeRender ("Rendering") bucket, not styleLayout.
  h1: {
    label: "H1: backdrop-filter removed from the glass panes (incl. 22 .member)",
    css:
      ".card,.cat,.feat,.member,.insights-item,.ins-card,.pcard,.proj,.proj-nav button," +
      ".proof-grid,.svc-detail .related,.ins-empty,.sp-tuner .sp-tuner-card," +
      ".sp-tuner .sp-tuner-form,.sp-faq2-panel,.sp-rail .sp-rail-tile" +
      "{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}",
  },

  // H6 — off-screen relayout of an 11-row grid. Note this changes WHAT PAINTS,
  // so it is a joint claim about layout cost and about LCP: always read
  // lcpType/gap alongside any styleLayout delta.
  h6: {
    label: "H6: content-visibility:auto on .member (changes what paints — read lcpType too)",
    css: ".member{content-visibility:auto;contain-intrinsic-size:auto 220px}",
  },

  // H2 — the ticket-adjacent suspect. Header.tsx:99's setInterval(ask, 600) is
  // the only repeating client cost during a non-scrolling load. Expected to be
  // near-zero on mobile: site.css:119 makes .header display:none below 744px
  // and Header.tsx:79-82 returns on a zero-height rect before the sampler runs.
  // grep confirms 600 is unique to Header.tsx:99 (StoryTimeline.tsx:62 uses 500
  // and is not on this route).
  h2: {
    label: "H2: Header's setInterval(ask, 600) neutralised",
    initScript: () => {
      const real = window.setInterval;
      let hits = 0;
      window.setInterval = function (fn, delay, ...rest) {
        if (delay === 600) {
          hits++;
          return 0;
        }
        return real.call(this, fn, delay, ...rest);
      };
      // Read back after settle, not at `load` — hydration installs the timer
      // afterwards, so a load-time read always reports zero.
      Object.defineProperty((window.__wos379 ??= {}), "suppressedInterval600", { get: () => hits });
    },
  },

  // H3 — the luminance sampler's hit test. isDarkAt() calls
  // document.elementsFromPoint 3x (isDarkAtLines up to 6x) then walks each
  // returned stack with getComputedStyle.
  h3: {
    label: "H3: document.elementsFromPoint stubbed (kills the luminance sampler)",
    initScript: () => {
      const real = document.elementsFromPoint.bind(document);
      let hits = 0;
      document.elementsFromPoint = function () {
        hits++;
        return [];
      };
      void real;
      Object.defineProperty((window.__wos379 ??= {}), "elementsFromPointCalls", { get: () => hits });
    },
  },

  // H4 — parkAboveFooter's write->read->read->write interleave. Making
  // querySelector("footer") return null makes it bail at its first line.
  // grep confirms surfaceSampler.ts:108 is the only caller with that selector.
  h4: {
    label: "H4: parkAboveFooter neutralised via querySelector('footer') -> null",
    initScript: () => {
      const real = Document.prototype.querySelector;
      let hits = 0;
      Document.prototype.querySelector = function (sel) {
        if (sel === "footer") {
          hits++;
          return null;
        }
        return real.call(this, sel);
      };
      Object.defineProperty((window.__wos379 ??= {}), "footerQueriesNulled", { get: () => hits });
    },
  },
};
