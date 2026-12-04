import { test, expect, type Page } from "@playwright/test";

// WOS-390: at the very bottom of the page the floating EN/KO toggle docked
// 14px above `.foot-legal` — correct until WOS-373 inserted the trust-badge
// row directly above it, which put the docked pill right on the badges
// (both sit at the footer's left edge). Re-anchoring the dock above the
// badges just moved the overlap onto the social row — the footer has no
// slot a 40px pill fits into — so the dock is gone: the footer's bottom
// padding now reserves the toggle's resting band (site.css) and the pill
// never moves. These specs pin the AC: badges fully visible at the bottom,
// toggle clear of the badges / legal block / social row / tab bar and
// still working, in ko+en across 360–430px widths.

const SCIENCE_EXCHANGE_SUPPLIER_URL =
  "https://app.scienceexchange.com/s/account/001PK00000jaFORYA2/w-labs-inc";
const DUNS_PROFILE_URL =
  "https://www.dnb.com/business-directory/company-profiles/w-labs-inc.c59e8b79321e7bd96e45de88efc12a57";

// behavior:"instant" overrides html{scroll-behavior:smooth}, same as
// wos387-contact-mobile.spec.ts — a mid-animation boundingBox read is
// exactly the flake this avoids. place() runs on scroll via rAF, so give
// it one frame before measuring.
async function scrollToBottom(page: Page) {
  await page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" as ScrollBehavior });
  });
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

type Box = { x: number; y: number; width: number; height: number };
function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function expectToggleClearOf(page: Page, selector: string) {
  const toggle = await page.locator(".lang-float").boundingBox();
  const other = await page.locator(selector).boundingBox();
  expect(toggle, ".lang-float has a box").toBeTruthy();
  expect(other, `${selector} has a box`).toBeTruthy();
  expect(overlaps(toggle!, other!), `.lang-float overlaps ${selector}`).toBe(false);
}

test.describe("WOS-390 mobile: toggle rests clear of the footer badges", () => {
  for (const width of [360, 390, 430]) {
    for (const locale of ["ko", "en"] as const) {
      test(`${locale} @ ${width}px: badges fully visible, toggle clear of badges/legal/tab bar`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`/${locale}`);
        await scrollToBottom(page);

        // AC1: both badges fully visible at the very bottom.
        const badges = page.locator("footer .trust-badges-footer");
        await expect(badges.locator("a")).toHaveCount(2);
        for (const href of [SCIENCE_EXCHANGE_SUPPLIER_URL, DUNS_PROFILE_URL]) {
          await expect(badges.locator(`a[href="${href}"] img`)).toBeInViewport({ ratio: 1 });
        }

        // AC2/AC3: toggle visible, and clear of each badge, the legal
        // block, the social row, and the tab bar pill.
        await expect(page.locator(".lang-float")).toBeVisible();
        for (const href of [SCIENCE_EXCHANGE_SUPPLIER_URL, DUNS_PROFILE_URL]) {
          await expectToggleClearOf(page, `footer .trust-badges-footer a[href="${href}"]`);
        }
        await expectToggleClearOf(page, "footer .foot-legal");
        await expectToggleClearOf(page, "footer .foot-social");
        await expectToggleClearOf(page, ".tabbar");
      });
    }
  }

  test("toggle still switches language at the very bottom", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ko");
    await scrollToBottom(page);
    await page.locator('.lang-float a[lang="en"]').click();
    await expect(page).toHaveURL(/\/en(\/|$)/);
  });
});

test.describe("WOS-390 desktop: same reserve, toggle clear of the badges", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("at the bottom the toggle is visible and off the badge row", async ({ page }) => {
    await page.goto("/ko");
    await scrollToBottom(page);
    await expect(page.locator(".lang-float")).toBeVisible();
    await expectToggleClearOf(page, "footer .trust-badges-footer");
    await expectToggleClearOf(page, "footer .foot-legal");
    await expectToggleClearOf(page, "footer .foot-social");
  });
});
