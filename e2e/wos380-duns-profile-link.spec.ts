import { test, expect } from "@playwright/test";

// WOS-380: the D-U-N-S badge (footer + Company/story panel) and the footer
// legal line's D-U-N-S number now both open W Labs' public D&B Business
// Directory profile, replacing WOS-373's dunsregistered.com lookup-site
// fallback. W Labs brand only — same gating as WOS-373's trust badges.
const DUNS_PROFILE_URL =
  "https://www.dnb.com/business-directory/company-profiles/w-labs-inc.c59e8b79321e7bd96e45de88efc12a57";

async function assertExternalLink(link: import("@playwright/test").Locator, href: string) {
  await expect(link).toHaveAttribute("href", href);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
}

test.describe("WOS-380: D-U-N-S badge links to the D&B profile", () => {
  for (const path of ["/ko", "/en"]) {
    test(`footer badge opens the D&B profile on ${path}`, async ({ page }) => {
      await page.goto(path);
      const badge = page.locator(`footer .trust-badges a[href="${DUNS_PROFILE_URL}"]`);
      await assertExternalLink(badge, DUNS_PROFILE_URL);
    });
  }

  for (const path of ["/ko/company/story", "/en/company/story"]) {
    test(`Company/story panel badge opens the D&B profile on ${path}`, async ({ page }) => {
      await page.goto(path);
      const badge = page.locator(`.trust-badges-panel a[href="${DUNS_PROFILE_URL}"]`);
      await assertExternalLink(badge, DUNS_PROFILE_URL);
    });
  }
});

test.describe("WOS-380: footer legal-line D-U-N-S number links to the D&B profile", () => {
  test("Korean legal line links the D-U-N-S number", async ({ page }) => {
    await page.goto("/ko");
    const link = page.locator(`.foot-biz a[href="${DUNS_PROFILE_URL}"]`);
    await assertExternalLink(link, DUNS_PROFILE_URL);
    await expect(link).toHaveText("D-U-N-S® 696568010");
    await expect(link).toHaveAttribute("aria-label", /./);
  });

  test("English legal line links the D-U-N-S number", async ({ page }) => {
    await page.goto("/en");
    const link = page.locator(`.foot-biz a[href="${DUNS_PROFILE_URL}"]`);
    await assertExternalLink(link, DUNS_PROFILE_URL);
    await expect(link).toHaveText("D-U-N-S® 696568010");
    await expect(link).toHaveAttribute("aria-label", /./);
  });

  // AC: aria-label/alt text is updated in both languages — assert they're
  // not just present but actually different per locale.
  test("the legal-line link's aria-label differs between ko and en", async ({ page }) => {
    await page.goto("/ko");
    const koLabel = await page
      .locator(`.foot-biz a[href="${DUNS_PROFILE_URL}"]`)
      .getAttribute("aria-label");

    await page.goto("/en");
    const enLabel = await page
      .locator(`.foot-biz a[href="${DUNS_PROFILE_URL}"]`)
      .getAttribute("aria-label");

    expect(koLabel).toBeTruthy();
    expect(enLabel).toBeTruthy();
    expect(koLabel).not.toEqual(enLabel);
  });

  // WOS-373's dunsregistered.com fallback is retired — it must not linger
  // anywhere in the rendered page.
  for (const path of ["/ko", "/en"]) {
    test(`no stale dunsregistered.com link remains on ${path}`, async ({ page }) => {
      await page.goto(path);
      const html = await page.content();
      expect(html).not.toContain("dunsregistered.com");
    });
  }

  // WOS-380 AC: not shown/linked on the UEducation brand.
  test.describe("UEducation brand (uedu.wsoft.space): no D&B link", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });

    test("no trust badges and no D&B link anywhere on the page", async ({ page }) => {
      await page.goto("/ko");
      // UEducation renders an entirely different footer (no Footer.tsx /
      // .foot-biz on this brand at all, confirmed by inspection) — so this
      // asserts the D&B link and the trust badges are absent outright,
      // rather than assuming .foot-biz exists unlinked.
      await expect(page.locator("footer .trust-badges")).toHaveCount(0);
      await expect(page.locator(`a[href*="dnb.com"]`)).toHaveCount(0);
    });
  });

  // No layout overflow now that the legal line carries an inline link.
  for (const [device, viewport] of [
    ["pc", { width: 1440, height: 900 }],
    ["mobile", { width: 390, height: 844 }],
  ] as const) {
    test(`legal line lays out without overflow on ${device}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/ko");
      await page.locator(".foot-biz").scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.locator(".foot-biz").screenshot({
        path: `e2e/screenshots/wos380-duns-legal-line-${device}.png`,
      });
    });
  }
});
