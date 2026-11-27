import { test, expect } from "@playwright/test";

// WOS-336: Home's two previously missing v3 sections — the products 3-card
// preview (index.html:2313-2342) and the closing "다음 단계" CTA panel
// (:2424-2435) — plus the sprite-backed watermark the Company partnership
// panel was missing. Covers only these additions (per the global testing
// policy's "focus only on the changes").

test.describe("home products preview + closing CTA", () => {
  test("ko: the products preview renders three cards between services and projects", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.getByRole("heading", { name: "현장의 문제에서 출발한 세 가지 제품." })).toBeVisible();

    // WOS-383: still three cards (HOME_PRODUCT_ORDER, content.ts), but WIZ
    // Assistant/BrainArch moved to Work-only and the trio is now
    // UNDULIX (renamed from SkinArch) / Willy / 우리家.
    const cards = page.locator(".cards .card");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0).getByRole("link", { name: "UNDULIX" })).toHaveAttribute("href", "/ko/products/skinarch");
    await expect(cards.nth(1).getByRole("link", { name: "Willy" })).toHaveAttribute("href", "/ko/products/willy");
    await expect(cards.nth(2).getByRole("link", { name: "우리家" })).toHaveAttribute("href", "/ko/products/familytree");
    // UNDULIX keeps its Research-use-only badge; Willy carries the
    // In-development chip instead (same .ruo pill shape, site.css).
    await expect(cards.nth(0).locator(".ruo.chip-dev")).toHaveCount(0);
    await expect(cards.nth(0).locator(".ruo")).toBeVisible();
    await expect(cards.nth(1).locator(".ruo.chip-dev")).toBeVisible();
    await expect(cards.nth(2).locator(".ruo")).toHaveCount(0);
    await expect(cards.nth(0).locator(".foot .small")).toHaveText("가격은 문의");
    await expect(cards.nth(1).locator(".foot .small")).toHaveText("In development");
    await expect(cards.nth(2).locator(".foot .small")).toHaveText("가격은 문의");
    // "See all products →" link, added alongside the trio (README item 5).
    await expect(page.locator('.sp-ctas a[href="/ko/work/products"]')).toBeVisible();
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

  test("en: the products preview and CTA panel translate", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { name: "Three products that started with a real problem." })).toBeVisible();
    await expect(page.locator(".cta-panel").getByText("Next step")).toBeVisible();
  });

  test("company story: the partnership panel now carries the v3 watermark", async ({ page }) => {
    await page.goto("/ko/company/story");
    const panel = page.locator(".cta-panel.on-navy");
    await expect(panel.locator('svg.wmark use[href="#logo-icon-white"]')).toHaveCount(1);
    await expect(panel.locator('[data-contact="partnership"]')).toBeVisible();
  });
});
