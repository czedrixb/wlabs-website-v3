import type { Locale } from "@/lib/locale";
import type { Brand } from "@/lib/site/brand";

type Props = { locale: Locale; description: string; brand: Brand; origin: string };

// WOS-334: a minimal Organization JSON-LD block, rendered once by
// SiteChrome for every site route. Deliberately thin — no `address`,
// `sameAs` or `taxID`/D-U-N-S: the dictionary's own `chrome.legalAddr`
// string says those are "to be added once confirmed" (see
// src/lib/site/dictionary.generated.ts), and inventing structured data for
// unconfirmed values would be worse than omitting the fields.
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
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
