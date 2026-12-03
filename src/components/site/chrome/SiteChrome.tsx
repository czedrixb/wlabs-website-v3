import type { Locale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { siteBrand, siteOrigin } from "@/lib/site/brand.server";
import { CHIP_TIPS, TOPICS } from "@/lib/site/content";
import { Header } from "./Header";
import { Masthead } from "./Masthead";
import { TabBar } from "./TabBar";
import { Footer } from "./Footer";
import { LangToggle } from "./LangToggle";
import { KeyboardChrome } from "./KeyboardChrome";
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
// WOS-366: resolves brand (and its canonical origin) once here, then fans
// both out to every chrome piece that needs identity.
//
// WOS-378: reads the build-time siteBrand/siteOrigin constants, not the
// request-time getBrand()/canonicalOrigin() this used to call — those read
// headers(), and a headers() call anywhere in a route's render tree opts the
// whole route out of static generation. SiteChrome is rendered by every page
// under (site) and (blog), so that one call was silently defeating
// generateStaticParams on company/[panel] and legal/[doc]. See
// brand.server.ts's header comment for why a constant is correct here.
export function SiteChrome({ locale, children }: Props) {
  const s = siteT(locale);
  const chrome = s.chrome;
  const brand = siteBrand;
  const origin = siteOrigin;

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
      {/* WOS-387: body.is-typing while a page text control is focused, so
          the mobile bars yield to the on-screen keyboard. */}
      <KeyboardChrome />
      {/* WOS-336 singletons: the [data-contact] sheet, the toast, and the
          chip-glossary tooltip — one instance each for the whole page. */}
      <ContactSheet locale={locale} s={s.sheet} topics={TOPICS} />
      <Toaster />
      <TipboxHost tips={CHIP_TIPS.map((t) => ({ term: t.term, tip: locale === "en" ? t.tip.en : t.tip.ko }))} />
    </div>
    </LangTargetProvider>
  );
}
