"use client";

import { useEffect } from "react";

/**
 * WOS-387: on mobile the tab bar pill and the floating language toggle sit
 * over the page's bottom edge — exactly where the on-screen keyboard pushes
 * the focused field. While the visitor is typing into a page-level text
 * control, both bars yield (`is-typing` on <body>; the CSS that acts on it
 * lives in site.css's <744px block, so desktop never changes).
 *
 * Checkboxes, radios and the tuner's range dials raise no keyboard and are
 * excluded, as is the contact sheet: it renders outside <main> and overlays
 * both bars at z-80 with its own safe-area padding.
 */
const TYPING_SELECTOR =
  "main input:not([type=checkbox]):not([type=radio]):not([type=range]), main select, main textarea";

export function KeyboardChrome() {
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    function onFocusIn(e: FocusEvent) {
      if (!(e.target instanceof Element) || !e.target.matches(TYPING_SELECTOR)) return;
      clearTimeout(t);
      document.body.classList.add("is-typing");
    }
    function onFocusOut(e: FocusEvent) {
      if (!(e.target instanceof Element) || !e.target.matches(TYPING_SELECTOR)) return;
      // The 150ms hold absorbs the blur→focus hop between fields (Tab,
      // tap-the-next-field, the submit handler focusing the first invalid
      // field) so the bars don't flicker back between keystrokes.
      clearTimeout(t);
      t = setTimeout(() => document.body.classList.remove("is-typing"), 150);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      clearTimeout(t);
      document.body.classList.remove("is-typing");
    };
  }, []);

  return null;
}
