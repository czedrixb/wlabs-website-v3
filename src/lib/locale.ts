export type Locale = "ko" | "en";

// Wire-compat aliases the old Laravel API accepted (BlogController's
// SetLocale middleware): kr/ko-kr -> ko.
const ALIASES: Record<string, Locale> = {
  ko: "ko",
  kr: "ko",
  "ko-kr": "ko",
  en: "en",
};

export function resolveLocale(input: string | string[] | undefined): Locale {
  const raw = Array.isArray(input) ? input[0] : input;
  if (!raw) return "ko";
  return ALIASES[raw.toLowerCase()] ?? "ko";
}

// WOS-355: unlike resolveLocale (which always returns a Locale, defaulting
// unknown segments to "ko"), this is the actual "is this a real locale"
// check the (site)/(blog) group layouts 404 on — resolveLocale can't be used
// for that since it never reports failure.
export function isSupportedLocale(input: string | undefined): input is Locale {
  return input === "ko" || input === "en";
}

// Posts store Korean in the base fields (title/content/excerpt) and English
// in optional `*En` fields — there is no Payload-level locale/fallbackLocale
// anymore (see src/collections/Posts.ts). `pick` chooses which value a
// reader sees: English falls back to Korean when the `*En` field is empty,
// so an untranslated post still renders instead of showing up blank; Korean
// never falls back since `title` is required and always present.
export function pick<T>(locale: Locale, ko: T, en: T | null | undefined): T {
  if (locale === "en" && en != null && en !== "") return en;
  return ko;
}

// Locale rides on the URL path (/ko/..., /en/...) and nothing else — never a
// cookie. A sticky per-user locale that silently changed what a URL renders
// is the exact "my English text vanished" bug class this branch removed from
// the admin, and a path segment (unlike a query param) can't be silently
// dropped by a link that forgets to carry it forward: every route lives
// under /ko or /en, so the [locale] segment is present or the route doesn't
// resolve at all (src/app/(frontend)/[locale]/layout.tsx sets
// dynamicParams = false). That invariant is unchanged by WOS-362 below — the
// cookie introduced there only ever picks a destination for the bare "/", it
// never changes what a /ko/... or /en/... URL itself renders.
export function withLocale(path: string, locale: Locale): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `/${locale}${normalized}`;
}

// WOS-362: "/" no longer hard-redirects to /ko — src/proxy.ts negotiates it
// from the Accept-Language header, or from this cookie when a visitor has
// explicitly toggled language before (LangToggle.tsx writes it on click).
// One year: a stated language preference isn't the kind of thing that should
// need re-asserting every session.
export const LOCALE_COOKIE = "wsoft_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Parses an Accept-Language header per RFC 9110 §12.5.4 (tag;q=value pairs,
// comma-separated, default q=1) and maps the visitor's single
// highest-priority tag down to this site's two locales: Korean -> /ko,
// anything else -> /en, per the ticket. This is NOT "find the best-supported
// tag" (a three-locale site would need that) — it only asks "is the
// visitor's top choice Korean or not."
//
// Picking the highest-q tag rather than the first-listed one matters: a
// browser set to "prefer English, but I do read Korean" sends
// "en-US;q=0.8,ko;q=0.9", which must resolve to ko, not en. An explicit
// `q=0` is a rejection and is dropped before ranking. No header, an empty
// header, "*" alone, or anything that fails to parse all fall back to "ko"
// (the decision: crawlers and tools that send no header see the same site
// they always have, since Googlebot sends no Accept-Language at all and the
// Korean home is what's canonical in sitemap.xml; real browsers always send
// this header, so this fallback never actually reaches a human visitor).
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return "ko";

  const candidates = acceptLanguage
    .split(",")
    .map((part) => {
      const [tagRaw, ...params] = part.trim().split(";");
      const tag = tagRaw.trim().toLowerCase();
      let q = 1;
      for (const param of params) {
        const [key, value] = param.split("=").map((s) => s.trim());
        if (key === "q") {
          const parsed = Number(value);
          q = Number.isFinite(parsed) ? parsed : 1;
        }
      }
      return { tag, q };
    })
    .filter(({ tag, q }) => tag !== "" && tag !== "*" && q > 0);

  if (candidates.length === 0) return "ko";

  // Stable sort (guaranteed since ES2019): ties keep the header's own order.
  candidates.sort((a, b) => b.q - a.q);

  // Accept-Language primary subtags (en-US, ko-Kore-KR) don't line up with
  // ALIASES' exact keys (ko, kr, ko-kr, en) beyond the first segment, so
  // match on that segment rather than the whole tag.
  const top = candidates[0].tag;
  const primary = top.split("-")[0];
  return ALIASES[top] ?? ALIASES[primary] ?? "en";
}
