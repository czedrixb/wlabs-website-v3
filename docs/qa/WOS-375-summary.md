# WOS-375 — Phase 3 performance/responsive/SEO summary (2026-11-09)

Phase 3 quality pass on the decision-independent pages (company/story,
company/team, company/insights; header/siteNav/footer/trust badges; legal
privacy/terms) — the surface the roadmap's deferral explicitly does not apply
to, since these pages survive either outcome of the pending v3-vs-wsoft.space
direction. Findings log with evidence: `docs/qa/WOS-375-findings.md`.

## Coverage

- **53 Playwright states**: 5 in-scope pages × {ko,en} × 3 tiers (30 responsive
  states at 1440/834/390px, 10 at 320px, 10 structured-data/head/CWV states +
  3 cross-page assertions) — all pass.
- **Lighthouse**: 20 measurements (5 pages × 2 locales × {mobile,desktop}),
  3-run medians, before a clean rebuild and after the fixes below —
  `docs/qa/wos375/{before,after}/summary.json`.
- **Structured data**: validated locally (JSON-LD parse/shape/cardinality,
  canonical/hreflang/OG presence, logo liveness) across all 10 Tier C states;
  one manual Rich Results/schema.org validator pass still recommended
  post-deploy (network-dependent, deliberately kept outside the suite).
- **Regression guard**: full default `chromium` project re-run after the
  fixes, 358/379 passed; all 21 failures traced to pre-existing causes
  unrelated to this ticket (see findings doc). Targeted regression on the
  specs that actually touch the changed surfaces: 76/76 green.

## Results

### Headline finding

**Nothing in the in-scope surface is statically prerendered**, despite
`generateStaticParams` on both `company/[panel]` and `legal/[doc]`.
`SiteChrome` resolves the request's brand via `headers()` (WOS-366's
multi-brand host resolution), which opts the whole route group out of static
generation. The company page's own code comment claiming it *is* prerendered
has been wrong since that change shipped. This is the single largest CWV
lever in scope — measured mobile Lighthouse scores range from 99-100 (legal
pages, where the dynamic-render cost is negligible) down to 76-83
(company-team, company-insights/ko, where real per-request data resolution
and DOM work make the cost visible: 4.5-6.3s LCP). **Logged as a ticket-level
defer** — the fix (per-brand static output, moving brand resolution off the
render path, or a cache layer) is a structural change beyond a measurement
pass, and intersects the pending single-product decision.

### Fixed on this branch

| Finding | Fix |
|---|---|
| S01: company/story, /team, /insights shared one `<title>`/description, cannibalising each other in search results | Per-panel metadata table in `company/[panel]/page.tsx`, composed entirely from existing dictionary strings (no new copy) |
| S02: `OrganizationJsonLd` had no `sameAs` though `brand.social` already exists and the footer already renders those URLs live | `sameAs` built from `brand.social`, brand-gated automatically (empty on UEducation) |
| S03: no `x-default` hreflang | Added as a default in `siteMetadata()`, pointing at the EN url; the AISEN-post override is untouched |
| S04: `siteUrl.ts`'s docstring still claimed to serve canonicals/JSON-LD | Comment-only correction — `brand.server.ts` took that over at WOS-366 |

All four locked and verified: the new `wos375-audit.spec.ts` suite (53 states)
passes against the post-fix build, including a mechanized pairwise-distinct
check on the three company panels' titles/descriptions; the full targeted
regression pass (`seo.spec.ts` and five other specs touching these exact
surfaces, 76 tests) is green.

### Checked and found correct (no change)

- **Font subsetting hypothesis, corrected**: this audit started from the
  assumption that `Noto_Sans_KR({ subsets: ["latin"] })` drops Hangul glyphs.
  It doesn't — `next/font` downloads every font file Google's CSS response
  lists regardless of the `subsets` option (which only controls preload
  hints), confirmed against the actual build output (373 `@font-face` blocks
  including the Hangul range, 132 served woff2 files). `"korean"` isn't even
  a valid subset value for this family. Measured CLS shows no issue
  attributable to this anywhere in scope.
- `inLanguage: "ko"/"en"` are valid BCP-47 tags as-is — no defect, no change.

### Ticketed (CWV, deferred with a documented mechanism)

1. **Dynamic rendering** (headline finding above) — needs its own ticket;
   options and measured cost are written up in the findings doc.
2. **`/company/story` CLS 0.1135 on EN mobile** (not KO) — StoryRail's
   post-mount layout computation, reproducible across all 3 Lighthouse runs.
   Deferred rather than touched inline: fixing the mount timing of a
   671-line component with two existing behavior suites is its own piece of
   work, not a drive-by in a measurement ticket.
3. **`/company/insights` LCP discovery** — the lead card's cover image is a
   CSS `background-image` custom property (`--shot`), which can't be
   preloaded or `fetchpriority`-hinted the way an `<img>` can. This pattern is
   used site-wide (home, work cards, the out-of-scope insights hero), so
   fixing it is a cross-cutting rendering-convention change, not scoped here.
4. **`revalidate = 60`** applies uniformly to all three company panels though
   only insights has a data dependency — can't be split without restructuring
   the shared `[panel]` route.
5. `BreadcrumbList` on legal pages — lower priority; `WebSite`+`SearchAction`
   on the homepage would be the higher-value structured-data addition, and
   it's out of this ticket's page set.

### Infra encountered, not this ticket's to fix

`next build` (Turbopack, this project's configured bundler) fails outright
on this machine resolving `next/font/google`'s internal font module; `next
build --webpack` works and was used for every measurement here. Worth a
maintainer's attention since it blocks the project's own configured build
path, but out of scope for a page-content audit.

## Verification

- `pnpm exec playwright test e2e/wos375-audit.spec.ts --project=wos375` — 53/53
  passed against the post-fix build.
- `node scripts/wos375-lighthouse.mjs --compare docs/qa/wos375/before docs/qa/wos375/after`
  — performance/SEO/best-practices scores unchanged (0 delta on every one of
  20 rows, as expected: none of the four fixes touch render performance).
- Full default `chromium` project: 358/379 passed; the 21 failures are
  pre-existing and unrelated (traced in the findings doc).
- Targeted regression (`seo.spec.ts`, `site-company.spec.ts`,
  `wos343-share-og.spec.ts`, `wos363-bilingual-og.spec.ts`,
  `wos354-legal-pages.spec.ts`, `wos373-trust-badges.spec.ts`,
  `site-fonts.spec.ts`): 76/76 passed.
- Full HTML report with screenshots: `D:\Submit\Reports\2026-11-09-wsoftblog-v2-wos375-phase3-audit.html`.
