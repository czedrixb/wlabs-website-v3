import { test, expect } from "@playwright/test";
import path from "path";

// WOS-363: a bare https://wsoft.space/ link unfurled the same way for
// everyone, in Korean only. WOS-362 made / negotiate its locale from
// Accept-Language, but link-preview bots (Slackbot, KakaoTalk, LinkedIn)
// send no such header, so negotiateLocale(null) lands all of them on /ko —
// and Slack caches one unfurl per URL for the whole workspace, so no amount
// of per-request negotiation could make the preview follow each viewer's
// language. The fix makes the card itself bilingual: og:title/og:description
// (and the twitter:* tags Next derives from them) carry "EN | KO", and the
// generated /og card stacks the English line over the Korean one.
//
// Scoped to that change, per the global testing policy — the broader SEO and
// OG surfaces have their own suites (seo.spec.ts, wos343-share-og.spec.ts),
// and WOS-362's redirect behavior is wos362-locale-detect.spec.ts's.

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "e2e/screenshots";

const EN_TAGLINE = "Partner for growth and digital transformation";
const KO_TAGLINE = "성장과 디지털 전환의 파트너";

async function ogTags(page: import("@playwright/test").Page) {
  return page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((m) => [
        m.getAttribute("property") ?? m.getAttribute("name"),
        m.getAttribute("content"),
      ]),
    ),
  );
}

/** Pulls one meta tag out of raw HTML — for the request-fixture test, which has no DOM. */
function metaFromHtml(html: string, nameOrProperty: string): string | undefined {
  const re = new RegExp(`<meta[^>]*(?:property|name)="${nameOrProperty}"[^>]*content="([^"]*)"`, "i");
  return re.exec(html)?.[1];
}

test.describe("WOS-363: the bare / unfurls bilingually", () => {
  test("a bot that sends no Accept-Language still lands on a bilingual card", async ({ request }) => {
    // The `request` fixture ignores playwright.config.ts's global
    // `use.locale: "ko-KR"`, so this sends no Accept-Language at all —
    // exactly what Slackbot does, and exactly the case WOS-362's
    // negotiateLocale() resolves to /ko. Redirects are followed, so this is
    // the HTML a bot actually reads its card off.
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    expect(res.url()).toMatch(/\/ko\/?$/);

    const html = await res.text();
    const ogTitle = metaFromHtml(html, "og:title");
    expect(ogTitle).toContain(EN_TAGLINE);
    expect(ogTitle).toContain(KO_TAGLINE);
    expect(ogTitle).toContain(" | ");

    // English first, so the half a non-Korean reader needs isn't the half
    // behind a truncation ellipsis.
    expect(metaFromHtml(html, "og:description")).toMatch(/^[ -~]+ \| /);
  });
});

test.describe("WOS-363: bilingual OG tags on both homepages", () => {
  for (const locale of ["ko", "en"] as const) {
    test(`/${locale} carries the bilingual title, description and twitter card`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const tags = await ogTags(page);

      for (const key of ["og:title", "twitter:title"]) {
        expect(tags[key], key).toContain("W Labs");
        expect(tags[key], key).toContain(EN_TAGLINE);
        expect(tags[key], key).toContain(KO_TAGLINE);
      }
      for (const key of ["og:description", "twitter:description"]) {
        expect(tags[key], key).toContain(" | ");
        // Not the tagline a second time — og:title already says it in both
        // languages, so the description earns its own line.
        expect(tags[key], key).not.toContain(EN_TAGLINE);
      }

      expect(tags["twitter:card"]).toBe("summary_large_image");
      // Short enough that Slack doesn't cut the Korean half off.
      expect(tags["og:title"]!.length).toBeLessThanOrEqual(90);
      expect(tags["og:description"]!.length).toBeLessThanOrEqual(200);
    });
  }

  test("both homepages advertise the same card text, so either URL unfurls alike", async ({
    page,
  }) => {
    await page.goto("/ko");
    const ko = await ogTags(page);
    await page.goto("/en");
    const en = await ogTags(page);

    expect(en["og:title"]).toBe(ko["og:title"]);
    expect(en["og:description"]).toBe(ko["og:description"]);
    // og:locale still follows the page itself — only the card text is shared.
    expect(ko["og:locale"]).toBe("ko_KR");
    expect(en["og:locale"]).toBe("en_US");
  });
});

test.describe("WOS-363: the parts the ticket fences off stay put", () => {
  test("the browser tab title and meta description are still single-locale", async ({ page }) => {
    await page.goto("/ko");
    await expect(page).toHaveTitle(`W Labs — ${KO_TAGLINE}`);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBe(KO_TAGLINE);

    await page.goto("/en");
    await expect(page).toHaveTitle(`W Labs — ${EN_TAGLINE}`);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBe(EN_TAGLINE);
  });

  test("an insight article's card is untouched — its title exists in one language", async ({
    page,
  }) => {
    // insights/[slug] deliberately passes no `share`: WOS-346 already models
    // posts published in only one language, so a pipe-joined title there
    // would be half-empty.
    await page.goto("/ko/insights/ins-1");
    const tags = await ogTags(page);
    expect(tags["og:title"]).not.toContain(" | ");
  });
});

test.describe("WOS-363: the generated card is bilingual too", () => {
  test("og:image stacks both taglines and resolves to a real 1200x630 PNG", async ({ page }) => {
    await page.goto("/ko");
    const tags = await ogTags(page);

    const ogImage = tags["og:image"]!;
    expect(ogImage).toMatch(/^https?:\/\//);
    const params = new URL(ogImage).searchParams;
    expect(params.get("t")).toBe(EN_TAGLINE);
    expect(params.get("s")).toBe(KO_TAGLINE);
    expect(Number(tags["og:image:width"])).toBe(1200);
    expect(Number(tags["og:image:height"])).toBe(630);

    // The card draws its own "W Labs" wordmark, so its lines are the bare
    // taglines — og:title's brand prefix must not be duplicated onto it.
    expect(params.get("t")).not.toContain("W Labs");

    const res = await page.request.get(ogImage);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    expect((await res.body()).length).toBeGreaterThan(1000);

    await page.setViewportSize({ width: 1200, height: 630 });
    await page.goto(ogImage);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos363-og-card-bilingual.png") });
  });

  test("a card with no ?s= renders exactly as it did before", async ({ page }) => {
    // The subtitle is additive: every existing caller (insight articles)
    // omits it, and the route's per-locale fallback title is unchanged.
    const res = await page.request.get("/og?t=Test%20Title&k=Notes&l=ko");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    expect((await res.body()).length).toBeGreaterThan(1000);
  });
});

test.describe("WOS-363: the other top-level static pages share bilingually too", () => {
  // The scope the homepage fix was widened to: every (site) route whose copy
  // exists in both languages by construction. One per call-site shape — a
  // dictionary-backed route, a [panel] route, and a content.ts pair-backed
  // one.
  for (const route of ["/ko/contact", "/ko/work/services", "/ko/legal/privacy"]) {
    test(`${route} carries a bilingual card`, async ({ page }) => {
      await page.goto(route);
      const tags = await ogTags(page);
      expect(tags["og:title"]).toContain(" | ");
      expect(tags["og:description"]).toContain(" | ");
      expect(new URL(tags["og:image"]!).searchParams.get("s")).toBeTruthy();
    });
  }

  test("an untranslated name isn't repeated either side of the separator", async ({ page }) => {
    // PRODUCTS[].name is one string in both languages, so joinBilingual()
    // has to collapse it instead of rendering "SkinArch | SkinArch" — and
    // the card must not get a subtitle that only repeats its title.
    await page.goto("/ko/products/skinarch");
    const tags = await ogTags(page);
    expect(tags["og:title"]).not.toContain(" | ");
    expect(new URL(tags["og:image"]!).searchParams.get("s")).toBeNull();
    // The lead does differ by language, so that half stays joined.
    expect(tags["og:description"]).toContain(" | ");
  });
});
