import type { Bilingual } from "./content";
import { DUNS_PROFILE_URL } from "./duns";

// WOS-381 (MVP-694): the Company › Certifications page's data — the two
// third-party registrations and the two Korean certificates — plus the
// Science Exchange URLs. One module (duns.ts/legalDocs.ts convention) so the
// panel, the Home trust strip and the search index can't drift from each
// other. Type-only content.ts import + tiny duns.ts: safe to import from
// 'use client' components without dragging the v3 harvest into the bundle.
//
// English copy is verbatim from the v3 design build (wlabs-website-v3
// db24915's string table). KO fields hold the same English until Joseph's
// translator returns the copy (ticket note) — the certificates' own Korean
// names are the one exception, they ARE the original Korean.

// WOS-373: the storefront URL behind the footer/story TrustBadges. It 302s
// to SSO login for an anonymous visitor — correct for its actual audience
// (logged-in SE buyers), not a bug; see WOS-373's completion comment.
export const SCIENCE_EXCHANGE_SUPPLIER_URL =
  "https://app.scienceexchange.com/s/account/001PK00000jaFORYA2/w-labs-inc";

// WOS-381: what the new public-facing surfaces (Home trust strip, the
// Certifications registration tile) link instead — the SE homepage, so a
// first-time visitor doesn't land on a login wall. Once Matt provides the
// public W Labs supplier-page URL, swap this one value.
export const SCIENCE_EXCHANGE_LINK_URL = "https://www.scienceexchange.com";

export type Registration = {
  id: "scix" | "duns";
  /** corner category tab on the tile */
  cat: Bilingual;
  /** tile heading — issuer branding, untranslated by design */
  name: string;
  /** search-index row title, v3's own wording (differs from the tile heading) */
  searchTitle: string;
  body: Bilingual;
  since: Bilingual;
  href: string;
  /** rendered 84px wide in the 112×96 .badge-plate; width/height are the
      v3 markup's intrinsic-ratio hints */
  img: { src: string; alt: string; width: number; height: number };
};

export const REGISTRATIONS: Registration[] = [
  {
    id: "scix",
    cat: { en: "Life sciences marketplace", ko: "Life sciences marketplace" },
    name: "Science Exchange · Verified Supplier",
    searchTitle: "Science Exchange Verified Supplier",
    body: {
      en: "A verified supplier on Science Exchange, the R&D marketplace pharmaceutical and biotech organisations use to contract research suppliers.",
      ko: "A verified supplier on Science Exchange, the R&D marketplace pharmaceutical and biotech organisations use to contract research suppliers.",
    },
    since: { en: "Since March 2026", ko: "Since March 2026" },
    href: SCIENCE_EXCHANGE_LINK_URL,
    img: { src: "/site/img/scix-verified.svg", alt: "Science Exchange Verified Supplier", width: 84, height: 78 },
  },
  {
    id: "duns",
    cat: { en: "Global business registry", ko: "Global business registry" },
    name: "D-U-N-S® Registered",
    searchTitle: "D-U-N-S Registered · Dun & Bradstreet",
    body: {
      en: "Registered with Dun & Bradstreet, whose D-U-N-S® Number is how companies worldwide identify a supplier in procurement and credit checks.",
      ko: "Registered with Dun & Bradstreet, whose D-U-N-S® Number is how companies worldwide identify a supplier in procurement and credit checks.",
    },
    since: { en: "Since December 2025", ko: "Since December 2025" },
    href: DUNS_PROFILE_URL,
    img: { src: "/site/img/duns-badge.png", alt: "D-U-N-S Registered", width: 84, height: 69 },
  },
];

export type Certificate = {
  id: "rnd" | "venture";
  /** English name — also the lightbox caption (v3 captions with the h4) */
  name: string;
  /** the certificate's own Korean name — real Korean, not awaiting translation */
  koName: string;
  body: Bilingual;
  no: string;
  issued: Bilingual;
  valid: Bilingual;
  /** aria-label for the click-to-enlarge thumbnail button */
  openLabel: Bilingual;
  /** images from wlabs-website-v3 tools/make-cert-images.py — the full scan
      with the barcode strip cropped off, business registration number kept
      (decided 2026-11-16; the originals never enter a repo) */
  thumb: { src: string; width: number; height: number };
  full: { src: string; width: number; height: number };
};

export const CERTIFICATES: Certificate[] = [
  {
    id: "rnd",
    name: "Certificate of Corporate R&D Center",
    koName: "기업부설연구소 인정서",
    body: {
      en: "Recognises W Labs’ in-house research centre under the Ministry of Science and ICT. Issued by the Korea Industrial Technology Association (KOITA).",
      ko: "Recognises W Labs’ in-house research centre under the Ministry of Science and ICT. Issued by the Korea Industrial Technology Association (KOITA).",
    },
    no: "2026111509",
    issued: { en: "20 April 2026", ko: "20 April 2026" },
    valid: { en: "29 August 2028", ko: "29 August 2028" },
    openLabel: {
      en: "Enlarge the Certificate of Corporate R&D Center",
      ko: "Enlarge the Certificate of Corporate R&D Center",
    },
    thumb: { src: "/site/img/cert-rnd-center-thumb.webp", width: 480, height: 606 },
    full: { src: "/site/img/cert-rnd-center.webp", width: 1242, height: 1567 },
  },
  {
    id: "venture",
    name: "Certificate of Venture Enterprise",
    koName: "벤처기업확인서",
    body: {
      en: "Confirms W Labs as a venture enterprise of the Innovation Growth type. Issued by the Venture Enterprise Confirmation Agency of the Korea Venture Business Association.",
      ko: "Confirms W Labs as a venture enterprise of the Innovation Growth type. Issued by the Venture Enterprise Confirmation Agency of the Korea Venture Business Association.",
    },
    no: "20260305030004",
    issued: { en: "5 March 2026", ko: "5 March 2026" },
    valid: { en: "4 March 2029", ko: "4 March 2029" },
    openLabel: {
      en: "Enlarge the Certificate of Venture Enterprise",
      ko: "Enlarge the Certificate of Venture Enterprise",
    },
    thumb: { src: "/site/img/cert-venture-thumb.webp", width: 480, height: 612 },
    full: { src: "/site/img/cert-venture.webp", width: 1239, height: 1580 },
  },
];
