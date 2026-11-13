import { test, expect } from "@playwright/test";

// WOS-373: D-U-N-S Registered + Science Exchange Verified Supplier trust
// badges, footer (every page) + Company/story panel, /ko and /en, W Labs
// brand only. Both badges ship in this pass — the D-U-N-S seal image and
// profile PDF arrived from Matt on 2026-11-05 (see TrustBadges.tsx).

const SCIENCE_EXCHANGE_SUPPLIER_URL =
  "https://app.scienceexchange.com/s/account/001PK00000jaFORYA2/w-labs-inc";
// WOS-380: the dunsregistered.com lookup-site fallback was retired in favor
// of W Labs' real D&B Business Directory profile.
const DUNS_PROFILE_URL =
  "https://www.dnb.com/business-directory/company-profiles/w-labs-inc.c59e8b79321e7bd96e45de88efc12a57";

async function assertBadgeLink(badge: import("@playwright/test").Locator, href: string) {
  await expect(badge).toHaveAttribute("href", href);
  await expect(badge).toHaveAttribute("target", "_blank");
  await expect(badge).toHaveAttribute("rel", "noopener noreferrer");
  const img = badge.locator("img");
  await img.scrollIntoViewIfNeeded();
  await expect(img).toBeVisible();
  // the image actually loaded (not a broken src)
  await expect
    .poll(async () => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
    .toBe(true);
}

test.describe("WOS-373: footer trust badges", () => {
  for (const path of ["/ko", "/ko/company/story", "/ko/work", "/en", "/en/company/story"]) {
    test(`both badges render and load on ${path}`, async ({ page }) => {
      await page.goto(path);
      const row = page.locator("footer .trust-badges");
      await expect(row.locator("a")).toHaveCount(2);
      await assertBadgeLink(row.locator(`a[href="${SCIENCE_EXCHANGE_SUPPLIER_URL}"]`), SCIENCE_EXCHANGE_SUPPLIER_URL);
      await assertBadgeLink(row.locator(`a[href="${DUNS_PROFILE_URL}"]`), DUNS_PROFILE_URL);
    });
  }

  test("badge row sits between the social row and the legal block", async ({ page }) => {
    await page.goto("/ko");
    const footer = page.locator("footer .wrap");
    const order = await footer.evaluate((el) =>
      Array.from(el.children).map((c) => c.className),
    );
    const socialIdx = order.indexOf("foot-social");
    const badgesIdx = order.findIndex((c) => c.includes("trust-badges"));
    const legalIdx = order.indexOf("foot-legal");
    expect(socialIdx).toBeGreaterThanOrEqual(0);
    expect(badgesIdx).toBeGreaterThan(socialIdx);
    expect(legalIdx).toBeGreaterThan(badgesIdx);
  });

  // WOS-373: the footer's legal line now reveals the confirmed D-U-N-S
  // number instead of the old "to be added once confirmed" placeholder.
  test("legal line shows the confirmed D-U-N-S number", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator(".foot-biz")).toContainText("696568010");
    await expect(page.locator(".foot-biz")).not.toContainText("확인 후 게재");

    await page.goto("/en");
    await expect(page.locator(".foot-biz")).toContainText("696568010");
    await expect(page.locator(".foot-biz")).not.toContainText("to be added once confirmed");
  });

  // WOS-373: D-U-N-S 696568010 and the Science Exchange supplier profile
  // identify W Labs Inc., not UEducation — the badges must not render under
  // the UEducation brand. Same explicit-header idiom as
  // e2e/wos366-domain-brand.spec.ts.
  test.describe("UEducation brand (uedu.wsoft.space): no trust badges", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });

    test("footer has no trust badges", async ({ page }) => {
      await page.goto("/ko");
      await expect(page.locator("footer .trust-badges")).toHaveCount(0);
    });
  });
});

test.describe("WOS-373: Company/story panel trust badges", () => {
  for (const locale of ["ko", "en"] as const) {
    test(`both badges render on /${locale}/company/story`, async ({ page }) => {
      await page.goto(`/${locale}/company/story`);
      const row = page.locator(".trust-badges-panel");
      await expect(row.locator("a")).toHaveCount(2);
      await assertBadgeLink(row.locator(`a[href="${SCIENCE_EXCHANGE_SUPPLIER_URL}"]`), SCIENCE_EXCHANGE_SUPPLIER_URL);
      await assertBadgeLink(row.locator(`a[href="${DUNS_PROFILE_URL}"]`), DUNS_PROFILE_URL);
    });
  }

  test("sits after the values grid and before the partnership CTA", async ({ page }) => {
    await page.goto("/ko/company/story");
    const panel = page.locator("#panel-story");
    const order = await panel.evaluate((el) =>
      Array.from(el.children).map((c) => c.className),
    );
    const valuesIdx = order.indexOf("values");
    const badgesIdx = order.findIndex((c) => c.includes("trust-badges"));
    const ctaIdx = order.findIndex((c) => c.includes("cta-panel"));
    expect(valuesIdx).toBeGreaterThanOrEqual(0);
    expect(badgesIdx).toBeGreaterThan(valuesIdx);
    expect(ctaIdx).toBeGreaterThan(badgesIdx);
  });

  // WOS-341-style AC: no layout overflow on mobile/tablet/desktop.
  for (const [device, viewport] of [
    ["pc", { width: 1440, height: 900 }],
    ["tablet", { width: 834, height: 1194 }],
    ["mobile", { width: 390, height: 844 }],
  ] as const) {
    test(`trust badges row lays out without overflow on ${device}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/ko/company/story");
      await page.locator(".trust-badges-panel").scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.locator(".trust-badges-panel").screenshot({
        path: `e2e/screenshots/wos373-trust-badges-${device}.png`,
      });
    });
  }
});
