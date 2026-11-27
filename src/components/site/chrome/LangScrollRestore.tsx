"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

// WOS-383: the EN/KO switch keeps the reader's place — ported from the
// handoff's snippets/LangSwitch.tsx. That snippet assumed a `[lang]` segment
// and a plain <Link> pair it meant to replace wholesale; this repo's switch
// (LangToggle.tsx) already does more (the wsoft_locale cookie, per-page
// counterpart URLs via LangTargetContext for AISEN posts), so only the two
// mechanics are ported here rather than the whole component:
//   1. `scroll={false}` on LangToggle's <Link>s (applied there directly).
//   2. `rememberAnchor()`, called from LangToggle's onClick before
//      navigating, and `RestoreLangScroll`, rendered once in the [locale]
//      layout to read it back after the other language renders.
//
// Without this, Next.js's default scroll-to-top on navigation sends the
// reader back to the hero on every language switch, even mid-article.
// Korean and English text wrap differently, so the two languages' pages
// aren't the same height — anchoring to the heading the reader had just
// passed (not a raw scrollY number) is what lands on the same content.
const KEY = "wl-lang-anchor";
const HEADINGS = "main h1, main h2, main h3";

export function rememberAnchor(targetPath: string) {
  const hs = Array.from(document.querySelectorAll<HTMLElement>(HEADINGS));
  let index = -1;
  for (let i = 0; i < hs.length; i++) {
    if (hs[i].getBoundingClientRect().top <= 1) index = i;
    else break;
  }
  const offset = index >= 0 ? -hs[index].getBoundingClientRect().top : window.scrollY;
  sessionStorage.setItem(KEY, JSON.stringify({ path: targetPath, index, offset }));
}

export function RestoreLangScroll() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { path: string; index: number; offset: number };
    if (saved.path !== pathname) return;
    sessionStorage.removeItem(KEY);
    const restore = () => {
      const hs = Array.from(document.querySelectorAll<HTMLElement>(HEADINGS));
      const h = saved.index >= 0 ? hs[saved.index] : null;
      const top = h ? h.getBoundingClientRect().top + window.scrollY + saved.offset : saved.offset;
      window.scrollTo({ top, behavior: "instant" as ScrollBehavior });
    };
    restore();
    // late images and fonts can move the page; settle once more
    requestAnimationFrame(() => requestAnimationFrame(restore));
  }, [pathname]);
  return null;
}
