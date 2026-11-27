"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// WOS-383: a product page's "See it" section — four captioned stills,
// click-to-zoom. Dialog mechanics are ProjectShotHero.tsx's (itself copied
// from CertGrid.tsx's — see that file's header on why these aren't
// generalised into one shared component): Escape/backdrop/the close button
// dismiss, focus moves to the close button on open and back to the opening
// thumbnail on close, reusing the same global `.lbox`/`.lbox-close` CSS.
// Unlike ProjectShotHero (one image) this is a grid of four sharing a
// single lightbox — CertGrid.tsx's `open: item | null` shape, not four
// independent dialogs.
export type GalleryItem = { src: string; width: number; height: number; caption: string };

type Props = {
  items: GalleryItem[];
  expandLabel: string;
  closeLabel: string;
};

export function ProductGallery({ items, expandLabel, closeLabel }: Props) {
  const [open, setOpen] = useState<GalleryItem | null>(null);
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
      <div className="pg-grid">
        {items.map((item, i) => (
          <figure className="pg-item" key={i}>
            <button
              type="button"
              className="pg-btn"
              aria-label={expandLabel}
              onClick={(e) => {
                openerRef.current = e.currentTarget;
                setOpen(item);
              }}
            >
              {/* fill, not width/height: .pg-btn fixes the thumb's aspect
                  ratio via CSS (site.css), and the four stills aren't a
                  uniform ratio themselves (content.wos383.ts's GALLERY_SIZE),
                  so a fixed intrinsic box would stretch some of them. */}
              <Image src={item.src} alt="" fill sizes="(min-width: 900px) 25vw, 50vw" style={{ objectFit: "cover" }} />
            </button>
            <figcaption>{item.caption}</figcaption>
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
          <button type="button" className="lbox-close" aria-label={closeLabel} onClick={close} ref={closeRef}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
          <figure>
            <Image src={open.src} width={open.width} height={open.height} alt="" sizes="94vw" />
            <figcaption>{open.caption}</figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
