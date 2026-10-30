import { ImageResponse } from "next/og";
import { resolveLocale } from "@/lib/locale";
import { loadOgFonts } from "@/lib/site/ogImage";
import { brandFromId } from "@/lib/site/brand";

// WOS-343: the branded 1200x630 preview card behind og:image / twitter:image
// for every route (src/lib/site/metadata.ts's siteMetadata()). A plain
// top-level route (not under (frontend)/[locale] or [api]) — it doesn't
// collide with either: Next resolves the static /og path before the
// dynamic [locale] segment, the same way src/app/api/contact/route.ts
// already coexists with (payload)'s [...slug] catch-all. robots.ts only
// disallows /admin and /api, so Facebook/LinkedIn/Kakao's scrapers can
// still fetch this.
//
// The wordmark renders as styled text, not the public/site/logo/*.svg mark:
// satori's <img> support needs exact intrinsic dimensions and is a common
// source of a silently blank card, and text sidesteps both that risk and
// any file-tracing gap in the standalone/Vercel output (bitbucket-
// pipelines.yml only copies .next/standalone, .next/static and public/).
//
// No `export const revalidate` / `dynamic = "force-static"` here: Next's
// route-handler ISR cache key is the pathname alone (it ignores the query
// string), so every distinct ?t= would collide on one cached PNG. Instead
// this relies on ImageResponse's own Cache-Control, which it already sets
// to "public, immutable, max-age=31536000" outside development — see
// node_modules/next/dist/compiled/@vercel/og/index.node.js.
//
// WOS-366: brand comes from the `b` query param, NOT headers()/the request
// Host — an `immutable` response cached by host would let one brand's
// visitor serve the other brand's already-cached card. ogImageUrl() only
// appends `b` for the non-default brand, so every existing W Labs card URL
// (and its cache entry) is unaffected by this change.

export const runtime = "nodejs";

const W = 1200;
const H = 630;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locale = resolveLocale(searchParams.get("l") ?? undefined);
  const title = searchParams.get("t") ?? undefined;
  // WOS-363: the Korean half of a bilingual card, under the English title.
  // Only the homepage and the other fully-bilingual static routes send it —
  // an insight article's title exists in one language, so it stays absent
  // there and the card renders exactly as it did before.
  const subtitle = searchParams.get("s") ?? undefined;
  const kicker = searchParams.get("k") ?? undefined;
  const brand = brandFromId(searchParams.get("b"));
  const fallbackTitle =
    locale === "ko" ? "성장과 디지털 전환의 파트너" : "Partner for growth and digital transformation";

  // Every string the card renders — see ogImage.ts's loadOgFonts comment on
  // why this has to be the full set, not just the title.
  const allText = [brand.name, title ?? fallbackTitle, subtitle, kicker].filter(Boolean).join(" ");
  const fonts = await loadOgFonts(allText);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: `linear-gradient(135deg, ${brand.og.gradient[0]} 0%, ${brand.og.gradient[1]} 60%, ${brand.og.gradient[2]} 100%)`,
          fontFamily: '"Noto Sans KR"',
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <span style={{ fontSize: 30, fontWeight: 700, color: brand.og.accent, letterSpacing: "-0.02em" }}>
            {brand.name}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {kicker && (
            <span
              style={{
                display: "flex",
                fontSize: 22,
                fontWeight: 500,
                color: brand.og.accent,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              {kicker}
            </span>
          )}
          <span
            style={{
              display: "flex",
              // A subtitle adds a third text block to a box that was sized
              // for two, so the headline gives up a little room for it. The
              // two subtitle-less sizes are unchanged, so every existing
              // card (every insight article) renders byte-identically.
              fontSize: title && title.length > 60 ? 48 : subtitle ? 52 : 60,
              fontWeight: 700,
              lineHeight: 1.2,
              color: brand.og.ink,
              letterSpacing: "-0.01em",
            }}
          >
            {title ?? fallbackTitle}
          </span>
          {subtitle && (
            <span
              style={{
                display: "flex",
                fontSize: 34,
                fontWeight: 500,
                lineHeight: 1.3,
                // Dimmed rather than `opacity` — one flat colour is one less
                // thing for satori to compose, and the hierarchy is the point:
                // English reads first, Korean reads second, both legible.
                color: "rgba(251, 246, 238, 0.72)",
              }}
            >
              {subtitle}
            </span>
          )}
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: fonts.length
        ? fonts.map((f) => ({ name: f.name, data: f.data, weight: f.weight as 400 | 500 | 700, style: f.style }))
        : undefined,
    },
  );
}
