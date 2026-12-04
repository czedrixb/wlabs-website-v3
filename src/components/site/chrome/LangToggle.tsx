"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Locale } from "@/lib/locale";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, withLocale } from "@/lib/locale";
import type { SiteStrings } from "@/lib/site/dictionary";
import { useLangTargets } from "./LangTargetContext";
import { rememberAnchor } from "./LangScrollRestore";

type Props = { locale: Locale; s: SiteStrings["chrome"] };

/**
 * The language toggle floats over the page at a fixed resting offset.
 * WOS-390: it used to dock itself above .foot-legal at the very bottom
 * (langDock()'s scroll handler), but once WOS-373 put the trust-badge row
 * right above the legal lines the docked pill landed on the badges — and
 * above the badges sits the social row, so there is no slot inside the
 * footer a 40px pill can dock into. The footer now reserves the pill's
 * resting band in its own bottom padding instead (site.css, mobile +
 * ≥744px footer rules), so the toggle never has to move at all.
 */
export function LangToggle({ locale, s }: Props) {
  const pathname = usePathname();
  const elRef = useRef<HTMLDivElement | null>(null);

  // WOS-387: on mobile the toggle floats over the page's bottom-left — on
  // /contact that is the single-column inquiry form, so it sat on top of the
  // email input. While any page form is on screen the toggle yields (is-shy;
  // the CSS acting on it lives in site.css's <744px block, so desktop keeps
  // its toggle).
  // `main form.form` is only the inquiry form — not the tuner's range dials
  // and not the sheet, which renders outside <main> over the toggle anyway.
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const forms = document.querySelectorAll("main form.form");
    if (forms.length === 0) return;
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) seen.add(en.target);
        else seen.delete(en.target);
      }
      el.classList.toggle("is-shy", seen.size > 0);
    });
    forms.forEach((f) => io.observe(f));
    return () => {
      io.disconnect();
      el.classList.remove("is-shy");
    };
  }, [pathname]);

  const targets = useLangTargets();

  // WOS-362: a deliberate toggle click is the only thing that writes this —
  // an ordinary page view never does. "/" reads it in src/proxy.ts to skip
  // Accept-Language negotiation on a later visit. No `Secure`: this is a
  // non-sensitive UI preference, not a credential, and a Secure cookie is
  // silently dropped on the http://127.0.0.1 origin e2e runs against.
  const rememberChoice = (target: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
  };

  const prefix = `/${locale}`;
  const rel = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname;
  // WOS-346: a page can override where its other-language version lives
  // (AISEN posts publish each language independently, possibly under a
  // different slug). An explicit href wins; `null` means "no such version"
  // and falls back to that locale's insights list rather than a 404; pages
  // that set nothing keep the plain prefix swap.
  const hrefFor = (target: Locale) => {
    const t = targets[target];
    if (typeof t === "string") return t;
    if (t === null) return withLocale("/company/insights", target);
    return `/${target}${rel === "" ? "" : rel}`;
  };

  // WOS-383: keep the reader's place across the switch — scroll={false}
  // stops Next.js's default scroll-to-top, rememberAnchor records where to
  // land, RestoreLangScroll (rendered once in the [locale] layout) reads it
  // back once the other language has rendered. Only when the target is
  // actually a different locale — switching to the language already shown
  // is a no-op click, not a navigation.
  const switchTo = (target: Locale) => {
    rememberChoice(target);
    if (target !== locale) rememberAnchor(hrefFor(target));
  };

  return (
    <div ref={elRef} className="lang lang-float" role="group" aria-label={s.langGroup}>
      <Link href={hrefFor("en")} aria-pressed={locale === "en"} lang="en" scroll={false} onClick={() => switchTo("en")}>
        EN
      </Link>
      <Link href={hrefFor("ko")} aria-pressed={locale === "ko"} lang="ko" scroll={false} onClick={() => switchTo("ko")}>
        KO
      </Link>
    </div>
  );
}
