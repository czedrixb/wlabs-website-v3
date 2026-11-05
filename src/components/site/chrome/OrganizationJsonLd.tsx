import type { Locale } from "@/lib/locale";
import type { Brand } from "@/lib/site/brand";

type Props = { locale: Locale; description: string; brand: Brand; origin: string };

// WOS-334: a minimal Organization JSON-LD block, rendered once by
// SiteChrome for every site route. Deliberately thin — still no `address`
// or `sameAs`: this ticket only confirmed the D-U-N-S number, not a street
// address or verified social profile list, and inventing structured data
// for those would still be worse than omitting the fields.
//
// WOS-373: D-U-N-S 696568010 is now confirmed (seal + D&B profile PDF
// received 2026-11-05), so it's included below as a schema.org
// `identifier` — W Labs brand only, since the number identifies W Labs
// Inc. specifically, not UEducation (same gating as TrustBadges.tsx).
//
// WOS-366: brand/origin come from SiteChrome (which resolves them once per
// request via brand.server.ts) rather than this component reading them
// itself, so a UEducation visitor's JSON-LD names UEducation, not W Labs.
export function OrganizationJsonLd({ locale, description, brand, origin }: Props) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: brand.name,
    url: origin,
    logo: `${origin}${brand.logo.primary}`,
    description,
    inLanguage: locale,
    ...(brand.id === "wlabs"
      ? { identifier: { "@type": "PropertyValue", propertyID: "D-U-N-S", value: "696568010" } }
      : {}),
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
