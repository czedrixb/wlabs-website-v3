import type { Metadata } from "next";
import type { Locale } from "@/lib/locale";
import { resolveLocale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { siteMetadata } from "@/lib/site/metadata";
import { siteShare, siteShareCard } from "@/lib/site/share";
import { siteBrand } from "@/lib/site/brand.server";
import { Hero } from "@/components/site/home/Hero";
import { ProofBand } from "@/components/site/home/ProofBand";
import { TrustStrip } from "@/components/site/home/TrustStrip";
import { ServiceProductsPreview } from "@/components/site/home/ServiceProductsPreview";
import { Field } from "@/components/site/modules/Field";
import { Band } from "@/components/site/modules/Band";
import { Faq } from "@/components/site/modules/Faq";
import { CtaPanel } from "@/components/site/modules/CtaPanel";
import { ProjectStrip } from "@/components/site/work/ProjectStrip";
import { CompanyTeaser } from "@/components/site/company/CompanyTeaser";
import { buildSnippetPool } from "@/lib/site/snippetPool";

type Props = { params: Promise<{ locale: string }> };

// WOS-346: the hero's snippet pool now includes AISEN insight titles, so
// Home is ISR on the same 60s window as the data cache — without this the
// pool would freeze at build time and never pick up a newly published post.
export const revalidate = 60;

// No title/description override — (site)/layout.tsx's own generateMetadata
// already covers Home, this only adds the canonical/hreflang alternates.
//
// WOS-363: `share` has to be repeated here even though the layout above
// already sets it. Next replaces `openGraph` per segment rather than
// deep-merging its fields, so this siteMetadata() call — which exists for the
// canonical/alternates — would otherwise drop the layout's bilingual card and
// fall back to Next backfilling og:title from the resolved (Korean-only)
// <title>. That backfill is exactly the bug this ticket is about: the bare
// https://wsoft.space/ link every bot unfurls resolves to this page.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = resolveLocale(localeParam);
  const brand = siteBrand;
  return siteMetadata({
    locale,
    path: "/",
    share: siteShare(brand),
    ogImage: siteShareCard(locale, brand),
  });
}

// WOS-314 Milestone 1 shipped Hero, mod-field (the dark proof band) and
// mod-band (services); WOS-332 added the project strip and company teaser;
// WOS-336 completes v3's section order (index.html:2314/2424) with the
// products 3-card preview after Band and the closing "다음 단계" CTA panel
// after the FAQ. Work/Company/Contact themselves are ported separately
// (see their own route files).
export default async function HomePage({ params }: Props) {
  const { locale: localeParam } = await params;
  const locale: Locale = resolveLocale(localeParam);
  const s = siteT(locale);
  const snippetPool = await buildSnippetPool(locale);

  return (
    <>
      <Hero locale={locale} s={s.home} pool={snippetPool} />
      <Field dark>
        <ProofBand s={s.proof}>
          {/* WOS-381: the "Trusted and verified" strip — W Labs brand only
              (the badges identify W Labs Inc. specifically), same gate as
              Footer's TrustBadges. siteBrand is the build-time constant, so
              this stays WOS-378-static-prerender-safe. */}
          {siteBrand.id === "wlabs" && (
            <TrustStrip
              locale={locale}
              s={s.proof}
              seBadgeAlt={s.chrome.seBadgeAlt}
              dunsBadgeAlt={s.chrome.dunsBadgeAlt}
            />
          )}
        </ProofBand>
      </Field>
      <Band locale={locale} s={s.band} />
      {/* WOS-392: replaces the old Products 3-card preview — the 5
          platforms (UNDULIX/WIZ/BrainArch/우리家/Willy) stay reachable via
          the Work panel's own "Our products" row instead of Home. */}
      <ServiceProductsPreview locale={locale} />
      <ProjectStrip locale={locale} s={s.home} />
      <CompanyTeaser locale={locale} s={s.home} />
      <Faq locale={locale} s={s.faq} />
      <div className="wrap" style={{ paddingBottom: "var(--sec)" }}>
        <CtaPanel
          locale={locale}
          eyebrow={s.home.ctaEyebrow}
          h2={s.home.ctaH2}
          primary={{ label: s.home.ctaDiscuss, topic: "general" }}
          ghost={{ label: s.home.ctaNews, topic: "newsletter" }}
        />
      </div>
    </>
  );
}
