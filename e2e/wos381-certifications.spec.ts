import { test, expect } from "@playwright/test";

// WOS-381 (MVP-694): the Home "Trusted and verified" trust strip inside the
// dark proof band, and the Company › Certifications panel (registrations +
// certificates with a click-to-enlarge lightbox), wired into the Company tab
// switcher, header dropdown, footer sitemap, search index and sitemap.xml.
// AC: strip correct on desktop and mobile; page reachable from tabs, header
// dropdown, footer and search; badges sharp with working links; certificates
// open in a lightbox (barcode strip pre-cropped by the image pipeline).

const DUNS_PROFILE_URL =
  "https://www.dnb.com/business-directory/company-profiles/w-labs-inc.c59e8b79321e7bd96e45de88efc12a57";
// The SE homepage until Matt provides the public supplier-page URL — see
// SCIENCE_EXCHANGE_LINK_URL in src/lib/site/certifications.ts.
const SCIENCE_EXCHANGE_URL = "https://www.scienceexchange.com";

const VIEWPORTS = [
  ["pc", { width: 1440, height: 900 }],
  ["tablet", { width: 834, height: 1194 }],
  ["mobile", { width: 390, height: 844 }],
] as const;

// Same helper as e2e/wos373-trust-badges.spec.ts: href/new-tab/rel and the
// image actually loaded (not a broken src).
async function assertBadgeLink(badge: import("@playwright/test").Locator, href: string) {
  await expect(badge).toHaveAttribute("href", href);
  await expect(badge).toHaveAttribute("target", "_blank");
  await expect(badge).toHaveAttribute("rel", "noopener noreferrer");
  const img = badge.locator("img");
  await img.scrollIntoViewIfNeeded();
  await expect(img).toBeVisible();
  await expect
    .poll(async () => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
    .toBe(true);
}

// Korean copy added as a follow-up to the original EN-everywhere pass — a
// provisional translation (not Joseph's official copy yet; see
// src/lib/site/certifications.ts and dictionary.ts's WOS-381 blocks), but
// real text the e2e assertions below have to match per locale now instead
// of expecting the same English string on both.
const STRIP_TEXT = {
  ko: { eyebrow: "신뢰와 검증", h3: "우리 말이 아니라 증거로 증명합니다." },
  en: { eyebrow: "Trusted and verified", h3: "Proof that doesn’t rest on our word." },
} as const;

test.describe("WOS-381: Home trust strip", () => {
  for (const locale of ["ko", "en"] as const) {
    test(`strip renders in the dark proof band with copy, badges and link on /${locale}`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const strip = page.locator(".trust-strip");
      await expect(strip).toHaveCount(1);
      await expect(strip.locator(".eyebrow")).toHaveText(STRIP_TEXT[locale].eyebrow);
      await expect(strip.locator("h3")).toHaveText(STRIP_TEXT[locale].h3);
      await expect(strip.locator(".trust-copy p")).toContainText("Dun & Bradstreet");
      await expect(strip.locator(".trust-link")).toHaveAttribute(
        "href",
        `/${locale}/company/certifications`,
      );
      await expect(strip.locator(".trust-plates a")).toHaveCount(2);
      await assertBadgeLink(strip.locator(`a[href="${SCIENCE_EXCHANGE_URL}"]`), SCIENCE_EXCHANGE_URL);
      await assertBadgeLink(strip.locator(`a[href="${DUNS_PROFILE_URL}"]`), DUNS_PROFILE_URL);
    });
  }

  test("strip sits after the proof footnote inside the band's own wrap", async ({ page }) => {
    await page.goto("/ko");
    const order = await page
      .locator(".proof > .wrap")
      .evaluate((el) => Array.from(el.children).map((c) => c.className));
    const footIdx = order.findIndex((c) => c.includes("proof-foot"));
    const stripIdx = order.findIndex((c) => c.includes("trust-strip"));
    expect(footIdx).toBeGreaterThanOrEqual(0);
    expect(stripIdx).toBeGreaterThan(footIdx);
  });

  test("the See certifications link reaches the new page", async ({ page }) => {
    await page.goto("/ko");
    await page.locator(".trust-link").click();
    await expect(page).toHaveURL(/\/ko\/company\/certifications$/);
    await expect(page.locator("#main h2").first()).toHaveText("저희가 아닌, 제3자가 확인했습니다.");
  });

  test("both seals draw at the capped 118px width on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ko");
    const widths = await page
      .locator(".trust-badge img")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    expect(widths).toEqual([118, 118]);
  });

  for (const [device, viewport] of VIEWPORTS) {
    test(`strip lays out without overflow on ${device}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/ko");
      await page.locator(".trust-strip").scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.locator(".trust-strip").screenshot({
        path: `e2e/screenshots/wos381-trust-strip-${device}.png`,
      });
    });
  }
});

// h4 (the certificate/registration's own name) and .cert-ko stay identical
// in both locales by design — issuer/product branding (certifications.ts)
// and the certificate's own real Korean name, neither a translation target.
const PANEL_TEXT = {
  ko: {
    h2: "저희가 아닌, 제3자가 확인했습니다.",
    activeTab: "인증 현황",
    tabCap: "등록 정보와 인증서",
    cat0: "라이프사이언스 마켓플레이스",
    since0: "2026년 3월부터",
    cat1: "글로벌 기업 등록 시스템",
    since1: "2025년 12월부터",
    rndIssued: "2026년 4월 20일",
    rndValid: "2028년 8월 29일까지",
    venIssued: "2026년 3월 5일",
    venValid: "2029년 3월 4일까지",
  },
  en: {
    h2: "Checked by someone other than us.",
    activeTab: "Certifications",
    tabCap: "Registrations and certificates",
    cat0: "Life sciences marketplace",
    since0: "Since March 2026",
    cat1: "Global business registry",
    since1: "Since December 2025",
    rndIssued: "20 April 2026",
    rndValid: "29 August 2028",
    venIssued: "5 March 2026",
    venValid: "4 March 2029",
  },
} as const;

test.describe("WOS-381: Company › Certifications panel", () => {
  for (const locale of ["ko", "en"] as const) {
    test(`panel renders with registrations and certificates on /${locale}/company/certifications`, async ({
      page,
    }) => {
      const t = PANEL_TEXT[locale];
      const res = await page.goto(`/${locale}/company/certifications`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("#main h2").first()).toHaveText(t.h2);

      // The tab switcher carries all four panels, this one active.
      const tabs = page.locator(".sp-rail-tabs .seg-track a");
      await expect(tabs).toHaveCount(4);
      const active = page.locator('.sp-rail-tabs .seg-track a[aria-current="page"]');
      await expect(active).toHaveText(t.activeTab);

      // Registrations: one tiled panel, both tiles external links.
      const tiles = page.locator(".cert-reg-tile");
      await expect(tiles).toHaveCount(2);
      await expect(tiles.nth(0).locator(".cert-reg-cat")).toHaveText(t.cat0);
      await expect(tiles.nth(0)).toContainText(t.since0);
      await expect(tiles.nth(1).locator(".cert-reg-cat")).toHaveText(t.cat1);
      await expect(tiles.nth(1)).toContainText(t.since1);
      await assertBadgeLink(tiles.nth(0), SCIENCE_EXCHANGE_URL);
      await assertBadgeLink(tiles.nth(1), DUNS_PROFILE_URL);

      // Certificates: both cards with Korean name, number and dates.
      const certs = page.locator(".cert-grid .cert");
      await expect(certs).toHaveCount(2);
      await expect(certs.nth(0).locator("h4")).toHaveText("Certificate of Corporate R&D Center");
      await expect(certs.nth(0).locator('.cert-ko[lang="ko"]')).toHaveText("기업부설연구소 인정서");
      await expect(certs.nth(0)).toContainText("2026111509");
      await expect(certs.nth(0)).toContainText(t.rndIssued);
      await expect(certs.nth(0)).toContainText(t.rndValid);
      await expect(certs.nth(1).locator("h4")).toHaveText("Certificate of Venture Enterprise");
      await expect(certs.nth(1).locator('.cert-ko[lang="ko"]')).toHaveText("벤처기업확인서");
      await expect(certs.nth(1)).toContainText("20260305030004");
      await expect(certs.nth(1)).toContainText(t.venIssued);
      await expect(certs.nth(1)).toContainText(t.venValid);
    });
  }

  test("a certificate opens full-size in the lightbox and Escape returns focus", async ({ page }) => {
    await page.goto("/ko/company/certifications");
    const thumb = page.locator(".cert-thumb").first();
    await thumb.scrollIntoViewIfNeeded();
    await thumb.click();

    const lbox = page.locator(".lbox");
    await expect(lbox).toBeVisible();
    // The full-size render, not the card's 480px thumb.
    const src = await lbox.locator("img").getAttribute("src");
    expect(src).toContain("cert-rnd-center.webp");
    expect(src).not.toContain("thumb");
    await expect(lbox.locator("figcaption")).toHaveText("Certificate of Corporate R&D Center");
    // Focus lands on the close button on open…
    await expect(lbox.locator(".lbox-close")).toBeFocused();
    // …and returns to the opening thumbnail on Escape.
    await page.keyboard.press("Escape");
    await expect(lbox).toHaveCount(0);
    await expect(thumb).toBeFocused();
  });

  test("the lightbox also closes via its button and the backdrop", async ({ page }) => {
    await page.goto("/ko/company/certifications");
    const lbox = page.locator(".lbox");

    await page.locator(".cert-thumb").nth(1).click();
    await expect(lbox.locator("img")).toHaveAttribute("src", /cert-venture/);
    await lbox.locator(".lbox-close").click();
    await expect(lbox).toHaveCount(0);

    await page.locator(".cert-thumb").nth(1).click();
    await expect(lbox).toBeVisible();
    // the backdrop is the .lbox element itself — click a corner, off the figure
    await lbox.click({ position: { x: 8, y: 8 } });
    await expect(lbox).toHaveCount(0);
  });

  for (const [device, viewport] of VIEWPORTS) {
    test(`panel lays out without overflow on ${device}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/ko/company/certifications");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: `e2e/screenshots/wos381-certifications-${device}.png`,
        fullPage: true,
      });
    });
  }
});

test.describe("WOS-381: reachable from header, footer, sitemap and search", () => {
  test("header Company dropdown lists Certifications between Team and Insights", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ko");
    const sub = page.locator('.sub a[href="/ko/company/certifications"]');
    await expect(sub).toHaveAttribute("href", "/ko/company/certifications");
    await expect(sub.locator(".cap")).toHaveText(PANEL_TEXT.ko.tabCap);
    const hrefs = await page
      .locator('.sub a[href^="/ko/company/"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(hrefs).toEqual([
      "/ko/company/story",
      "/ko/company/team",
      "/ko/company/certifications",
      "/ko/company/insights",
    ]);
  });

  test("footer Company column links the page between Team and Insights", async ({ page }) => {
    await page.goto("/ko");
    const hrefs = await page
      .locator('footer .sitemap a[href^="/ko/company/"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(hrefs).toEqual([
      "/ko/company/story",
      "/ko/company/team",
      "/ko/company/certifications",
      "/ko/company/insights",
    ]);
  });

  test("sitemap.xml lists the page for both locales", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("/ko/company/certifications");
    expect(xml).toContain("/en/company/certifications");
  });

  test("search finds the certificates by Korean name and navigates to the page", async ({ page }) => {
    await page.goto("/ko/search");
    await page.locator("#q").fill("기업부설연구소");
    // search.kinds.cert is "인증 현황" on ko (dictionary.ts) — same group label
    // the Company tab/header-dropdown use for this page.
    const group = page.locator("#search-results .group", { hasText: "인증 현황" });
    await expect(group).toBeVisible();
    const hit = group.locator(".hit", { hasText: "기업부설연구소 인정서" });
    await hit.click();
    await expect(page).toHaveURL(/\/ko\/company\/certifications$/);
  });

  test("search finds the registrations in English", async ({ page }) => {
    await page.goto("/en/search");
    await page.locator("#q").fill("D-U-N-S");
    const group = page.locator("#search-results .group", { hasText: "Certifications" });
    await expect(group).toBeVisible();
    await expect(group.locator(".hit", { hasText: "Dun & Bradstreet" })).toBeVisible();
  });

  // WOS-375 convention: a new indexed URL carries its own title/description.
  // Checked on /en specifically — the point is distinctness from
  // company.coH1, which either locale demonstrates equally, and English
  // keeps this assertion decoupled from the (provisional) Korean wording.
  test("the page has its own metadata, not company.coH1 repeated", async ({ page }) => {
    await page.goto("/en/company/certifications");
    expect(await page.title()).toContain("Checked by someone other than us.");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /registrations and certificates W Labs holds/,
    );
  });
});
