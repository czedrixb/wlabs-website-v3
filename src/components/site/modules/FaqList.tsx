"use client";

import { useState } from "react";
import { withLocale } from "@/lib/locale";
import type { Locale } from "@/lib/locale";

// The bare accordion list, split out of Faq.tsx (WOS-392) so the service
// product post template can reuse it without the home/inquiry chrome
// (the eyebrow row, the "ask us directly" link) Faq.tsx wraps it in. Same
// markup, same single-open-at-a-time state, same `.sp-faq2-mark` +/− mark —
// Faq.tsx now renders through this for both its variants.
export type FaqListItem = {
  id: string;
  question: string;
  answer: string;
  note?: string;
  ctas?: { href: string; label: string }[];
};

type Props = {
  locale: Locale;
  items: FaqListItem[];
  idBase: string;
  // WOS-392: product/service-post FAQs bump the question to 17px
  // (snippets/service-products.css's `.pfaq2 .sp-faq2-item b`) — passed as
  // an extra class on the list rather than a second component.
  className?: string;
  // Home/Contact's FAQ opens with everything collapsed (the default,
  // null); a service product post's FAQ opens with its first question
  // already expanded — the Figma mock and the handoff's own
  // faqList(items, uid, 0) both do this, so the post page passes 0 here.
  defaultOpenIndex?: number | null;
};

export function FaqList({ locale, items, idBase, className, defaultOpenIndex = null }: Props) {
  const [openIndex, setOpenIndex] = useState<number | null>(defaultOpenIndex);

  return (
    <div className={className ? `sp-faq2-list ${className}` : "sp-faq2-list"}>
      {items.map((item, i) => {
        const isOpen = openIndex === i;
        return (
          <div key={item.id} className={isOpen ? "sp-faq2-item is-open" : "sp-faq2-item"}>
            <button
              className="sp-faq2-q"
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${idBase}-${i}`}
              onClick={() => setOpenIndex(isOpen ? null : i)}
            >
              <b>{item.question}</b>
              <span className="sp-faq2-mark" aria-hidden="true" />
            </button>
            <div className="sp-faq2-body" id={`${idBase}-${i}`}>
              <div className="sp-collapse-in">
                <p>{item.answer}</p>
                {item.note && <p className="cap">{item.note}</p>}
                {item.ctas && (
                  <div className="sp-faq2-ctas">
                    {item.ctas.map((cta) => (
                      <a key={cta.href} className="link" href={withLocale(cta.href, locale)}>
                        {cta.label} →
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
