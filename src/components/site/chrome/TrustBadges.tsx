import Image from "next/image";
import type { SiteStrings } from "@/lib/site/dictionary";

type Props = { s: SiteStrings["chrome"]; variant: "footer" | "panel" };

// WOS-373: D-U-N-S Registered + Science Exchange Verified Supplier trust
// badges, requested for the footer (every page) and the Company/story panel,
// W Labs brand only — see Footer.tsx's and company/[panel]/page.tsx's own
// `brand.id === "wlabs"` gates (D-U-N-S 696568010 and the Science Exchange
// supplier status identify W Labs Inc. specifically, not UEducation).
//
// The Science Exchange storefront 302s to SSO login for an anonymous
// visitor — that's correct for its actual audience (logged-in SE buyers),
// not a bug in this link. See WOS-373's completion comment.
const SCIENCE_EXCHANGE_SUPPLIER_URL =
  "https://app.scienceexchange.com/s/account/001PK00000jaFORYA2/w-labs-inc";

// v2 shipped this same lookup-site link (WS-1125); the ticket's requested
// profiles.dunsregistered.com deep link still returns "Secure Profile …
// currently unavailable" as of 2026-11-05 (re-checked) — swap this constant
// when a working profile URL is confirmed.
const DUNS_LOOKUP_URL = "https://www.dunsregistered.com/";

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
      <a href={DUNS_LOOKUP_URL} target="_blank" rel="noopener noreferrer" aria-label={s.dunsBadgeAlt}>
        <Image src="/site/img/duns-badge.png" alt={s.dunsBadgeAlt} width={108} height={89} />
      </a>
    </div>
  );
}
