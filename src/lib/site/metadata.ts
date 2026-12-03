import type { Metadata } from "next";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { Bilingual } from "@/lib/site/content";
import { ogImageUrl } from "@/lib/site/ogImage";
import { siteBrand, siteOrigin } from "@/lib/site/brand.server";

/** A real photo (a CMS post's banner or an AISEN cover) in place of the generated /og card. */
type OgImageOverride = { url: string; width?: number; height?: number; alt?: string };

// WOS-363: English first, then Korean. Collapses to one half when a string
// doesn't actually differ between the two (a product name, an acronym), so
// a card never reads "Windy | Windy". The pair type is content.ts's own
// `Bilingual` — every bilingual string on the site is already that shape, so
// most callers hand one straight over. Type-only import, so this doesn't pull
// the content tables into the metadata path at runtime.
export function joinBilingual({ en, ko }: Bilingual): string {
  return en === ko ? en : `${en} | ${ko}`;
}

type Props = {
  locale: Locale;
  /** Locale-less path, e.g. "/work/products" — withLocale() adds the /ko or /en prefix. */
  path: string;
  title?: string;
  description?: string;
  /** "article" for an insight/blog post; every other route is the "website" default. */
  type?: "website" | "article";
  /** Article-only eyebrow (e.g. a category label) carried onto the OG card. */
  kicker?: string;
  /**
   * WOS-346: hreflang override. By default every route advertises both /ko
   * and /en versions of `path`, which is right for the fully bilingual
   * routes but wrong for AISEN insight posts, where a language version only
   * exists once a writer publishes it — advertising a missing one would
   * point crawlers at a real 404. Pass only the locales that resolve
   * (locale-prefixed paths); omit to keep the default pair.
   */
  languages?: Partial<Record<Locale, string>>;
  /** When set, used as og:image/twitter:image instead of the generated /og card. */
  ogImage?: OgImageOverride;
  /**
   * WOS-363: per-locale pairs for the SHARE CARD ONLY. Link-preview bots
   * (Slackbot, KakaoTalk, LinkedIn) send no Accept-Language, so WOS-362's
   * proxy always lands them on /ko — and Slack caches one unfurl per URL for
   * the whole workspace, so no amount of per-request negotiation can make the
   * preview follow each viewer's language. The card itself has to read in
   * both. When set, og:title/og:description (and the twitter:* tags Next
   * derives from them) carry "EN | KO", and the generated /og card renders
   * the English line above the Korean one.
   *
   * The document <title> and <meta name="description"> are deliberately NOT
   * touched by this — the tab and the search result belong to the visitor's
   * own language; only the shared card is bilingual. Callers keep passing
   * their single-locale `title`/`description` alongside this.
   *
   * Left unset by insights/[slug] on purpose: an article's title is real
   * content that often exists in one language only (hence WOS-346's
   * `languages` override), so a pipe-joined title there would be half-empty.
   */
  share?: { title: Bilingual; description: Bilingual };
};

const OG_LOCALE: Record<Locale, string> = { ko: "ko_KR", en: "en_US" };

// WOS-343: Open Graph + Twitter Card block shared by siteMetadata() below and
// by the two route groups' own layout-level generateMetadata (which don't
// call siteMetadata at all — (site)/layout.tsx, (blog)/layout.tsx). Kept
// deliberately separate from siteMetadata so a layout fallback can carry
// metadataBase + openGraph without also claiming a canonical/alternates
// pair it doesn't own (that's the exact layout-vs-leaf-route canonical bug
// WOS-334's siteMetadata comment already warns about).
//
// WOS-366: resolves brand for siteName and the /og card's wordmark/palette.
// Stays `async` (every caller already awaits/spreads this inside an async
// generateMetadata()) even though nothing here awaits anymore — WOS-378
// switched this from the per-request getBrand() to the build-time
// siteBrand constant, since generateMetadata sits in the same render tree
// that headers() was opting out of static generation.
async function ogAndTwitter({
  locale,
  path,
  title,
  description,
  type = "website",
  kicker,
  ogImage,
  share,
}: Omit<Props, "path"> & { path?: string }): Promise<Pick<Metadata, "openGraph" | "twitter">> {
  const brand = siteBrand;
  const url = path !== undefined ? withLocale(path, locale) : undefined;
  // WOS-363: a bilingual `share` pair wins over the single-locale strings for
  // the card's text; without one, nothing changes and the undefined-means-
  // backfill behaviour below still applies.
  const shareTitle = share ? joinBilingual(share.title) : title;
  const shareDescription = share ? joinBilingual(share.description) : description;
  // A caller-supplied real photo (a CMS post's own banner, an AISEN cover)
  // wins over the generated branded card — only fall back to /og when there
  // isn't one.
  const resolvedImage: OgImageOverride = ogImage ?? {
    url: ogImageUrl({
      // The card gets the pair as two stacked lines rather than the joined
      // string — 1200x630 has the room for a hierarchy the one-line og:title
      // doesn't. Korean is dropped when it's identical to the English, the
      // same case joinBilingual() collapses.
      title: share ? share.title.en : title,
      subtitle: share && share.title.ko !== share.title.en ? share.title.ko : undefined,
      kicker,
      locale,
      brand,
    }),
    width: 1200,
    height: 630,
  };
  return {
    // title/description are deliberately omitted when undefined, not
    // defaulted here: Next's own metadata resolver backfills og:title/
    // og:description from the page's resolved <title>/description once
    // `openGraph` exists (resolve-metadata.js's postProcessMetadata), so a
    // route that passes neither (e.g. Home) still gets a correct card
    // instead of an empty one.
    openGraph: {
      type,
      siteName: brand.name,
      locale: OG_LOCALE[locale],
      alternateLocale: OG_LOCALE[locale === "ko" ? "en" : "ko"],
      ...(url !== undefined ? { url } : {}),
      ...(shareTitle !== undefined ? { title: shareTitle } : {}),
      ...(shareDescription !== undefined ? { description: shareDescription } : {}),
      images: [
        {
          url: resolvedImage.url,
          ...(resolvedImage.width !== undefined ? { width: resolvedImage.width } : {}),
          ...(resolvedImage.height !== undefined ? { height: resolvedImage.height } : {}),
          alt: resolvedImage.alt ?? shareTitle ?? brand.name,
        },
      ],
    },
    // card alone would actually be enough — Next infers title/description/
    // images from openGraph when twitter is present but incomplete — stated
    // explicitly here so the tag is self-documenting rather than implicit.
    twitter: { card: "summary_large_image" },
  };
}

// Layout-level fallback for routes that don't call siteMetadata at all
// ((site)/layout.tsx, (blog)/layout.tsx's own generateMetadata). No
// `alternates` here on purpose — only a leaf route's generateMetadata knows
// its own canonical path; a layout-level one would point every page in the
// group at the layout's own path, the bug WOS-334 already avoided for
// title/description and that this must not reintroduce for OG.
// WOS-363: took an options object when `share`/`ogImage` joined `description`
// here — four positional params where three are optional reads as a puzzle at
// the call site. `share` matters for this entry point because the (site)
// routes with no generateMetadata of their own (company/page.tsx,
// work/page.tsx) have no other way to get a bilingual card; a leaf that DOES
// call siteMetadata replaces this wholesale, since Next swaps the whole
// `openGraph` object per segment rather than deep-merging its fields.
export async function siteOpenGraphDefaults({
  locale,
  description,
  share,
  ogImage,
}: Pick<Props, "locale" | "description" | "share" | "ogImage">): Promise<Metadata> {
  const brand = siteBrand;
  return {
    metadataBase: new URL(siteOrigin),
    // WOS-382: was duplicated verbatim in (site)/layout.tsx and
    // (blog)/layout.tsx's own generateMetadata — both call this function and
    // nothing else does, so it lives here once instead.
    // WOS-389: iconFallback used to render as `rel="shortcut icon"` — see
    // brand.ts's icon comment for why that made Chrome/Edge/Firefox prefer
    // the fixed-color .ico over the dark-mode-aware SVG. Both now emit
    // plain `rel="icon"` links; order matters here (the SVG first) only in
    // that the fallback is additive, not a replacement.
    icons: {
      icon: [brand.icon.icon, ...(brand.icon.iconFallback ? [brand.icon.iconFallback] : [])],
      ...(brand.icon.apple ? { apple: [brand.icon.apple] } : {}),
    },
    ...(brand.icon.manifest ? { manifest: brand.icon.manifest } : {}),
    ...(await ogAndTwitter({ locale, description, share, ogImage })),
  };
}

// WOS-334: canonical + hreflang alternates for every site route. Next
// merges `alternates` from the nearest segment that declares it, so this
// is called from each leaf route's own generateMetadata rather than only
// from (site)/layout.tsx — a layout-only canonical would point every page
// at the layout's own path.
//
// WOS-343: also the single place that emits Open Graph + Twitter Card tags
// site-wide (every one of this function's 8 call sites), backed by a
// generated preview image at /og (src/app/og/route.tsx).
export async function siteMetadata({
  locale,
  path,
  title,
  description,
  type,
  kicker,
  languages,
  ogImage,
  share,
}: Props): Promise<Metadata> {
  return {
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
    metadataBase: new URL(siteOrigin),
    alternates: {
      canonical: withLocale(path, locale),
      languages:
        languages ??
        ({
          ko: withLocale(path, "ko"),
          en: withLocale(path, "en"),
          // WOS-375: x-default advertises the EN url. The unprefixed path
          // genuinely 404s — no unprefixed→locale redirect exists for the
          // W Labs host, src/proxy.ts only negotiates "/" itself — so
          // pointing x-default there would advertise a real 404 to
          // crawlers; EN is the conventional international-default choice
          // absent one. Only applied in this default branch: a caller that
          // passes its own `languages` (e.g. insights/[slug]/page.tsx,
          // which only advertises what's actually published) keeps full
          // control and gets no x-default added underneath it.
          "x-default": withLocale(path, "en"),
        } satisfies Record<string, string>),
    },
    ...(await ogAndTwitter({ locale, path, title, description, type, kicker, ogImage, share })),
  };
}
