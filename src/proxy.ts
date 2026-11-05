import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { LOCALE_COOKIE, isSupportedLocale, negotiateLocale } from "@/lib/locale";
import { BRANDS, normalizeHost } from "@/lib/site/brand";

// WOS-372: the UEducation hosts serve the restored pre-V3 site out of
// public/legacy/, not this app. brand.ts is the single source of truth for
// which hosts those are; normalizeHost() already handles the comma-joined
// X-Forwarded-Host chain, a :port suffix and a trailing dot.
const UEDU_HOSTS: ReadonlySet<string> = new Set(BRANDS.uedu.hosts);

function isUeduHost(request: NextRequest): boolean {
  // X-Forwarded-Host first: production Apache's mod_proxy_http always sets
  // it, and the bare Host arriving here is 127.0.0.1:3001.
  const raw = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return UEDU_HOSTS.has(normalizeHost(raw));
}

// WOS-362: "/" used to hard-redirect to /ko (next.config.ts's own
// redirects() ran that before anything else ever saw the request). It now
// negotiates a destination instead: an explicit toggle choice (the
// LOCALE_COOKIE cookie, written by LangToggle.tsx on click) wins when
// present, otherwise the Accept-Language header decides via
// negotiateLocale() (Korean -> /ko, anything else -> /en — see that
// function's own comment for the no-header/"*"/malformed fallback).
//
// Scoped to "/" only (see the matcher below) — not a locale-prefix sweep
// over the whole site. Every other route already resolves under /ko or /en
// (src/app/(frontend)/[locale]/layout.tsx sets dynamicParams = false), so
// there is nothing else for this to decide, and narrowing the matcher this
// far keeps /admin, /api, Payload's own routes, _next/*, and every static
// asset completely untouched by construction rather than by a negative
// lookahead that has to remember all of those.
//
// This file MUST live at src/proxy.ts, not the repo root — Next resolves
// the proxy/middleware convention file relative to wherever app/ lives
// (src/app here), and silently ignores one at the wrong level.
export function proxy(request: NextRequest) {
  // WOS-372: "/" on a UEducation host is the restored v2 homepage, which has
  // no locale prefix at all — v2 switched language in place from a cookie /
  // Accept-Language and never changed the URL. So this must be decided BEFORE
  // the negotiation below, or the 307 to /ko would bounce a visitor straight
  // back out of the snapshot. (The matching /ko and /en -> / redirects live in
  // next.config.ts, which runs even earlier; together they would otherwise
  // form a loop.)
  //
  // This is also the one path a next.config.ts rewrite cannot take over: this
  // proxy owns "/" via its matcher below, and the proxy runs before
  // beforeFiles. Every other UEducation path is handled there instead, which
  // keeps this matcher narrow — see the note above about not putting the
  // proxy in front of every static asset on a t3.nano.
  if (isUeduHost(request)) {
    const response = NextResponse.rewrite(new URL("/legacy/index.html", request.url));
    // Next never emits Vary: Host or Vary: X-Forwarded-Host — its entire Vary
    // surface is the RSC router headers — so "/" returning different bytes per
    // host is invisible to any shared cache without this.
    response.headers.set("Vary", "X-Forwarded-Host");
    return response;
  }

  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isSupportedLocale(cookieLocale)
    ? cookieLocale
    : negotiateLocale(request.headers.get("accept-language"));

  const response = NextResponse.redirect(new URL(`/${locale}`, request.url), 307);
  // Two different things can change what this redirect returns for the same
  // URL — guard against a cache (CDN, or a future Apache mod_cache on the
  // prod vhost) serving one visitor's answer to another. no-store on top:
  // a 307 isn't cacheable by a compliant cache without explicit freshness
  // anyway, but this forecloses "I switched languages and the browser still
  // remembers the old answer for /" outright rather than relying on that.
  response.headers.set("Vary", "Accept-Language, Cookie");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  matcher: "/",
};
