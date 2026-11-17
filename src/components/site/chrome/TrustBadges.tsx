import Image from "next/image";
import type { SiteStrings } from "@/lib/site/dictionary";
import { DUNS_PROFILE_URL } from "@/lib/site/duns";
import { SCIENCE_EXCHANGE_SUPPLIER_URL } from "@/lib/site/certifications";

type Props = { s: SiteStrings["chrome"]; variant: "footer" | "panel" };

// WOS-373: D-U-N-S Registered + Science Exchange Verified Supplier trust
// badges, requested for the footer (every page) and the Company/story panel,
// W Labs brand only — see Footer.tsx's and company/[panel]/page.tsx's own
// `brand.id === "wlabs"` gates (D-U-N-S 696568010 and the Science Exchange
// supplier status identify W Labs Inc. specifically, not UEducation).
//
// WOS-381 moved SCIENCE_EXCHANGE_SUPPLIER_URL to certifications.ts — the
// new Certifications surfaces link the SE homepage instead (the storefront
// 302s to SSO login for an anonymous visitor; correct for its actual
// audience, see WOS-373's completion comment), and this shipped surface
// keeps the storefront link it has had since WOS-373.

// WOS-380: v2/WOS-373's dunsregistered.com lookup-site fallback is retired
// now that W Labs Inc. has a public D&B Business Directory profile —
// DUNS_PROFILE_URL (src/lib/site/duns.ts) points there instead.
export function TrustBadges({ s, variant }: Props) {
  return (
    <div className={`trust-badges trust-badges-${variant}`} aria-label={s.trustBadgesLabel}>
      <a
        href={SCIENCE_EXCHANGE_SUPPLIER_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={s.seBadgeAlt}
      >
        <Image
          src="/site/img/science-exchange-badge.png"
          alt={s.seBadgeAlt}
          width={96}
          height={89}
        />
      </a>
      <a href={DUNS_PROFILE_URL} target="_blank" rel="noopener noreferrer" aria-label={s.dunsBadgeAlt}>
        <Image src="/site/img/duns-badge.png" alt={s.dunsBadgeAlt} width={108} height={89} />
      </a>
    </div>
  );
}
