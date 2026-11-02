import type { Locale } from "@/lib/locale";
import { siteT, type SiteStrings } from "@/lib/site/dictionary";
import type { Bilingual } from "@/lib/site/content";
import { ogImageUrl } from "@/lib/site/ogImage";
import type { Brand } from "@/lib/site/brand";

// WOS-363: the site-level share card — what Slack, KakaoTalk and LinkedIn
// show when someone posts a bare https://wsoft.space/ link.
//
// WOS-362 made / negotiate its locale from Accept-Language, but preview bots
// send no such header, so negotiateLocale(null) lands every one of them on
// /ko. Slack compounds it by caching a single unfurl per URL for the whole
// workspace, so there is no per-viewer fix available: the card has to read in
// both languages at once. These pairs are what siteMetadata's `share` prop
// joins into "EN | KO" — see its own comment for why the document <title>
// and <meta name="description"> stay single-locale.
//
// Lives here rather than in either layout because both (site)/layout.tsx (for
// the routes with no generateMetadata of their own) and (site)/page.tsx (the
// homepage, whose own siteMetadata call replaces the layout's openGraph
// wholesale) need the identical strings.

const TAGLINE: Bilingual = {
  en: siteT("en").chrome.legal2,
  ko: siteT("ko").chrome.legal2,
};

// Not the tagline a second time: og:title already carries it in both
// languages, and an unfurl whose title and description say the same thing
// wastes the one line under the title that people actually read. This is the
// hero lead's opening sentence in each language — hand-authored here because
// dictionary.generated.ts is harvested from the v3 design repo
// (scripts/extract-v3-dictionary.mjs) and can't carry a string v3 never had.
const SUMMARY: Bilingual = {
  en: "We design and build what's next for your business with AI and software.",
  ko: "AI와 소프트웨어로 비즈니스의 다음 단계를 함께 설계하고 만듭니다.",
};

/**
 * The bilingual og:title / og:description pairs for the homepage and the
 * (site) group. WOS-366: a function of `brand` rather than a module-level
 * const — it has to read per-request, and a plain const (evaluated once at
 * import) can't.
 */
export function siteShare(brand: Brand): { title: Bilingual; description: Bilingual } {
  return {
    // The brand prefix sits on the English half ONLY. joinBilingual() renders
    // these as "en | ko", so prefixing both would read "W Labs — … | W Labs —
    // …" — the brand twice in one line, and ~30 characters past where Slack
    // truncates. English leads, so the single prefix still lands at the front:
    // "W Labs — Partner for growth and digital transformation | 성장과 디지털
    // 전환의 파트너".
    title: {
      en: `${brand.name} — ${TAGLINE.en}`,
      ko: TAGLINE.ko,
    },
    description: SUMMARY,
  };
}

// The generated card draws its own brand wordmark in the top-left, so its
// two lines are the bare taglines — siteShare()'s "<brand> — " prefix earns
// its place in og:title (plain text, no wordmark beside it) but would read
// as the brand twice over here. Everything else about the card is the
// ogAndTwitter() default: /og, 1200x630.
export function siteShareCard(locale: Locale, brand: Brand) {
  return {
    url: ogImageUrl({ title: TAGLINE.en, subtitle: TAGLINE.ko, locale, brand }),
    width: 1200,
    height: 630,
  };
}

// The (site) routes whose title/description are plain dictionary lookups —
// /contact, /search, /work/*, /company/* — need the same two keys read out of
// BOTH locales to build a `share` pair. SITE_STRINGS already holds both
// (src/lib/site/dictionary.ts builds ko and en at module load), so this is a
// lookup, not extra work; taking selectors keeps the key named once per
// field instead of four times per call site.
export function dictionaryShare(
  title: (s: SiteStrings) => string,
  description: (s: SiteStrings) => string,
): { title: Bilingual; description: Bilingual } {
  const en = siteT("en");
  const ko = siteT("ko");
  return {
    title: { en: title(en), ko: title(ko) },
    description: { en: description(en), ko: description(ko) },
  };
}
