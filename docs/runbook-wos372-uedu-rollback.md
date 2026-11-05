# WOS-372 — ueducation.co.kr restored to its pre-V3 content

Rolls `ueducation.co.kr`, `www.ueducation.co.kr` and `uedu.wsoft.space` back to
the site they served before the 2026-10-28 V3 cutover, **without changing
`wlabs.space`**, which terminates at the same Node process.

Method (a) from the ticket: the pre-V3 content is restored *inside* this app,
not by redeploying the old Nuxt server. The VM's copy of that app was deleted
in WOS-369 and the box is a t3.nano (447 MB) that has already OOM'd running
Nuxt and Next together.

## Topology

```
Apache vhost (unchanged)  ->  127.0.0.1:3001  wsoftblog.service
                                    |
         x-forwarded-host ----------+
                                    |
   wlabs.space                 -> V3 app, as before
   ueducation.co.kr           -> public/legacy/  (restored v2 snapshot)
   www.ueducation.co.kr       -> public/legacy/
   uedu.wsoft.space           -> public/legacy/
```

No Apache, DNS, certificate or systemd change. One process, one build, one
deploy; the split is entirely in-app and decided per request.

## What "pre-V3 content" is

The old Nuxt app `wsoftlabs-website-v2`, at `origin/main` = **`a85e5a2`**
(2026-10-19) — the last commit before the cutover.

`ueducation.co.kr` never had content of its own: `composables/useBrand.js`
served the same 17 pages as `wsoft.space` and swapped only the logo, legal
entity (주식회사 유에듀케이션), business number (124-87-33297) and contact
address. The snapshot therefore *is* that site, built with the brand pinned to
UEducation.

## Regenerating the snapshot

The packed output is committed, so a normal deploy needs none of this. Redo it
only when the restored content itself must change.

```bash
# 1. A clean worktree at the pre-cutover commit. The main checkout of
#    wsoftlabs-website-v2 carries unfinished blog-locale work — build from the
#    commit, never from that tree.
cd /d/Submit/wsoftlabs-website-v2
git worktree add -b WOS-372-uedu-snapshot ../wsoftlabs-v2-wos372 a85e5a2

# 2. Deps. The repo pins yarn 4.4.0; `corepack enable` needs admin on Windows,
#    `corepack yarn` does not.
cd ../wsoftlabs-v2-wos372
corepack yarn install

# 3. Prerender with UEducation branding. NUXT_PUBLIC_BASE_URL drives every
#    canonical, og:url and the generated sitemap/robots/rss.
NUXT_PUBLIC_BASE_URL="https://ueducation.co.kr/" corepack yarn generate

# 4. Pack into this repo's public/.
cd /d/Submit/wsoftblog-v2
node scripts/wos372-pack-uedu-snapshot.mjs ../wsoftlabs-v2-wos372/.output/public
```

Step 4 prints what it did and rewrites `public/legacy/_routes.json`, which
`next.config.ts` reads to build one rewrite per page. Commit the whole of
`public/legacy/`, `public/_ipx/`, `public/_nuxt/`, `public/images/` and
`public/fonts/` together — they are one artifact.

### Branch `WOS-372-uedu-snapshot` (in `wsoftlabs-website-v2`)

Changes on top of `a85e5a2`, all so a prerender can produce UEducation bytes:

- `composables/useBrand.js` — `DEFAULT_BRAND` pinned to UEducation **and** the
  `onMounted` host sniff removed. Both are required: without the second, every
  consumer flips back to W Labs on hydration on `www.ueducation.co.kr` and
  `uedu.wsoft.space`, because `BRANDS` is keyed on the bare host only.
- Seven components that bypass the composable with their own
  `window.location.hostname === "ueducation.co.kr"` check — `AnimatedAbout`,
  `AnimatedAboutHeader`, `AnimatedProductsHeader`, `AnimatedWizHeader`,
  `Carousel`, `Partnership`, `TermsContent`.
- `composables/useStructuredData.js` — `ORG_NAME`, hardcoded and deliberately
  decoupled from `useBrand`.
- `nuxt.config.ts` — the twelve W Labs literals (title template, og:site_name,
  application-name, the Organization JSON-LD, baseUrl, siteName), the
  Twitter handle meta dropped rather than invented, `prerender.crawlLinks`
  turned on with the unlinked routes hand-listed, and `failOnError: false`.
- `server/api/rss.xml.ts` — five brand literals.

## How a request is routed

Order is `headers()` -> `redirects()` -> `src/proxy.ts` -> `beforeFiles`
rewrites -> filesystem -> dynamic routes.

| Path | Handled by | Result |
|---|---|---|
| `/` | `src/proxy.ts` | rewrite to `/legacy/index.html` |
| `/ko`, `/en`, `/ko/**` | `redirects()` | 301 to the v2 equivalent |
| `/about-us`, … (37 routes) | `beforeFiles` | rewrite to `/legacy/<path>/index.html` |
| `/sitemap.xml`, `/robots.txt`, `/rss.xml` | `beforeFiles` | the snapshot's own |
| `/newsroom`, `/newsroom/**` | `beforeFiles` | `/legacy/200.html` (SPA shell) |
| `/api/getBlogs` | `beforeFiles` | this app's `/api/getPosts` |
| `/api/contact` | `beforeFiles` | `/api/legacy-contact` (field-shape shim) |
| `/_ipx/**`, `/_nuxt/**`, `/images/**`, `/fonts/**` | filesystem | served directly |
| anything else | `beforeFiles` | `/api/legacy-404` — v2's 404 page, status 404 |

`/` is the proxy's job because the proxy owns `matcher: "/"` and runs *before*
`beforeFiles`; a rewrite there would never fire. Everything else is in the
config so the proxy's matcher stays narrow and never sits in front of a static
asset on the t3.nano.

Host matching uses `has: [{ type: "header", key: "x-forwarded-host" }]`, **not**
`type: "host"` — Next matches that against the bare `Host`, which behind
Apache's `ProxyPass` is `127.0.0.1:3001`, so it would match nothing at all.

## Rollback (back to V3 on ueducation.co.kr)

Pure code revert; no infrastructure to undo.

```bash
git revert <the WOS-372 merge>       # or: git checkout wos372-pre-rollback-v3 -- .
# push to main; the pipeline rebuilds and swaps as usual
```

The pre-change state is tagged **`wos372-pre-rollback-v3`** and branched
**`backup/wos372-pre-rollback`** (both at `e31be31`). `deploy.sh`'s own
blue/green `output-old` is only one release deep and is deleted on the next
successful deploy, so the tag is the real safety net.

Nothing about `wlabs.space` changes in either direction.

## Verification

```bash
# Local, no DNS needed: host is forced via x-forwarded-host.
pnpm build && pnpm start -p 3100
E2E_BASE_URL=http://127.0.0.1:3100 pnpm exec playwright test \
  e2e/wos372-uedu-rollback.spec.ts --project=chromium
```

That spec covers both halves — the restored routes, the `/ko` redirects, the
snapshot's sitemap/robots, the contact shim's `UE-` ref — *and* a regression
block asserting `wlabs.space` still renders V3, still negotiates its locale,
and still takes V3's contact field shape.

After deploying, cross-check the live hosts:

```bash
E2E_BASE_URL=https://ueducation.co.kr pnpm exec playwright test --project=wos366
```

## Known deviations from v2

Flagged rather than silently fixed; none is introduced by this work except
where noted.

- **`/newsroom` loses SSR.** v2 marked it `prerender: false` + `isr: 180`
  because its content comes from the remote CMS, so it cannot be prerendered.
  It now serves Nuxt's SPA shell and fetches client-side. Crawlers see the
  shell. The content itself is still live, via this app's `/api/getPosts`.
- **Crawlers see Korean only.** `plugins/i18n.js` resolves locale from the
  request, and a prerender has none, so the HTML is `ko`. The hydrated client
  still re-detects from cookie / `navigator.language`, so English visitors get
  English — but v2 served per-request SSR locale and this does not. A dual
  ko/en prerender selected in the proxy is the fix if English SEO matters.
- **Canonical, og:* and the sitemap are now UEducation's.** In v2 the brand
  switch was client-only, so those were W Labs-branded even on
  ueducation.co.kr. That bug was not restored. Two specifics, both found by
  reading the served HTML rather than the source:
  - `useStructuredData.js` emitted `images/logos/w-labs-logo.png` in two
    JSON-LD blocks and fell back to a `"W Labs"` author name in two more.
    `ORG_NAME` alone did not cover them, and that logo file is not in the
    packed snapshot, so it was a dangling reference as well as a wrong one.
  - `useCanonical.ts` joined a trailing-slashed `baseUrl` with a leading-slashed
    path, so `/` advertised `https://ueducation.co.kr//` as its canonical and
    og:url. `nuxt.config.ts` normalises this for `SITE_ORIGIN` but that
    composable read `config.public.baseUrl` raw. Normalised rather than
    restored — a canonical pointing at a URL that is not the page is an
    active SEO defect, not a cosmetic one.
- **The contact form mails correctly now.** v2 sent every UEducation inquiry to
  `contact@wsoft.space` with a "sent from wsoft.space" footer. The shim routes
  via `brand.recipientEnvVar` -> `CONTACT_RECIPIENT_EMAIL_UEDU` (falling back
  to the shared `CONTACT_RECIPIENT_EMAIL`) and stamps `UE-` refs.
- **Five tech-stack icons and one thumbnail 404.** `devicon_firebase`,
  `devicon_genkit`, `devicon_next.js`, `devicon_react`, `devicon_supabase`
  (referenced by `OurWorksHeader.vue`'s template literal) and
  `our-works/thumbnail/manage-project.png` (the file on disk is
  `project-management.png`) do not exist in v2 and never did. Reproduced as-is.
- **Images are re-encoded.** Source PNGs are palette-quantized (~62 MB -> 17 MB)
  and the 64 MB of sources reachable only through `_ipx` are dropped, since
  IPX's baked WebP derivatives are what visitors were actually served. No URL
  changes; `_ipx` output is untouched.

## Out of scope, but on the same box

The `11 3 * * *` lego renewal cron still passes all five original `--domains`,
two of which (`wsoft.space`, `www.wsoft.space`) now resolve to Vercel. The
certificate expires **2027-01-19**, so renewal starts failing around
mid-December and will take HTTPS for `ueducation.co.kr` down with it. Needs its
own ticket. See `docs/runbook-wos370-wlabs-space.md`.
