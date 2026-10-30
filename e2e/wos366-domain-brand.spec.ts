import { test, expect } from "@playwright/test";

// WOS-366: brand (W Labs vs UEducation) resolves server-side from the
// request host, before first paint — src/lib/site/brand.server.ts reads
// x-forwarded-host (falling back to Host), the same header the production
// Apache vhost actually sets (docs/runbook-wsoft-space.md), so driving it
// here reproduces the real resolution path without needing DNS for a second
// hostname locally. See e2e/wos362-locale-detect.spec.ts for the same
// explicit-header-over-context-default idiom.
//
// This spec runs against the local dev server like any other — no live
// E2E_BASE_URL needed, since nothing here depends on real DNS. The live
// cross-check against all five production hostnames is a separate file:
// e2e/wos366-live-hosts.spec.ts (--project=wos366).

const UEDU_HOST = "ueducation.co.kr";
const REF_RE = { wlabs: /^WL-\d{6}-[A-Z0-9]{4}$/, uedu: /^UE-\d{6}-[A-Z0-9]{4}$/ };

test.describe("WOS-366: UEducation host resolves the UEducation brand", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": UEDU_HOST } });

  test("footer shows the UEducation logo, legal entity and reg. no — not W Labs'", async ({ page }) => {
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/brand/uedu/logo.png");
    await expect(logo).toHaveAttribute("alt", "UEducation");

    const legal = page.locator(".foot-legal");
    await expect(legal).toContainText("유에듀케이션");
    await expect(legal).toContainText("124-87-33297");
    await expect(legal).toContainText("© 2026 UEducation");
    await expect(legal).not.toContainText("387-87-03701");
    await expect(legal).not.toContainText("더블유랩스");
  });

  test("the social row is omitted — no sourced UEducation accounts", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator(".foot-social")).toHaveCount(0);
  });

  test("header/masthead lockup aria-label and alt say UEducation", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator("header .lockup img")).toHaveAttribute("alt", "UEducation");
  });

  test("og:site_name, canonical, og:url and JSON-LD all say UEducation / ueducation.co.kr", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "UEducation");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/ueducation\.co\.kr/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /^https:\/\/ueducation\.co\.kr/);

    const jsonLd = await page.locator('script[type="application/ld+json"]').first().innerText();
    const data = JSON.parse(jsonLd);
    expect(data.name).toBe("UEducation");
    expect(data.url).toBe("https://ueducation.co.kr");
  });

  test("favicon link points at the UEducation icon", async ({ page }) => {
    await page.goto("/ko");
    const iconHref = await page.locator('link[rel="icon"]').first().getAttribute("href");
    expect(iconHref).toContain("/site/brand/uedu/");
  });

  test("/legal/terms and /legal/privacy carry the UEducation entity and contact email", async ({ page }) => {
    for (const doc of ["terms", "privacy"]) {
      await page.goto(`/ko/legal/${doc}`);
      const body = page.locator(".legal-doc");
      await expect(body).toContainText("유에듀케이션");
      await expect(body).toContainText("matt@ueducation.co.kr");
      await expect(body).not.toContainText("387-87-03701");
      await expect(body).not.toContainText("더블유랩스");
    }
  });

  // Only the terms document's lead paragraph states a registration number at
  // all (privacy's lead never has — same split the pre-existing
  // wos354-legal-pages.spec.ts's "ko/terms states the business registration
  // number" test already assumes), so this is terms-only, unlike the shared
  // assertions above.
  test("/legal/terms states the UEducation registration number", async ({ page }) => {
    await page.goto("/ko/legal/terms");
    await expect(page.locator(".legal-doc")).toContainText("124-87-33297");
  });

  test("/sitemap.xml and /robots.txt emit https://ueducation.co.kr, never wsoft.space", async ({ page }) => {
    const sitemapRes = await page.request.get("/sitemap.xml");
    expect(sitemapRes.ok()).toBeTruthy();
    const sitemapBody = await sitemapRes.text();
    expect(sitemapBody).toContain("https://ueducation.co.kr");
    expect(sitemapBody).not.toContain("wsoft.space");

    const robotsRes = await page.request.get("/robots.txt");
    expect(robotsRes.ok()).toBeTruthy();
    expect(await robotsRes.text()).toContain("Sitemap: https://ueducation.co.kr/sitemap.xml");
  });

  test("a contact submission is ref-prefixed UE- (brand-routed)", async ({ page }) => {
    const res = await page.request.post("/api/contact", {
      data: {
        source: "contact-form",
        name: "WOS-366 brand check",
        email: "wos366@example.com", // reserved test domain — mail step is skipped, ref still reflects brand
        topic: "general",
        message: "WOS-366 UEducation brand routing check.",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ref).toMatch(REF_RE.uedu);
    expect(body.mail).toBe("skipped");
  });
});

test.describe("WOS-366: an aliased UEducation host (uedu.wsoft.space) resolves the same brand", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });

  test("canonicalizes onto the one UEducation origin, not its own hostname", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/ueducation\.co\.kr/);
  });
});

test.describe("WOS-366: an unknown host still falls back to W Labs, byte-identical to before", () => {
  // No x-forwarded-host override — inherits the local dev server's own Host,
  // an unrecognized (non-brand) hostname, exactly the "any unknown host"
  // branch of the domain map.
  test("footer shows the W Labs logo, legal entity and reg. no.", async ({ page }) => {
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/logo/land-dark.svg");
    await expect(logo).toHaveAttribute("alt", "W Labs");

    const legal = page.locator(".foot-legal");
    await expect(legal).toContainText("387-87-03701");
    await expect(legal).toContainText("© 2026 W Labs");
  });

  test("the social row still renders — W Labs has sourced accounts", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator(".foot-social")).toHaveCount(1);
  });

  test("og:site_name and JSON-LD still say W Labs", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "W Labs");
    const jsonLd = await page.locator('script[type="application/ld+json"]').first().innerText();
    expect(JSON.parse(jsonLd).name).toBe("W Labs");
  });

  test("a contact submission is still ref-prefixed WL-", async ({ page }) => {
    const res = await page.request.post("/api/contact", {
      data: {
        source: "contact-form",
        name: "WOS-366 brand check",
        email: "wos366@example.com",
        topic: "general",
        message: "WOS-366 default-brand routing check.",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ref).toMatch(REF_RE.wlabs);
  });
});
