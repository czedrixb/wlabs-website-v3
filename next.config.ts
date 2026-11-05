import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(__filename);

// Vercel sets VERCEL=1 at both build and runtime.
const isVercel = Boolean(process.env.VERCEL);

// WOS-372 — scope a rewrite/redirect to the UEducation hosts.
//
// `has: [{ type: "host" }]` is NOT usable here. Next matches that against the
// bare Host header (shared/lib/router/utils/prepare-destination.js), and
// behind production Apache's `ProxyPass / http://127.0.0.1:3001/` the Host
// arriving at Next is 127.0.0.1:3001 — it would match nothing, silently. The
// real client hostname is in X-Forwarded-Host, which only `type: "header"`
// can read.
//
// The value is compiled as `new RegExp("^" + value + "$")`, so it is anchored
// at both ends: no port, no partial match, and a comma-joined forwarded chain
// (proxies may append upstream hops) needs the optional leading group.
//
// Kept as a literal list rather than imported from src/lib/site/brand.ts:
// next.config.ts is loaded by the Next CLI outside the app's module graph and
// its path aliases. The hosts are asserted against brand.ts in
// e2e/wos372-uedu-rollback.spec.ts so the two cannot drift unnoticed.
const UEDU_HOST_RE = String.raw`(?:[^,]*,\s*)?(?:www\.)?(?:ueducation\.co\.kr|uedu\.wsoft\.space)`;
const UEDU_HAS = [{ type: "header" as const, key: "x-forwarded-host", value: UEDU_HOST_RE }];

function uedu<T extends object>(rules: T[]): (T & { has: typeof UEDU_HAS })[] {
  return rules.map((r) => ({ ...r, has: UEDU_HAS }));
}

// The page routes present in the packed snapshot, written by
// scripts/wos372-pack-uedu-snapshot.mjs alongside the files themselves so the
// two can never disagree. Empty when the snapshot has not been packed, which
// simply leaves the UEducation rewrites off rather than failing the build.
const UEDU_PAGES: string[] = (() => {
  try {
    return JSON.parse(
      readFileSync(path.join(dirname, "public/legacy/_routes.json"), "utf8"),
    ) as string[];
  } catch {
    return [];
  }
})();

// WOS-343: Next's own blocking-metadata bot list (shared/lib/router/utils/
// html-bots.ts) already covers facebookexternalhit/Twitterbot/LinkedInBot/
// Slackbot/Discordbot/WhatsApp/Yeti, but NOT KakaoTalk's link-preview
// scraper — the ticket's background text names KakaoTalk explicitly as one
// of the previews this fix is for. A custom htmlLimitedBots value replaces
// Next's default list wholesale rather than extending it (its own docs say
// so), so this copies that default verbatim and appends the Kakao/Daum UAs.
// Matters specifically for insights/[slug]/page.tsx: it's `force-dynamic`
// (the one route that actually streams metadata), where an unlisted bot
// would be served a <head> with no og:* tags at all.
const HTML_LIMITED_BOTS =
  /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|kakaotalk-scrap|KAKAOTALK|Daumoa/i;

const nextConfig: NextConfig = {
  htmlLimitedBots: HTML_LIMITED_BOTS,
  // Self-hosted deploy (bitbucket-pipelines.yml + deploy.sh): ships a
  // minimal .next/standalone/ + server.js instead of full node_modules,
  // so the blue/green directory swap stays small and fast.
  //
  // MUST be absent on Vercel: Vercel's Next adapter reads
  // .next/next-server.js.nft.json in onBuildComplete, and standalone mode
  // consumes those manifests into .next/standalone/ instead, so the build
  // fails with ENOENT (vercel/next.js#96646, confirmed against Next 16.3).
  ...(isVercel ? {} : { output: "standalone" as const }),
  images: {
    localPatterns: [
      {
        pathname: "/api/media/file/**",
      },
      // WOS-334: product/team photography under public/site/ moved to
      // next/image (TeamGrid.tsx, CompanyTeaser.tsx, products/[slug]).
      // localPatterns is an allowlist — /_next/image 400s on anything not
      // listed here, so this has to land before any of those components
      // switch off plain <img>.
      {
        pathname: "/site/**",
      },
    ],
  },
  turbopack: {
    root: path.resolve(dirname),
  },
  // Every reader-facing page now lives under /ko or /en (WOS-314) — old
  // unprefixed links redirect instead of 404ing.
  //
  // WOS-362: "/" itself is no longer a redirect() entry — redirects() runs
  // before src/proxy.ts (see Next's execution order docs), so a fixed "/" ->
  // "/ko" rule here would win every time and the proxy would never see the
  // request. src/proxy.ts now owns "/", negotiating Korean vs. English from
  // Accept-Language (or an explicit toggle cookie) instead of hard-coding ko.
  async redirects() {
    return [
      // WOS-342: detail pages moved to /insights/{slug}. The legacy Laravel
      // /posts/:slug points straight at the new home (not at /blog/:slug,
      // which would stack two 308s).
      { source: "/posts/:slug", destination: "/ko/insights/:slug", permanent: true },
      // The blog's own listing page is gone — its posts render inside the
      // Company > Insights panel (InsightsList.tsx). No :slug here, so this
      // never shadows the detail redirect below.
      { source: "/:locale(ko|en)/blog", destination: "/:locale/company/insights", permanent: true },
      { source: "/:locale(ko|en)/blog/:slug", destination: "/:locale/insights/:slug", permanent: true },

      // WOS-372 — the UEducation hosts serve the restored pre-V3 site, which
      // has no locale prefix: v2 switched language in place from a cookie /
      // Accept-Language and never changed the URL. These send the V3-era
      // locale URLs back to their v2 equivalents.
      //
      // Host-scoped so wlabs.space keeps its own "/" -> /ko negotiation
      // untouched. Note `type: "host"` would be useless here: Next matches it
      // against the bare Host header, which behind Apache's ProxyPass is
      // 127.0.0.1:3001 — it reads x-forwarded-host for nothing. The header
      // value is wrapped as ^...$, hence the optional leading hop for a
      // comma-joined forwarded chain.
      ...uedu([
        { source: "/:locale(ko|en)", destination: "/" },
        { source: "/:locale(ko|en)/work/:rest*", destination: "/services" },
        { source: "/:locale(ko|en)/company/story", destination: "/about-us" },
        { source: "/:locale(ko|en)/company/team", destination: "/about-us" },
        { source: "/:locale(ko|en)/company/:rest*", destination: "/about-us" },
        { source: "/:locale(ko|en)/insights/:rest*", destination: "/newsroom" },
        { source: "/:locale(ko|en)/contact", destination: "/contact-us" },
        { source: "/:locale(ko|en)/legal/privacy", destination: "/privacy-policy" },
        { source: "/:locale(ko|en)/legal/terms", destination: "/terms-conditions" },
        { source: "/:locale(ko|en)/products/wiz", destination: "/wiz-assistant" },
        { source: "/:locale(ko|en)/products/skinarch", destination: "/skin_arch" },
        { source: "/:locale(ko|en)/products/:rest*", destination: "/products" },
        { source: "/:locale(ko|en)/projects/:rest*", destination: "/our-projects" },
        { source: "/:locale(ko|en)/:rest*", destination: "/" },

        // v2's own two 301s (nuxt.config.ts routeRules). The prerender turned
        // both into real pages — routeRules redirects are a runtime concern
        // and the static build cannot express them — so they are restored
        // here instead, with v2's destinations.
        { source: "/optical-microscope", destination: "/skin_arch" },
        { source: "/old_index", destination: "/" },
      ]).map((r) => ({ ...r, permanent: true })),
    ];
  },

  // WOS-372 — map the restored site's public URLs onto the packed snapshot in
  // public/legacy/.
  //
  // beforeFiles, because these must preempt V3's own routes entirely on the
  // UEducation hosts. It runs after src/proxy.ts, which is why "/" is handled
  // there instead: the proxy's matcher is "/" and it would otherwise 307 to
  // /ko before any rewrite here was consulted.
  //
  // public/ is matched on the exact path and does no extension-stripping or
  // directory-index resolution, so the ".../index.html" suffixes are not
  // optional. The asset trees (_ipx, _nuxt, images, fonts) are deliberately
  // absent: the snapshot references them at their real root paths, so the
  // filesystem step serves them directly and they must not be rewritten.
  async rewrites() {
    return {
      beforeFiles: uedu([
        // Conventional SEO URLs. Without these, V3's own sitemap.ts/robots.ts
        // would answer on ueducation.co.kr and advertise V3 routes that no
        // longer exist there.
        { source: "/sitemap.xml", destination: "/legacy/api/sitemap.xml" },
        { source: "/robots.txt", destination: "/legacy/api/robots.txt" },
        { source: "/rss.xml", destination: "/legacy/api/rss.xml" },
        // v2's own URLs for the same three, kept alive for anything that
        // still links to them.
        { source: "/api/sitemap.xml", destination: "/legacy/api/sitemap.xml" },
        { source: "/api/robots.txt", destination: "/legacy/api/robots.txt" },
        { source: "/api/rss.xml", destination: "/legacy/api/rss.xml" },

        // The snapshot's HTML points at /legacy/favicon.ico, but a browser
        // falls back to the root path when a page declares no icon, and this
        // app's own public/favicon.ico is W Labs'. Map the root requests too
        // so a UEducation tab never shows the wrong mark.
        { source: "/favicon.ico", destination: "/legacy/favicon.ico" },
        { source: "/favicon-16x16.png", destination: "/legacy/favicon-16x16.png" },
        { source: "/favicon-32x32.png", destination: "/legacy/favicon-32x32.png" },
        { source: "/apple-touch-icon.png", destination: "/legacy/apple-touch-icon.png" },

        // Nuxt's per-route payload, fetched on client-side navigation.
        { source: "/:path*/_payload.json", destination: "/legacy/:path*/_payload.json" },
        { source: "/_payload.json", destination: "/legacy/_payload.json" },

        // /newsroom is the one section that cannot be prerendered: v2 marked
        // it prerender:false + isr:180 because its content comes from the
        // remote CMS. Serve Nuxt's SPA fallback and let the hydrated app
        // fetch it (see the getPosts rewrite below).
        { source: "/newsroom", destination: "/legacy/200.html" },
        { source: "/newsroom/:path*", destination: "/legacy/200.html" },

        // The legacy app's own API surface, re-pointed at this app's
        // equivalents. /api/getPosts and /api/getPost/:id are already
        // wire-compatible with the old Laravel contract — WOS-314 built them
        // for exactly this — so only the name differs. The inquiry form needs
        // a field-shape shim; see src/app/api/legacy-contact/route.ts.
        { source: "/api/getBlogs", destination: "/api/getPosts" },
        { source: "/api/contact", destination: "/api/legacy-contact" },

        // The prerendered pages, one exact rewrite each, from the manifest
        // the packer emits. "/" is absent: src/proxy.ts owns it.
        //
        // Enumerated rather than matched with one catch-all pattern, because
        // a catch-all has to rewrite unknown paths too and the resulting
        // filesystem miss does NOT fall through to `fallback` — V3's
        // /[locale]/[...rest] dynamic route matches the rewritten path first
        // and 404s, so v2's own 404 page would never be reached. Enumerating
        // means an unlisted path never gets rewritten at all, and the
        // fallback below can do its job.
        ...UEDU_PAGES.filter((p) => p !== "/").map((p) => ({
          source: p,
          destination: `/legacy${p}/index.html`,
        })),

        // Everything else on a UEducation host is a 404 in v2's terms, and
        // must not fall through to V3. This has to live here, last in
        // beforeFiles, rather than in `fallback`: V3's /[locale] and
        // /[locale]/[...rest] are dynamic routes, so they resolve at step 7
        // of the pipeline and 404 there before `fallback` (step 8) is
        // reached. The exclusions keep the root asset trees, the rules above
        // and Payload's admin/API off this rule; everything they cover has
        // already matched by now.
        {
          source: "/:path((?!_next/|_ipx/|_nuxt/|images/|fonts/|legacy/|api/|admin).*)",
          destination: "/api/legacy-404",
        },
      ]),
    };
  },

  async headers() {
    return [
      {
        // WOS-372: these paths return different bytes depending on the host,
        // and Next never emits Vary: Host / Vary: X-Forwarded-Host of its own
        // (its whole Vary surface is the RSC router headers). public/ files
        // are also served as `Cache-Control: public, max-age=0` — public, not
        // private — so without this any shared cache in front of :3001 could
        // hand one brand's page to the other's visitors.
        source: "/:path*",
        headers: [{ key: "Vary", value: "X-Forwarded-Host" }],
      },
    ];
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
