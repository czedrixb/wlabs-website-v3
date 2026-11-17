import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Locale } from "@/lib/locale";
import { isSupportedLocale, resolveLocale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { siteOpenGraphDefaults } from "@/lib/site/metadata";
import { siteShare, siteShareCard } from "@/lib/site/share";
import { siteBrand } from "@/lib/site/brand.server";
import { SiteChrome } from "@/components/site/chrome/SiteChrome";
import "@/styles/site.css";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

// Overrides the shared [locale] root layout's metadata for every route in
// this group — (blog) has its own generateMetadata now too (WOS-335), so
// neither group depends on being the other's fallback. legal2 is v3's own
// tagline ("성장과 디지털 전환의 파트너" / "Partner for growth and digital
// transformation") — the same string Footer.tsx already renders, reused
// here rather than a separate title-only key.
//
// WOS-343: spreads siteOpenGraphDefaults so a leaf page that defines no
// generateMetadata of its own (company/page.tsx, work/page.tsx — their own
// [panel] siblings DO call siteMetadata and replace this wholesale) still
// carries metadataBase + openGraph + twitter instead of nothing at all.
//
// WOS-363: whatever lands here gets the bilingual share card through
// `share`. Today that's a safety net rather than a live path — company/ and
// work/ index both redirect to a [panel] route that calls siteMetadata
// itself — but it keeps the group's fallback consistent with its leaves
// instead of quietly emitting a Korean-only card for the next page added
// without a generateMetadata of its own. title/description above are
// untouched and stay single-locale: the tab and the search result follow the
// visitor's language, and only the shared card, which one cached unfurl has
// to serve to everyone, carries both.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = resolveLocale(localeParam);
  const { chrome } = siteT(locale);
  const brand = siteBrand;
  return {
    title: `${brand.name} — ${chrome.legal2}`,
    description: chrome.legal2,
    // WOS-366: siteOpenGraphDefaults() is now async — spreading a Promise
    // type-checks to `{}` with no TS error, so this has to be
    // `...(await ...)`, not `...siteOpenGraphDefaults(...)`.
    // WOS-382: icons used to be set here too — moved into
    // siteOpenGraphDefaults() itself, since this is one of its only two
    // callers and both repeated the same block verbatim.
    ...(await siteOpenGraphDefaults({
      locale,
      description: chrome.legal2,
      share: siteShare(brand),
      ogImage: siteShareCard(locale, brand),
    })),
  };
}

// The v3 site's own chrome — header/masthead/tab bar/footer/language float,
// via the shared <SiteChrome> (src/components/site/chrome/SiteChrome.tsx),
// which the (blog) group's own layout now also wraps its pages in (WOS-335).
// The site.css import above stays in each calling layout rather than moving
// into SiteChrome itself, so Next's per-segment CSS loading still
// attributes the stylesheet to whichever route group is actually rendering.
export default async function SiteLayout({ children, params }: Props) {
  const { locale: localeParam } = await params;
  // WOS-355: moved down from the frontend root layout. A layout.tsx's own
  // not-found.tsx sibling can't catch a throw from that same layout (the
  // boundary is nested inside it, same as error.js) — this one is caught by
  // the PARENT segment's boundary instead: src/app/(frontend)/[locale]/not-found.tsx,
  // which supplies its own SiteChrome since this layout never ran. See that
  // file and src/app/(frontend)/[locale]/layout.tsx.
  if (!isSupportedLocale(localeParam)) notFound();
  const locale: Locale = resolveLocale(localeParam);

  return <SiteChrome locale={locale}>{children}</SiteChrome>;
}
