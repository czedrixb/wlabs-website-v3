import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { LOCALE_COOKIE, isSupportedLocale, negotiateLocale } from "@/lib/locale";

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
