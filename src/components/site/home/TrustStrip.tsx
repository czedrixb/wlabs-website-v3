import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { SiteStrings } from "@/lib/site/dictionary";
import { DUNS_PROFILE_URL } from "@/lib/site/duns";
import { SCIENCE_EXCHANGE_LINK_URL } from "@/lib/site/certifications";

type Props = {
  locale: Locale;
  s: SiteStrings["proof"];
  /** WOS-373's already-localized badge labels (chrome.seBadgeAlt/dunsBadgeAlt)
      — reused here rather than a second, English-only alt for the same two
      badges the footer/panel TrustBadges already describe. */
  seBadgeAlt: string;
  dunsBadgeAlt: string;
};

// WOS-381 (MVP-694): the "Trusted and verified" strip appended inside Home's
// dark proof band — rendered as ProofBand's children so it shares the band's
// .wrap (the strip's border-top spans the proof column, v3 db24915's own
// DOM). Server component: nothing here animates, ProofBand stays the band's
// only client piece. W Labs brand only — gated at the page.tsx call site,
// same reasoning as Footer's TrustBadges gate.
//
// The issuer badges sit on white plates so they keep their own colours on
// the navy, as the issuers ask. Both links open in a new tab: D-U-N-S to the
// W Labs D&B profile, Science Exchange to the homepage until Matt provides
// the public supplier-page URL (certifications.ts). Plain <img>, not
// next/image — one's an SVG (the optimizer warns and can't improve it), and
// the PNG is already the largest file D&B serves (118×97), drawn 1:1.
export function TrustStrip({ locale, s, seBadgeAlt, dunsBadgeAlt }: Props) {
  return (
    <div className="trust-strip">
      <div className="trust-copy">
        <span className="eyebrow">{s.trustEyebrow}</span>
        <h3>{s.trustH}</h3>
        <p>{s.trustP}</p>
        <Link className="trust-link" href={withLocale("/company/certifications", locale)}>
          {s.trustLink} →
        </Link>
      </div>
      <div className="trust-plates">
        <a
          className="trust-badge"
          href={SCIENCE_EXCHANGE_LINK_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src="/site/img/scix-verified.svg" alt={seBadgeAlt} width={118} height={110} />
        </a>
        <a className="trust-badge" href={DUNS_PROFILE_URL} target="_blank" rel="noopener noreferrer">
          <img src="/site/img/duns-badge.png" alt={dunsBadgeAlt} width={118} height={97} />
        </a>
      </div>
    </div>
  );
}
