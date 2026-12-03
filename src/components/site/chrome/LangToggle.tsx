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
 * The language toggle floats over the page, which is right everywhere
 * except the very bottom, where at its usual offset it would land on top
 * of the legal lines. Ported from langDock(): it docks into the footer's
 * own margin above .foot-legal's hairline instead, stopping exactly where
 * its own bottom edge would cross it.
 */
export function LangToggle({ locale, s }: Props) {
  const pathname = usePathname();
  const elRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    let queued = false;
    function place() {
      queued = false;
      const leg = document.querySelector<HTMLElement>("footer .foot-legal");
      el!.style.bottom = "";
      if (!leg) return;
      const rest = parseFloat(getComputedStyle(el!).bottom) || 0;
      const top = leg.getBoundingClientRect().top;
      const dock = window.innerHeight - top + 14;
      if (dock > rest) el!.style.bottom = `${dock}px`;
    }
    function ask() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(place);
    }
    ask();
    const t = setTimeout(place, 400);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      clearTimeout(t);
    };
  }, [pathname]);

  // WOS-387: on mobile the toggle floats over the page's bottom-left — on
  // /contact that is the single-column inquiry form, so it sat on top of the
  // email input. While any page form is on screen the toggle yields (is-shy;
  // the CSS acting on it lives in site.css's <744px block, so desktop keeps
  // its toggle). Class-based, so it never fights place()'s inline bottom.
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
