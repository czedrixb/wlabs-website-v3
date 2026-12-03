// WOS-366: two brands, one codebase, resolved from the visitor's hostname.
//
// This file is intentionally pure — no `next/*` import, no `server-only`.
// src/lib/deployOrigins.ts imports BRAND_ORIGINS from here for csrfOrigins,
// and deployOrigins.ts is itself imported by src/payload.config.ts, which
// also loads under plain CLI contexts (`payload migrate`, `generate:types`)
// that have no request/headers() available at all. Anything request-scoped
// (reading the actual Host header) lives in the sibling brand.server.ts
// instead — see that file's own comment.
//
// The old Nuxt site (wsoftlabs-website-v2/composables/useBrand.js) did this
// exact two-brand switch, but client-side off window.location.hostname after
// hydration — so SSR HTML, crawlers and link-preview bots never saw it. This
// table exists so brand.server.ts can resolve the same decision server-side,
// before first paint, from the request host instead.

export type BrandId = "wlabs" | "uedu";

export type Brand = {
  id: BrandId;
  /** Display name — "W Labs" | "UEducation". */
  name: string;
  /** Korean legal entity name — "주식회사 더블유랩스" | "주식회사 유에듀케이션". */
  legalNameKo: string;
  /** Korean short form the legal entity name reduces to in running copy —
   * "더블유랩스" | "유에듀케이션" — used as a brandizeText() replacement token
   * (it also matches as a substring of legalNameKo, so one token covers
   * both the bare short form and the "주식회사 X" long form). */
  shortNameKo: string;
  businessId: string;
  /** CEO / 대표 name, shown in the footer legal line. null for UEducation —
   * no source (ticket, old site) names one, and WOS-366 deliberately omits
   * rather than fabricates it. */
  ceo: { ko: string; en: string } | null;
  contactEmail: string;
  /** WOS-389: the /contact inquiry form's own contact-details row (tel:
   * link). Optional — UEducation has no published phone asset yet, so its
   * render shows the email link alone (SpTuner.tsx's contactPhone prop). */
  contactPhone?: { label: string; href: string };
  /** The one canonical absolute origin this brand's SEO surfaces (canonical,
   * og:url, sitemap, robots) always point at, regardless of which of its
   * aliased hosts served the request. */
  canonicalOrigin: string;
  /** Bare host of canonicalOrigin, no scheme — for bare-host text
   * replacements (brandizeText's "wsoft.space" token). */
  bareHost: string;
  /** Every normalized hostname that resolves to this brand. */
  hosts: readonly string[];
  /** Contact-form ref code prefix — "WL-" | "UE-". */
  refPrefix: string;
  /** Optional per-brand env var name that, if set, overrides
   * CONTACT_RECIPIENT_EMAIL for this brand's inbound mail. Undefined for the
   * default brand, which just uses CONTACT_RECIPIENT_EMAIL directly. */
  recipientEnvVar?: string;
  logo: { primary: string; secondary: string; footer: string };
  icon: {
    icon: { url: string; type: string };
    /** WOS-389: also rendered as a plain `rel="icon"` link (not
     * `rel="shortcut icon"`) — declaring it `sizes="32x32"` lets Chrome/
     * Edge/Firefox pick the adaptive `icon` SVG above instead of this
     * raster fallback, which only has the fixed light-mode mark. Browsers
     * that can't use an SVG favicon (old Safari/iOS) still get this one. */
    iconFallback: { url: string; type: string; sizes?: string };
    /** iOS home-screen icon — optional because the uedu placeholder brand
     * has no 180px asset of its own yet (WOS-382). */
    apple?: { url: string; type: string };
    /** Web app manifest path — optional for the same reason as `apple`. */
    manifest?: string;
  };
  /** /og share-card palette. PLACEHOLDER for uedu — distinct from W Labs'
   * so the two brands are visually distinguishable before real brand colors
   * are supplied; swap when real assets land (see brand.ts's own header). */
  og: { gradient: readonly [string, string, string]; accent: string; ink: string };
  /** inquiryEmail.ts's two-stop header/CTA gradient. PLACEHOLDER for uedu,
   * same caveat as `og` above. */
  email: { gradientFrom: string; gradientTo: string };
  social?: { facebook?: string; linkedin?: string; instagram?: string };
};

const WLABS: Brand = {
  id: "wlabs",
  name: "W Labs",
  legalNameKo: "주식회사 더블유랩스",
  shortNameKo: "더블유랩스",
  businessId: "387-87-03701",
  ceo: { ko: "정원석", en: "Matt Jung" },
  // Mail only. MX records are independent of the A record, so this address
  // is unaffected by the apex move described below — don't "fix" it to
  // @wlabs.space without checking where the mailbox actually lives.
  contactEmail: "contact@wsoft.space",
  contactPhone: { label: "070-7416-5937", href: "tel:+827074165937" },
  // WOS-377: the apex moved. wsoft.space and www.wsoft.space now resolve to
  // Vercel and serve SkinArch (confirmed 2026-11-06: `<title>SkinArch | …`,
  // Server: Vercel), NOT this app — only wlabs.space still reaches the VM.
  // So the canonical origin had to follow the app, not keep pointing at a
  // hostname that now belongs to a different product: every canonical tag,
  // og:url, sitemap entry and robots Sitemap: line was advertising
  // https://wsoft.space/... URLs that 308 to www.wsoft.space and then 404.
  // This is the "Phase 2" the WOS-374 comment below anticipated, forced early
  // by the DNS change rather than chosen.
  canonicalOrigin: "https://wlabs.space",
  bareHost: "wlabs.space",
  // WOS-374: wlabs.space resolves to this same VM and is served off the same
  // Apache vhost/cert as wsoft.space (confirmed live), but was missing from
  // this list — so brandFromHost() only ever got it right by DEFAULT_BRAND
  // coincidence, and it was absent from BRAND_ORIGINS/csrfOrigins below,
  // 403ing every admin write made while browsing on this host (the same gap
  // WOS-366 closed for ueducation.co.kr). www.wlabs.space is deliberately NOT
  // listed — it does not resolve (NXDOMAIN).
  //
  // WOS-377: wsoft.space and www.wsoft.space are kept here on purpose even
  // though they no longer route to this app. They are inert for routing (a
  // request on those hosts never arrives), and both entries still earn their
  // place in BRAND_ORIGINS -> csrfOrigins: if the apex is ever pointed back,
  // admin writes from it keep working instead of silently 403ing. Removing
  // them buys nothing and re-opens the WOS-374 gap. uedu.wsoft.space is
  // unaffected by the apex move and still resolves to the VM (verified).
  hosts: ["wsoft.space", "www.wsoft.space", "wlabs.space"],
  refPrefix: "WL-",
  logo: {
    primary: "/site/logo/primary-land.svg",
    secondary: "/site/logo/secondary-land.svg",
    footer: "/site/logo/land-dark.svg",
  },
  // WOS-382: shortcut used to point at a byte-identical copy of the stock
  // Vercel/create-next-app favicon.ico — nobody had ever swapped it for a
  // W Labs asset, so Safari/iOS (which don't support the SVG `icon` below)
  // always showed the Vercel triangle instead of the brand mark. favicon.ico,
  // apple-touch-icon.png and manifest.webmanifest are generated from icon.svg
  // by scripts/wos382-build-icons.mjs — rerun that script if icon.svg
  // changes, don't hand-edit the binaries.
  //
  // `?v=` on the .ico: browsers keep a favicon cache that's largely
  // independent of normal HTTP caching (Cache-Control/ETag don't reliably
  // bust it), and this exact URL already served the wrong bytes for months —
  // a query string forces every visitor onto the new icon on next load
  // instead of only the ones who happen to hard-refresh or clear site data.
  // Bump it again if the artwork changes (v=2: round 1 invented a navy
  // rounded-square tile with the mark forced to white — not what the actual
  // design reference uses. Corrected to the literal reference artwork: the
  // bare mark, transparent background, fixed to its light-mode ink color,
  // since a static .ico/.png can't evaluate prefers-color-scheme the way the
  // SVG `icon` below does). The implicit root /favicon.ico (bookmarks,
  // history — no <link> involved) can't carry a query, so that path relies
  // on the bytes alone; see scripts/wos382-build-icons.mjs.
  //
  // WOS-389 (v=3): the .ico was declared `rel="shortcut icon" sizes="16x16
  // 32x32 48x48"` — Chrome/Edge/Firefox prefer a `sizes` match over the
  // adaptive SVG `icon` below, so they picked the .ico (fixed light-mode
  // mark) over `icon.svg` (which already turns white in a dark-theme
  // browser) and the tab mark stayed dark-on-dark. Declaring the .ico as a
  // plain `rel="icon" sizes="32x32"` instead — no exact match to prefer —
  // lets those browsers fall through to the SVG; only browsers that can't
  // use an SVG favicon at all (old Safari/iOS) still resolve to the .ico.
  // Same binaries, only the declared size/rel and the cache-buster change —
  // no need to rerun wos382-build-icons.mjs for this.
  icon: {
    icon: { url: "/site/brand/wlabs/icon.svg?v=3", type: "image/svg+xml" },
    iconFallback: {
      url: "/site/brand/wlabs/favicon.ico?v=3",
      type: "image/x-icon",
      sizes: "32x32",
    },
    apple: { url: "/site/brand/wlabs/apple-touch-icon.png", type: "image/png" },
    manifest: "/site/brand/wlabs/manifest.webmanifest",
  },
  og: { gradient: ["#0A0D2E", "#12173F", "#1B2152"], accent: "#00D4FF", ink: "#FBF6EE" },
  email: { gradientFrom: "#2376E9", gradientTo: "#02C7D0" },
  social: {
    facebook: "https://www.facebook.com/wsoftlabs/",
    linkedin: "https://www.linkedin.com/company/w-labs-inc/posts/",
    instagram: "https://www.instagram.com/wsoftlabs/",
  },
};

// PLACEHOLDER brand — see this file's header + logo/icon/og comments. No
// vector mark, no light/dark pair, no real palette or social links exist
// for UEducation in this repo yet; the old Nuxt repo's raster
// public/images/logos/uedu.png (copied to public/site/brand/uedu/logo.png)
// stands in for every logo slot until real assets arrive (WOS-366 ticket
// notes this as a blocking design input, resolved for now as "ship with a
// placeholder, swap later" — a one-table edit, not a code change).
const UEDU: Brand = {
  id: "uedu",
  name: "UEducation",
  legalNameKo: "주식회사 유에듀케이션",
  shortNameKo: "유에듀케이션",
  businessId: "124-87-33297",
  ceo: null,
  contactEmail: "matt@ueducation.co.kr",
  canonicalOrigin: "https://ueducation.co.kr",
  bareHost: "ueducation.co.kr",
  hosts: ["ueducation.co.kr", "www.ueducation.co.kr", "uedu.wsoft.space"],
  refPrefix: "UE-",
  recipientEnvVar: "CONTACT_RECIPIENT_EMAIL_UEDU",
  logo: {
    primary: "/site/brand/uedu/logo.png",
    secondary: "/site/brand/uedu/logo.png",
    footer: "/site/brand/uedu/logo.png",
  },
  icon: {
    icon: { url: "/site/brand/uedu/favicon-256.png", type: "image/png" },
    iconFallback: { url: "/site/brand/uedu/favicon-32.png", type: "image/png" },
  },
  og: { gradient: ["#1A0F2E", "#2A1240", "#3A1850"], accent: "#FF7A45", ink: "#FBF6EE" },
  email: { gradientFrom: "#C2410C", gradientTo: "#F59E0B" },
};

export const BRANDS: Record<BrandId, Brand> = { wlabs: WLABS, uedu: UEDU };
export const DEFAULT_BRAND: Brand = WLABS;

/** All six production origins (https + each alias), for Payload's CSRF
 * allowlist — see deployOrigins.ts. */
export const BRAND_ORIGINS: readonly string[] = Object.values(BRANDS).flatMap((b) =>
  b.hosts.map((h) => `https://${h}`),
);

const HOST_TO_BRAND: Record<string, Brand> = Object.fromEntries(
  Object.values(BRANDS).flatMap((b) => b.hosts.map((h) => [h, b])),
);

/** Lowercase, strip a trailing dot and a :port, and take the first entry of
 * a comma-separated forwarded-host chain (proxies may append upstream hops). */
export function normalizeHost(raw: string | null | undefined): string {
  if (!raw) return "";
  const first = raw.split(",")[0]!.trim();
  const noPort = first.replace(/:\d+$/, "");
  return noPort.replace(/\.$/, "").toLowerCase();
}

export function isKnownBrandHost(raw: string | null | undefined): boolean {
  return normalizeHost(raw) in HOST_TO_BRAND;
}

/** Defaults to W Labs for localhost, Vercel previews, and any other unknown
 * or missing host — matches the ticket's domain map exactly. */
export function brandFromHost(raw: string | null | undefined): Brand {
  return HOST_TO_BRAND[normalizeHost(raw)] ?? DEFAULT_BRAND;
}

/** For /og's `?b=` query param — see og/route.tsx. Never trusts an arbitrary
 * string past the known id set, same default-on-miss contract as
 * brandFromHost. */
export function brandFromId(id: string | null | undefined): Brand {
  return (id && id in BRANDS ? BRANDS[id as BrandId] : undefined) ?? DEFAULT_BRAND;
}

// "W Labs" has to be a regex, not a split/join literal: content.generated.ts
// (the v3 harvest) spells every one of its 20 occurrences "W Labs" — a
// NON-BREAKING space (U+00A0), not a regular one, presumably carried over
// from a `&nbsp;` in the v3 HTML source meant to keep the two words from
// wrapping. A literal "W Labs" match misses every single one of them
// silently — confirmed against a live /legal/terms render before this regex
// was added. `[  ]` matches either spelling so hand-authored strings
// (plain space) and harvested ones (NBSP) both resolve.
const W_LABS_RE = /W[  ]Labs/g;

// Longest-match-first so "주식회사 더블유랩스" (which contains "더블유랩스")
// never partially replaces before the bare short form's own rule would also
// have matched the same span — order here guarantees both shapes resolve to
// the same, fully-substituted output regardless of which appears first in a
// given string.
function brandizeOne(brand: Brand, s: string): string {
  let out = s;
  out = out.split("https://wsoft.space").join(brand.canonicalOrigin);
  out = out.split("wsoft.space").join(brand.bareHost);
  out = out.split("387-87-03701").join(brand.businessId);
  out = out.split("더블유랩스").join(brand.shortNameKo);
  if (brand.ceo) {
    out = out.split("정원석").join(brand.ceo.ko);
    out = out.split("Matt Jung").join(brand.ceo.en);
  }
  out = out.replace(W_LABS_RE, brand.name);
  return out;
}

/**
 * Rewrites every W Labs identity token in `s` to the given brand's. A pure
 * no-op for the default brand — `brandizeText(DEFAULT_BRAND, s) === s`
 * always — so every W Labs-facing page stays byte-identical to before this
 * feature existed, and the full pre-existing e2e suite remains a valid
 * regression baseline for it.
 */
export function brandizeText(brand: Brand, s: string): string {
  if (brand.id === DEFAULT_BRAND.id) return s;
  return brandizeOne(brand, s);
}
