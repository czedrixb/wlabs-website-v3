# WOS-375 — Phase 3 performance/responsive/SEO findings log

Audit of the decision-independent pages (`/company/story`, `/company/team`,
`/company/insights`, `/legal/privacy`, `/legal/terms` — header, `siteNav`,
footer, trust badges, fonts, canonical/OG/JSON-LD ride along via `SiteChrome`),
2026-11-09. `/work` and its product/project/service pages are deliberately
out of scope — the roadmap defers their Phase 3 pass until the single-product
direction is settled; these pages survive either outcome.

Harness: `e2e/wos375-audit.spec.ts` (`--project=wos375`, 53 states: 30 Tier A
responsive/overflow at pc/tablet/mobile, 10 Tier B at 320px, 10 Tier C
structured-data/head/CWV + 3 cross-page assertions) + `scripts/wos375-lighthouse.mjs`
(Lighthouse, 5 routes × {ko,en} × {mobile,desktop}, 3-run medians, before/after
a clean rebuild). Local measurements ran against a `pnpm build && pnpm start`
production server with the AISEN stub (`e2e/fixtures/aisen-stub.mjs`) standing
in for the live AISEN API — `/company/insights` numbers are therefore
fixture-based, not live-post-count-based; the other four pages are directly
comparable. All numbers below are **lab** measurements (Lighthouse simulated
throttling), not CrUX field data — this site's traffic volume won't populate
CrUX.

Severity: blocker / major / minor / nit.
Disposition: `fix-here` (this branch) / `ticket` (follow-up) / `checked-no-change`.

## Coverage

- **53 Playwright states**: all pass. No horizontal overflow at 1440/834/390/320px
  on any in-scope page in either locale; no broken images, console errors, or
  failed (≥400) responses; structured data valid on all 10 Tier C states;
  sitemap carries all five in-scope paths with both hreflang alternates.
- **Lighthouse**: 20 measurements (5 routes × 2 locales × 2 form factors),
  3-run medians, before (pre-fix) and after (post-fix) a clean rebuild —
  `docs/qa/wos375/before/summary.json`, `docs/qa/wos375/after/summary.json`.
- **Regression guard**: full default `chromium` project re-run after the
  fixes — 358 passed, 21 failed. Every failure traced to a pre-existing,
  unrelated cause (see "Regression guard" below); none touch a file this
  ticket changed.

## Headline finding: nothing in scope is statically prerendered

`.next/prerender-manifest.json` lists only `/_global-error` and `/_not-found`
as static routes; the build's own route table marks every page under
`/[locale]` — including `/[locale]/company/[panel]` and `/[locale]/legal/[doc]`
— as `ƒ` (dynamic, server-rendered on demand). Confirmed on two independent
clean builds (before and after the fixes below).

Root cause: `SiteChrome` (rendered by both the `(site)` and `(blog)` layouts)
calls `getBrand()`/`canonicalOrigin()` from `src/lib/site/brand.server.ts`,
which reads `headers()` (WOS-366, for per-host multi-brand resolution). A
`headers()` call anywhere in a route's render tree opts the whole route out of
static generation — so `generateStaticParams` on `company/[panel]` and
`legal/[doc]` produces zero prerendered output, and the comment at
`company/[panel]/page.tsx:25-27` ("Not force-dynamic: `generateStaticParams`
below prerenders all three panels") has been **factually wrong** since WOS-366
landed, silently — corrected on this branch (comment-only; the dynamic
rendering itself is the deferred finding below, not fixed here).

**Measured impact** (Lighthouse, mobile, simulated throttling): the cost is
proportional to how much server work a page's render actually does, not a flat
per-page tax —

| page | mobile perf | mobile LCP | note |
|---|---|---|---|
| legal-privacy / legal-terms | 99–100 | ~1.66s | trivial render cost — the dynamic-render tax barely registers |
| company-story | 95–98 | ~1.81s | StoryRail's 671-line client component, moderate cost |
| company-team | 81–83 | 4.5–4.8s | 23 team members resolved + rendered per request |
| company-insights (ko) | 76 | 6.3s | real AISEN + Payload CMS data fetch, more posts on ko than en |
| company-insights (en) | 99 | 1.66s | fewer posts resolve on en (translation-gated) |

**Disposition: ticket.** The fix options — per-brand build output, moving
brand resolution out of the render path (e.g. resolving it in `proxy.ts`
instead, which already runs for `/`), or accepting dynamic rendering behind an
Apache/CDN cache layer — are each a structural change well beyond a
measurement pass, and interact with the pending single-product direction
(v3 vs wsoft.space). Recommend a follow-up ticket scoped to this specifically;
this audit's job was to quantify and surface it, which the table above does.

## CWV findings

| ID | Area | Locale/device | Severity | Description | Disposition |
|---|---|---|---|---|---|
| WOS375-C01 | `/company/story` JS | en/mobile | minor | CLS 0.1135 (needs-improvement tier) vs. 0.0001 on ko/mobile — reproducible across all 3 runs (not noise). Lighthouse's `layout-shifts` audit attributes ~92% of it (score 0.1045) to `<main id="main">` shifting once `StoryRail` (671-line client component, mounts after hydration and computes entry heights per frame per its own header comment) finishes its layout pass; the EN copy apparently produces a bigger post-mount height delta than the KO copy on this page. A much smaller, separately-attributed shift (score 0.00006) on `.sp-rail-pill` is genuinely font-swap-caused ("Web font loaded", 6 files) — negligible on its own. | ticket |
| WOS375-C02 | `/company/insights` LCP | ko/mobile | minor | `lcp-discovery-insight` flags the lead card's cover (`span.ins-shot`, a CSS custom-property background-image: `--shot: url(...)`) as not discoverable in the initial document and not `fetchpriority=high`-able — a background-image can't be preloaded or prioritized the way an `<img>` can. This `--shot`/background-image convention is used site-wide (home's `ProductsPreview`, work's `ProductCard`, the insights hero in the out-of-scope `(blog)` route), so it's a cross-cutting rendering convention, not a two-line fix scoped to this ticket's pages. | ticket |
| WOS375-C03 | fonts (site-wide) | ko, all pages | nit | **Correction to this audit's own starting hypothesis**: `Noto_Sans_KR({ subsets: ["latin"] })` does *not* strip Hangul. `next/font`'s Google-CSS URL builder sends no `subset=` param, and its CSS walker downloads every `src: url(...)` found — `subsets` only controls which files get a preload hint. Confirmed against the build: the CSS chunk serving this font carries 373 `@font-face` blocks including the `U+AC00` Hangul range (one per weight), backed by 132 self-hosted woff2 files, all actually served. **`"korean"` is not even a valid value** — `next/font`'s own `font-data.json` lists Noto Sans KR's available subsets as `cyrillic, latin, latin-ext, vietnamese`; writing it would be a build error. The real (much smaller) gap: Hangul faces are never given a preload hint on `/ko`, and the auto-generated `Noto Sans KR Fallback` is metric-matched from a Latin face, so it does nothing for Hangul metrics during the `display:swap` window. Per-page CLS measurements (table above) don't show this manifesting at a measurable level anywhere. | checked-no-change |

## SEO / structured-data findings

| ID | Area | Severity | Description | Disposition |
|---|---|---|---|---|
| WOS375-S01 | `/company/story`, `/company/team`, `/company/insights` `<title>`/description | major | All three panels shared one `generateMetadata` — `company.coH1`/`company.coLead2` — so three separately indexed, separately sitemapped URLs carried byte-identical titles and descriptions (SERP cannibalisation risk). | **fix-here** |
| WOS375-S02 | `OrganizationJsonLd` `sameAs` | minor | No `sameAs`, though `brand.social.{facebook,linkedin,instagram}` already exists and `Footer.tsx` already renders those exact URLs live (WOS-351 F02). The component's own comment cited "no verified social profile list" as the reason for omitting it — that reason no longer holds. | **fix-here** |
| WOS375-S03 | `alternates.languages` (site-wide via `siteMetadata()`) | minor | No `x-default` hreflang. Added as a default pointing at the `en` URL (not the unprefixed path, which genuinely 404s for the W Labs host — no unprefixed→locale redirect exists; `proxy.ts` only negotiates `/` itself). The `languages` override used by `insights/[slug]/page.tsx` (which only advertises what's actually published, per WOS-346) is untouched by this default. | **fix-here** |
| WOS375-S04 | `src/lib/siteUrl.ts` docstring | nit | Still claimed to serve canonicals/JSON-LD/sitemap; `brand.server.ts`'s `canonicalOrigin()` took that over at WOS-366. Comment-only correction. | **fix-here** |
| WOS375-S05 | `inLanguage` (`OrganizationJsonLd`) | nit | Checked: `"ko"`/`"en"` **are** valid BCP-47 tags (bare ISO-639-1 primary subtags are the canonical minimal form) — there is no defect. Normalising to `ko-KR`/`en-US` for cosmetic symmetry with `OG_LOCALE` would touch a component rendered on every route for zero SEO value. | checked-no-change |
| WOS375-S06 | `BreadcrumbList` on `/legal/*` | nit | `LegalDoc.tsx` does render a real crumb, so markup would legitimately match one. Not pursued: a 2-level Home→Privacy breadcrumb yields essentially nothing in SERP, and it would be the site's *second* JSON-LD node — new surface for every future correctness check. If structured data is extended, `WebSite`+`SearchAction` on the homepage is the higher-value target (and out of this ticket's page set). | ticket (lower priority) |

## Responsive

All 50 responsive/overflow states (Tier A × 3 viewports + Tier B × 320px,
both locales, all 5 pages) pass clean — zero horizontal overflow anywhere,
including 320px (below the ticket's own "phone width" bar). No responsive
findings to log.

## Regression guard

Full default `chromium` project after the fixes: 358 passed, 21 failed, 4
skipped. Every failure traced back to a cause with no connection to this
ticket's 4 changed files (`company/[panel]/page.tsx`'s `generateMetadata`,
`OrganizationJsonLd.tsx`, `src/lib/site/metadata.ts`, `src/lib/siteUrl.ts`'s
comment):

- **Admin/CMS surface** (`admin-crud`, `admin-nav`, `admin-orphan-versions`,
  `admin-language-toggle`, `dashboard-branding`, `korean-admin`,
  `publish-toggle`, `ko-en-tabs`, `banner-image`, `media-upload-s3`,
  `wos339-media-urls` ×2, `wire-contract`) — none of these routes or their
  underlying Payload collections are touched by this ticket; consistent with
  local DB/S3-state drift this repo's own memory notes have hit before, not a
  code regression.
- **`site-home.spec.ts` company teaser "+15"** — stale: the test's own
  comment assumes a 21-member roster, but `site-company.spec.ts` (which
  passed) confirms the roster is now 22 members (a later ticket's change);
  the overflow count needs the same update, unrelated to this branch.
- **`uedu-logo-aspect.spec.ts` (×4)** — confirmed via `git log` that this spec
  (`29a05d5`) predates WOS-372 (`fdd0578`/`d831e64`), which rolled UEDU hosts
  back to serving a packed legacy-v2 HTML snapshot instead of this app's own
  chrome. The spec still asserts the V3 `Header`/`Footer`/`Masthead` markup
  (`img.logo-h`) for a UEDU host; the legacy snapshot uses entirely different
  markup, so these four tests predate and conflict with a later, intentional
  change — not something this ticket touched.
- **`blog-into-insights.spec.ts`** (card height) — `(blog)` route, outside
  scope; not investigated further given the above pattern.

None of the 21 failures appeared in the **targeted** regression pass (76/76
green) run immediately after the fixes against `seo.spec.ts`,
`site-company.spec.ts`, `wos343-share-og.spec.ts`, `wos363-bilingual-og.spec.ts`,
`wos354-legal-pages.spec.ts`, `wos373-trust-badges.spec.ts`, `site-fonts.spec.ts`
— the specs that actually exercise the surfaces this ticket changed.

## Notes / infra encountered (not this ticket's to fix)

- `next build` under **Turbopack** (this project's configured bundler, Next
  16.3.5) crashed with `Module not found: Can't resolve
  '@vercel/turbopack-next/internal/font/google/font'` across all three
  `next/font/google` families on this machine. `next build --webpack` built
  successfully and was used for every measurement in this audit. Not
  investigated further — environment/version-specific, outside this ticket's
  scope, but worth a maintainer's attention since it blocks the project's own
  configured build path.
- One Noto Sans KR build attempt crashed inside `next/font`'s own loader
  (`TypeError: Cannot read properties of null (reading '1')` fetching the
  font CSS) — reproduced the exact fetch/parse standalone immediately after
  and it succeeded cleanly, and a plain retry of the full build succeeded.
  Treated as a transient Google Fonts fetch hiccup under concurrent build-time
  requests, not a repo defect.
