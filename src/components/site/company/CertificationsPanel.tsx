import type { Locale } from "@/lib/locale";
import type { SiteStrings } from "@/lib/site/dictionary";
import { REGISTRATIONS, CERTIFICATES } from "@/lib/site/certifications";
import { CertGrid } from "./CertGrid";

type Props = { locale: Locale; s: SiteStrings };

// WOS-381 (MVP-694): the Company › Certifications panel — the third-party
// registrations and the two Korean certificates, data from certifications.ts.
// Server component; only CertGrid's lightbox needs the client.
//
// The registrations are one tiled panel, the same treatment as the Inquiry
// page's project grid: 1px dividers (the grid gap over the panel colour),
// a category tab in each tile's corner, the whole tile an external link.
// Plain <img> for the seals — one's an SVG (the optimizer warns and can't
// improve it), and the PNG is already the largest file D&B serves.
export function CertificationsPanel({ locale, s }: Props) {
  const { chrome, certifications: certs } = s;

  return (
    <div className="panel wrap" style={{ paddingBlock: "var(--s3) var(--sec)" }}>
      <div className="section-head" style={{ marginBottom: "var(--s3)" }}>
        <div>
          <span className="eyebrow">{chrome.certs}</span>
          <h2 style={{ marginTop: 12, fontSize: "var(--fs-h2)" }}>{certs.certH2}</h2>
        </div>
        <p className="lead" style={{ fontSize: 16 }}>
          {certs.certLead}
        </p>
      </div>

      <h3 className="cert-h">{certs.regH}</h3>
      <div className="cert-reg">
        {REGISTRATIONS.map((r) => (
          <a className="cert-reg-tile" key={r.id} href={r.href} target="_blank" rel="noopener noreferrer">
            <p className="cert-reg-cat">{r.cat[locale]}</p>
            <span className="badge-plate">
              {/* Same badge as the footer/panel TrustBadges and the Home
                  trust strip — reuse their already-localized alt text rather
                  than a third, separately-maintained copy of the same label. */}
              <img
                src={r.img.src}
                alt={r.id === "scix" ? chrome.seBadgeAlt : chrome.dunsBadgeAlt}
                width={r.img.width}
                height={r.img.height}
              />
            </span>
            <div>
              <h4>{r.name}</h4>
              <p>{r.body[locale]}</p>
              <span className="pcat">{r.since[locale]}</span>
            </div>
          </a>
        ))}
      </div>

      <h3 className="cert-h">{certs.certH}</h3>
      <CertGrid
        items={CERTIFICATES.map((c) => ({
          id: c.id,
          name: c.name,
          koName: c.koName,
          body: c.body[locale],
          no: c.no,
          issued: c.issued[locale],
          valid: c.valid[locale],
          openLabel: c.openLabel[locale],
          thumb: c.thumb,
          full: c.full,
        }))}
        s={{
          no: certs.no,
          issued: certs.issued,
          valid: certs.valid,
          lightboxClose: certs.lightboxClose,
        }}
      />
    </div>
  );
}
