"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// WOS-381: the two certificate cards + the click-to-enlarge lightbox on
// Company › Certifications. The dialog mechanics are InsightFigures.tsx's
// (WOS-342) — Escape/backdrop/the close button dismiss, focus moves to the
// close button on open and returns to the opening thumbnail — reusing the
// same global .lbox CSS; the rail component itself isn't generalised because
// it's coupled to the .ins-figs grid column and the insights strings slice.
// v3 db24915's one lightbox tweak carries over: a certificate opens its
// full-size copy (data-full there, `full` here) captioned with the card's
// own title.
//
// Props arrive locale-resolved from the server (CertificationsPanel), so
// only the active language's strings enter the client bundle.
export type ResolvedCert = {
  id: string;
  /** card heading — also the lightbox caption */
  name: string;
  /** the certificate's own Korean name, rendered lang="ko" */
  koName: string;
  body: string;
  no: string;
  issued: string;
  valid: string;
  openLabel: string;
  thumb: { src: string; width: number; height: number };
  full: { src: string; width: number; height: number };
};

type Props = {
  items: ResolvedCert[];
  s: { no: string; issued: string; valid: string; lightboxClose: string };
};

export function CertGrid({ items, s }: Props) {
  const [open, setOpen] = useState<ResolvedCert | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(null);
    openerRef.current?.focus();
    openerRef.current = null;
  }

  return (
    <>
      <div className="cert-grid">
        {items.map((c) => (
          <figure className="card cert" key={c.id}>
            <button
              type="button"
              className="cert-thumb"
              aria-label={c.openLabel}
              onClick={(e) => {
                openerRef.current = e.currentTarget;
                setOpen(c);
              }}
            >
              {/* local webp from make-cert-images.py — a 480px-wide thumb
                  for a ≤220px slot, so the optimizer stays on (unlike
                  InsightFigures' absolute AISEN URLs). */}
              <Image src={c.thumb.src} width={c.thumb.width} height={c.thumb.height} alt="" sizes="220px" />
            </button>
            <figcaption>
              <h4>{c.name}</h4>
              <span className="cert-ko" lang="ko">
                {c.koName}
              </span>
              <p>{c.body}</p>
              <dl className="cert-facts">
                <div>
                  <dt>{s.no}</dt>
                  <dd>{c.no}</dd>
                </div>
                <div>
                  <dt>{s.issued}</dt>
                  <dd>{c.issued}</dd>
                </div>
                <div>
                  <dt>{s.valid}</dt>
                  <dd>{c.valid}</dd>
                </div>
              </dl>
            </figcaption>
          </figure>
        ))}
      </div>
      {open && (
        <div
          className="lbox"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <button type="button" className="lbox-close" aria-label={s.lightboxClose} onClick={close} ref={closeRef}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
          <figure>
            <Image src={open.full.src} width={open.full.width} height={open.full.height} alt="" sizes="94vw" />
            <figcaption>{open.name}</figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
