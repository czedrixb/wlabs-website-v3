import type { Locale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { getBrand, canonicalOrigin } from "@/lib/site/brand.server";
import { CHIP_TIPS, TOPICS } from "@/lib/site/content";
import { Header } from "./Header";
import { Masthead } from "./Masthead";
import { TabBar } from "./TabBar";
import { Footer } from "./Footer";
import { LangToggle } from "./LangToggle";
import { LangTargetProvider } from "./LangTargetContext";
import { LogoSprite } from "./LogoSprite";
import { Toaster } from "./Toaster";
import { OrganizationJsonLd } from "./OrganizationJsonLd";
import { ContactSheet } from "@/components/site/contact/ContactSheet";
import { TipboxHost } from "@/components/site/modules/TipboxHost";

type Props = { locale: Locale; children: React.ReactNode };

// WOS-335: the v3 site's chrome, extracted out of (site)/layout.tsx so both
// (site) AND (blog) can wrap their pages in it. Ordering is load-bearing —
// LangToggle docks itself against `footer .foot-legal` and Masthead calls
// parkAboveFooter() over `.header` — so this is a shared component rather
// than JSX copied into two layouts, which would risk the two drifting apart.
//
// Server component: only Header/Masthead/TabBar/LangToggle are 'use client'
// themselves; this wrapper just arranges them and needs no browser APIs.
//
// Does NOT import "@/styles/site.css" — that import stays in each calling
// layout so Next's per-segment CSS loading still attributes the stylesheet
// to whichever route group is actually rendering it.
//
// WOS-366: async — resolves the request's brand (and its canonical origin)
// once here via brand.server.ts's cache()d helpers, then fans both out to
// every chrome piece that needs identity, rather than each one re-reading
// headers() itself.
export async function SiteChrome({ locale, children }: Props) {
  const s = siteT(locale);
  const chrome = s.chrome;
  const [brand, origin] = await Promise.all([getBrand(), canonicalOrigin()]);

  return (
    // WOS-346: LangTargetProvider is a client component with server children
    // — fine across the RSC boundary — so a page under <main> can point the
    // floating LangToggle at the right other-language URL (AISEN posts whose
    // translation has its own slug, or doesn't exist). See LangTargetContext.
    <LangTargetProvider>
    <div>
      {/* First in the tree so #logo-icon-* symbols exist before any <use>
          referencing them (Hero's dp-mark, the CTA panels' watermark). */}
      <LogoSprite />
      <OrganizationJsonLd locale={locale} description={chrome.legal2} brand={brand} origin={origin} />
      <a className="skip" href="#main">
        {chrome.skip}
      </a>
      <Header locale={locale} s={chrome} brand={brand} />
      <Masthead locale={locale} brand={brand} />
      <main id="main">{children}</main>
      <Footer locale={locale} brand={brand} />
      <TabBar locale={locale} s={chrome} />
      <LangToggle locale={locale} s={chrome} />
      {/* WOS-336 singletons: the [data-contact] sheet, the toast, and the
          chip-glossary tooltip — one instance each for the whole page. */}
      <ContactSheet locale={locale} s={s.sheet} topics={TOPICS} />
      <Toaster />
      <TipboxHost tips={CHIP_TIPS.map((t) => ({ term: t.term, tip: locale === "en" ? t.tip.en : t.tip.ko }))} />
    </div>
    </LangTargetProvider>
  );
}
