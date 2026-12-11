import { test, expect } from "@playwright/test";

// WOS-336: Home's two previously missing v3 sections — the products 3-card
// preview (index.html:2313-2342) and the closing "다음 단계" CTA panel
// (:2424-2435) — plus the sprite-backed watermark the Company partnership
// panel was missing. Covers only these additions (per the global testing
// policy's "focus only on the changes").

test.describe("home products preview + closing CTA", () => {
  // WOS-392: replaced by the Service Products preview (3 cards from the
  // handoff's homeFeatured, plus a "See all 11" link) — the old trio
  // (UNDULIX/Willy/우리家) moved into Work's "Our products" row instead.
  // Full coverage of the new section is
  // e2e/wos392-service-products.spec.ts; this just keeps this file's own
  // "between services and projects" placement check current. The product
  // copy itself is now a real Korean translation
  // (content.wos392.serviceProducts.ko.json), not English carried over.
  test("ko: the service products preview renders three cards above the project strip", async ({ page }) => {
    await page.goto("/ko");
    // WOS-394: heading reworded — no price wording anywhere.
    await expect(page.getByRole("heading", { name: "범위가 정해진 서비스 상품." })).toBeVisible();

    const cards = page.locator(".sp-grid .spc");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0).getByRole("link", { name: /문서와 이미지를 위한 맞춤 AI 자동화/ }).first()).toHaveAttribute(
      "href",
      "/ko/services/ai-document-image-automation",
    );
    await expect(page.locator('a[href="/ko/work/service-products"]', { hasText: "모두 보기" })).toBeVisible();
  });

  test("ko: the closing CTA panel renders with watermark and sheet triggers", async ({ page }) => {
    await page.goto("/ko");
    const panel = page.locator(".cta-panel.on-navy");
    await expect(panel).toHaveCount(1);
    await expect(panel.getByText("다음 단계")).toBeVisible();
    // The watermark resolves against the LogoSprite symbol.
    await expect(panel.locator('svg.wmark use[href="#logo-icon-white"]')).toHaveCount(1);
    await expect(panel.locator('[data-contact="general"]')).toBeVisible();
    await expect(panel.locator('[data-contact="newsletter"]')).toBeVisible();
    // The sprite itself is mounted once, page-level (also fixes the hero
    // dp-mark's previously dangling <use>).
    await expect(page.locator("symbol#logo-icon-white")).toHaveCount(1);
    await expect(page.locator("symbol#logo-icon-black")).toHaveCount(1);
  });

  test("en: the service products preview and CTA panel translate", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { name: "Service products with a set scope." })).toBeVisible();
    await expect(page.locator(".cta-panel").getByText("Next step")).toBeVisible();
  });

  test("company story: the partnership panel now carries the v3 watermark", async ({ page }) => {
    await page.goto("/ko/company/story");
    const panel = page.locator(".cta-panel.on-navy");
    await expect(panel.locator('svg.wmark use[href="#logo-icon-white"]')).toHaveCount(1);
    await expect(panel.locator('[data-contact="partnership"]')).toBeVisible();
  });
});
