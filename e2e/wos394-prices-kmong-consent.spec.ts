import { test, expect, type Page } from "@playwright/test";

// WOS-394 (WOS-391 revisions, Matt via Karlo, 11 Dec 2026):
//   1. No price, "VAT", or kmong.com link anywhere on Home, the Service
//      Products list, or any of the 11 service product pages — the card
//      foot keeps only "Details →", the hero keeps Delivery + Packages,
//      the packages section is just "Packages", and the only CTA is
//      "Inquire about this package" (WOS-391 comment 47869).
//   2. The Project Inquiry card's consent checkboxes are visible on the
//      light card — white with the light-ground 1.5px edge when unchecked,
//      teal when checked, box level with the first label line — while the
//      navy slide-up sheet keeps the navy checkbox style (comment 47876).

// Keep in sync with content.wos392.ts's SP_SLUG (11 products).
const SP_SLUGS = [
  "ai-document-image-automation",
  "ai-agent-company-records",
  "ai-family-tree-jokbo",
  "pharma-sfe-crm",
  "ai-news-style-stories",
  "ai-travel-planner",
  "b2b-marketing-content-automation",
  "ai-translation-management",
  "ai-food-calorie-analysis",
  "ai-customer-intake-portal",
  "ai-social-posts-branch-stories",
];

async function expectNoPricesOrKmong(page: Page, path: string) {
  await page.goto(path);
  const text = await page.evaluate(() => document.body.innerText);
  expect(text, `${path} shows a ₩ price`).not.toContain("₩");
  expect(text, `${path} mentions VAT`).not.toMatch(/VAT/);
  expect(text, `${path} mentions Kmong`).not.toMatch(/kmong|크몽/i);
  expect(text, `${path} shows the 시작가 label`).not.toContain("시작가");
  const kmongLinks = await page.locator('a[href*="kmong.com"]').count();
  expect(kmongLinks, `${path} links to kmong.com`).toBe(0);
}

test.describe("WOS-394: no prices, no VAT, no Kmong links", () => {
  test("Home (en + ko)", async ({ page }) => {
    await expectNoPricesOrKmong(page, "/en");
    await expectNoPricesOrKmong(page, "/ko");
  });

  test("Service Products list (en + ko)", async ({ page }) => {
    await expectNoPricesOrKmong(page, "/en/work/service-products");
    await expectNoPricesOrKmong(page, "/ko/work/service-products");
    // Card foot keeps only the right-aligned Details link.
    await page.goto("/en/work/service-products");
    const foot = page.locator(".sp-grid .spc .foot").first();
    await expect(foot.locator(".link")).toBeVisible();
    await expect(foot.locator(".small")).toHaveCount(0);
  });

  for (const slug of SP_SLUGS) {
    test(`post /en/services/${slug}`, async ({ page }) => {
      await expectNoPricesOrKmong(page, `/en/services/${slug}`);
      // Hero: Delivery + Packages only (no From, no Pricing), one CTA.
      await expect(page.locator(".sp-meta > div")).toHaveCount(2);
      await expect(page.locator(".sp-hero .cta a")).toHaveCount(1);
      await expect(page.getByRole("link", { name: "Inquire about this package" }).first()).toBeVisible();
    });
  }

  test("post pages in Korean (spot check, live + draft)", async ({ page }) => {
    await expectNoPricesOrKmong(page, "/ko/services/ai-document-image-automation");
    await expectNoPricesOrKmong(page, "/ko/services/ai-food-calorie-analysis");
  });

  test('packages section is labelled "Packages", tiers carry no price row', async ({ page }) => {
    await page.goto("/en/services/ai-document-image-automation");
    await expect(page.locator("section.prod-sec:has(.sp-pk) .section-head .eyebrow")).toHaveText("Packages");
    await expect(page.locator(".sp-tier")).toHaveCount(3);
    await expect(page.locator(".sp-price")).toHaveCount(0);
  });

  test("nothing new appears at phone width (list + post, 375px)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoPricesOrKmong(page, "/en/work/service-products");
    await expectNoPricesOrKmong(page, "/en/services/ai-document-image-automation");
  });
});

const WHITE = "rgb(255, 255, 255)";
// Token values from the WOS-336 re-theme block (the second :root in
// site.css), which is what actually paints the site today.
const TEAL = "rgb(20, 108, 161)"; // --teal:#146CA1
const LINE_STRONG = "rgba(24, 39, 49, 0.3)"; // the 1.5px edge comment 47876 prescribes
const NAVY_CHECK_BG = "rgba(255, 255, 255, 0.08)"; // .sheet .check navy fill

async function expectVisibleConsentBoxes(page: Page, path: string) {
  await page.goto(path);
  const box = page.locator("#c-privacy");
  await box.scrollIntoViewIfNeeded();
  await expect(box).toHaveCSS("background-color", WHITE);
  await expect(box).toHaveCSS("border-color", LINE_STRONG);
  // Declared 1.5px (base .check rule) — Chromium floors the used border
  // width to whole device pixels at DPR 1, so computed may read "1px".
  await expect(box).toHaveCSS("border-top-width", /^1(\.5)?px$/);
  await expect(box).toHaveCSS("border-top-style", "solid");
  await expect(page.locator("#c-marketing")).toHaveCSS("background-color", WHITE);

  // Checked keeps the teal fill.
  await box.check();
  await expect(box).toHaveCSS("background-color", TEAL);
  await expect(box).toHaveCSS("border-color", TEAL);

  // The box stays level with the FIRST line of its label, not centred on
  // the wrapped block (`align-items:start`).
  const marketing = page.locator("#c-marketing");
  const inputBox = (await marketing.boundingBox())!;
  const labelSpan = (await page.locator('label.check:has(#c-marketing) > span').boundingBox())!;
  expect(Math.abs(inputBox.y - labelSpan.y)).toBeLessThanOrEqual(4);
}

test.describe("WOS-394: consent checkboxes visible on the inquiry card", () => {
  test("desktop, EN and KO", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await expectVisibleConsentBoxes(page, "/en/contact");
    await expectVisibleConsentBoxes(page, "/ko/contact");
  });

  test("375px, EN and KO", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await expectVisibleConsentBoxes(page, "/en/contact");
    await expectVisibleConsentBoxes(page, "/ko/contact");
  });

  test("the navy slide-up sheet keeps its navy checkbox style", async ({ page }) => {
    await page.goto("/en/contact");
    await page.locator("[data-contact]").first().click();
    await expect(page.locator("#sheet")).toBeVisible();
    await expect(page.locator("#s-privacy")).toHaveCSS("background-color", NAVY_CHECK_BG);
  });
});
