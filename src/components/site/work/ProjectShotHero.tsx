"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// WOS-358: click-to-zoom for a project case's hero capture, matching the
// Certifications page's lightbox (CertGrid.tsx) — same dialog mechanics
// (useState/openerRef/closeRef, Escape + backdrop-click + close-button
// dismissal, focus moved to the close button on open and back to the
// opener on close), reusing the same global `.lbox`/`.lbox-close` CSS
// (site.css). Not generalized into a shared component — CertGrid and
// InsightFigures already each carry their own copy for the same reason
// (see CertGrid.tsx's header comment); this is simplified to their flat
// shape (one `src`, not a thumb/full split) since the hero only ever
// shows one image, just small-inline vs. large-in-dialog.
type Props = {
  src: string;
  // WOS-383: the handoff's captures aren't a uniform canvas the way WOS-358's
  // single build script guaranteed (see content.ts's WOS383_SHOTS) — the
  // lightbox's full-size <Image> needs the asset's own intrinsic size.
  width: number;
  height: number;
  title: string;
  expandLabel: string;
  closeLabel: string;
};

export function ProjectShotHero({ src, width, height, title, expandLabel, closeLabel }: Props) {
  const [open, setOpen] = useState(false);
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
    setOpen(false);
    openerRef.current?.focus();
  }

  return (
    <>
      <button
        type="button"
        className="prod-visual pvis prod-visual-trigger"
        aria-label={expandLabel}
        onClick={(e) => {
          openerRef.current = e.currentTarget;
          setOpen(true);
        }}
      >
        <Image src={src} alt="" fill sizes="(min-width: 744px) 430px, 100vw" style={{ objectFit: "cover" }} />
      </button>
      {open && (
        <div
          className="lbox"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <button type="button" className="lbox-close" aria-label={closeLabel} onClick={close} ref={closeRef}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
          <figure>
            <Image src={src} width={width} height={height} alt="" sizes="94vw" />
            <figcaption>{title}</figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
