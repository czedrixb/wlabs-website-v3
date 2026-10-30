import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { brandFromHost, isKnownBrandHost, normalizeHost, type Brand } from "@/lib/site/brand";

// WOS-366: resolves the request's brand server-side, before first paint —
// the one thing the old Nuxt implementation got wrong (it switched brand
// client-side in onMounted, so SSR HTML and every crawler/bot always saw
// W Labs regardless of host). Deliberately NOT done in src/proxy.ts: that
// file's matcher is scoped to "/" only for WOS-362's locale negotiation, and
// no other route needs proxy involvement — adding one would cost a request
// on the production t3.nano for no benefit. headers() is available in every
// server component, layout, and route handler that needs brand instead.
//
// x-forwarded-host wins over the bare Host header: the production Apache
// vhost (docs/runbook-wsoft-space.md) proxies all five hostnames to this app
// over plain HTTP on 127.0.0.1, and mod_proxy_http always sets
// X-Forwarded-Host regardless of whether ProxyPreserveHost is configured —
// so this resolves correctly either way. Falling back to the bare Host
// header keeps local dev (no proxy in front) and Playwright's
// 127.0.0.1:3100 baseURL working unchanged.
//
// Spoofability: the app only ever binds 127.0.0.1 behind Apache, the brand
// set is a closed allowlist with a safe W Labs default on any unrecognized
// host, and the one place this affects something external (contact-form
// mail routing) just risks "inquiry delivered to the other brand's inbox" in
// the worst case — not a security boundary.
//
// cache() (React's per-request memoization, not Next's data cache) means
// every caller — SiteChrome, each generateMetadata, sitemap.ts, robots.ts,
// the contact route — can call getBrand()/canonicalOrigin() freely without
// re-parsing headers or threading brand through props by hand.

export const requestHost = cache(async (): Promise<string> => {
  const h = await headers();
  return h.get("x-forwarded-host") ?? h.get("host") ?? "";
});

export const getBrand = cache(async (): Promise<Brand> => brandFromHost(await requestHost()));

/**
 * The absolute origin this request's canonical/og:url/sitemap/robots output
 * should use. Known brand hosts (including aliases like uedu.wsoft.space or
 * www.ueducation.co.kr) collapse onto that brand's one canonical origin, so
 * SEO authority isn't split across a brand's several hostnames. Anything
 * else (localhost, a Vercel preview, an unrecognized host) self-canonicalizes
 * from its own live request origin, exactly as src/lib/siteUrl.ts did before
 * this feature existed.
 */
export const canonicalOrigin = cache(async (): Promise<string> => {
  const host = await requestHost();
  const normalized = normalizeHost(host);
  if (isKnownBrandHost(normalized)) return brandFromHost(normalized).canonicalOrigin;

  const h = await headers();
  const isLocal = normalized.startsWith("localhost") || normalized.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  // Keep the port here (unlike the lookup above) — Playwright's webServer
  // and local dev both serve on a non-default port, and the live request's
  // own Host header already carries it verbatim.
  return `${proto}://${host}`;
});
