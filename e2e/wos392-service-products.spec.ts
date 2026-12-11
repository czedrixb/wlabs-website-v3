import { test, expect } from "@playwright/test";

// WOS-392: Service Products on wlabs.space — the Work tab merge, Home's
// preview section, and the single reusable post template. Scoped to this
// change only, per the handoff (handoff-service-products-2026-12-10.zip,
// WOS-391 design ticket; revised 11 Dec for WOS-394 — no prices and no
// links to Kmong anywhere, so the post's only CTA is the inquiry button).

test.describe("WOS-392: Work › Service Products panel", () => {
  test("renders 11 cards and both legacy tabs redirect there", async ({ page }) => {
    await page.goto("/en/work/service-products");
    await expect(page.locator(".sp-grid").first().locator(".spc")).toHaveCount(11);
    // Two tabs now, not three.
    await expect(page.getByRole("link", { name: "Service Products", exact: false }).first()).toBeVisible();

    const toServices = await page.goto("/en/work/services");
    expect(toServices?.status()).toBe(200);
    expect(page.url()).toContain("/en/work/service-products");

    const toProducts = await page.goto("/en/work/products");
    expect(toProducts?.status()).toBe(200);
    expect(page.url()).toContain("/en/work/service-products");
  });

  test("the merged panel still surfaces the 5 existing products", async ({ page }) => {
    await page.goto("/en/work/service-products");
    await expect(page.locator(".sp-ours-row .card")).toHaveCount(5);
    await expect(page.getByRole("link", { name: "Willy", exact: false })).toBeVisible();
  });
});

test.describe("WOS-392: Home › Service Products preview", () => {
  test("shows 3 cards and a see-all link", async ({ page }) => {
    await page.goto("/en");
    const grid = page.locator(".sp-grid").first();
    await expect(grid.locator(".spc")).toHaveCount(3);
    await expect(page.getByRole("link", { name: /See all 11 service products/i })).toBeVisible();
  });
});

test.describe("WOS-392: service product post", () => {
  test("a live product renders every section with the inquiry CTA as its only button", async ({ page }) => {
    await page.goto("/en/services/ai-document-image-automation");
    await expect(page.locator("h1")).toHaveText(/Custom AI automation/);
    await expect(page.getByRole("link", { name: "Inquire about this package" }).first()).toBeVisible();
    // WOS-394: no Kmong links anywhere — the hero and closing CTA carry
    // only the inquiry button.
    await expect(page.locator('a[href*="kmong.com"]')).toHaveCount(0);

    // Packages — three tiers, Premium carries the gold treatment.
    await expect(page.locator(".sp-tier")).toHaveCount(3);
    await expect(page.locator(".sp-tier.is-premium")).toHaveCount(1);

    // How it works — 8 steps for this product (vs. 5 on most others).
    await expect(page.locator(".sp-steps .step")).toHaveCount(8);

    // FAQ accordion — the first question starts open (confirmed against
    // the Figma file, which shows item 1 expanded by default on a service
    // post, unlike Home/Contact's FAQ which opens fully collapsed), one
    // open at a time.
    const faqItems = page.locator(".sp-faq2-list.pfaq2 .sp-faq2-item");
    await expect(faqItems).toHaveCount(5);
    await expect(faqItems.first()).toHaveClass(/is-open/);
    await faqItems.nth(1).locator(".sp-faq2-q").click();
    await expect(faqItems.nth(1)).toHaveClass(/is-open/);
    await expect(faqItems.first()).not.toHaveClass(/is-open/);

    // The +/- mark is 16px (WOS-392 handoff item 4).
    const markBox = await faqItems.first().locator(".sp-faq2-mark").boundingBox();
    expect(markBox?.width).toBeCloseTo(16, 0);

    // Related + other service products.
    await expect(page.locator(".sp-grid").last().locator(".spc")).toHaveCount(3);
  });

  test("a draft product carries no Kmong link either", async ({ page }) => {
    await page.goto("/en/services/ai-food-calorie-analysis");
    await expect(page.getByRole("link", { name: "Inquire about this package" }).first()).toBeVisible();
    await expect(page.locator('a[href*="kmong.com"]')).toHaveCount(0);
  });

  test("Inquire opens the contact sheet in place — no navigation to /contact", async ({ page }) => {
    await page.goto("/en/services/ai-document-image-automation");
    await page.getByRole("link", { name: "Inquire about this package" }).first().click();
    const sheet = page.locator("#sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".dd-btn")).toContainText(/AI/);
    // The trigger is a plain <a>, not next/link — Link runs router.push from
    // its own onClick before the sheet's document-level preventDefault can
    // stop it, which used to navigate the page under the sheet to /contact
    // (breaking the sheet's own "without leaving what you were reading").
    await expect(page).toHaveURL(/\/en\/services\/ai-document-image-automation$/);
  });

  test("no console errors and no horizontal scroll, desktop and mobile", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en/work/service-products");
    await page.goto("/en/services/ai-document-image-automation");
    let scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    let clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/en/work/service-products");
    await page.goto("/en/services/ai-document-image-automation");
    scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);

    expect(errors).toEqual([]);
  });
});

test.describe("WOS-392: sticky breadcrumbs on the service post", () => {
  test("the crumb band stays pinned under the header while the page scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en/services/ai-document-image-automation");
    const crumbs = page.locator(".crumbs-sticky");
    await expect(crumbs).toBeVisible();
    const before = await crumbs.boundingBox();
    await page.mouse.wheel(0, 900);
    const after = await crumbs.boundingBox();
    expect(before?.y).toBeCloseTo(after?.y ?? -1, 0);
  });

  test("on phones the current crumb ellipsises to one line", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/en/services/ai-document-image-automation");
    const current = page.locator(".crumbs-sticky > b");
    const box = await current.boundingBox();
    // One line: height stays close to a single line of 12px/1.4 text.
    expect(box?.height ?? 999).toBeLessThan(26);
  });
});

test.describe("WOS-392: inquiry topic dropdown", () => {
  test("opens below the field, supports keyboard selection, and keeps the hidden select in sync", async ({ page }) => {
    await page.goto("/en/contact");
    // The sheet isn't open on a fresh /contact visit on desktop — trigger it.
    await page.locator("[data-contact]").first().click();
    await expect(page.locator("#sheet")).toBeVisible();

    const ddBtn = page.locator("#sheet .dd-btn");
    await ddBtn.click();
    // Measured AFTER the click, not before — the sheet's own entrance
    // transition can still be settling at click time, which would make a
    // pre-click measurement stale and the position assertion flaky.
    const field = await ddBtn.boundingBox();
    const list = page.locator("#sheet .dd-list");
    await expect(list).toBeVisible();
    const listBox = await list.boundingBox();
    expect(listBox?.y ?? 0).toBeGreaterThan((field?.y ?? 0) + (field?.height ?? 0));

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(list).toBeHidden();
    await expect(page.locator("#s-topic")).not.toHaveValue("");
  });
});
