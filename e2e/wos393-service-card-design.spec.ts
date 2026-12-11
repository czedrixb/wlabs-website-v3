import { test, expect } from "@playwright/test";

// WOS-393: the Service Products design errors Karlo reported against the
// Figma source (file k0zM4LvDu8gD1uM1xJ9DKa). Three regressions in the
// WOS-392 port, each locked here:
//   1. `.spc-img` had no position:relative, so the next/image `fill` cover
//      escaped its 16/10 media box and covered the whole card — the card
//      body (tag/title/summary/foot) was invisible on every card that has
//      a cover (Home, Work list, and the posts' "Other service products").
//   2. Home's preview never emitted `.sp-home`, so the phone swipe
//      carousel + dots and the `.sp-see` spacing never applied.
//   3. The list-page heads rendered at the generic 40px --fs-h2 token;
//      Figma gives them a one-line 32px/38px h2 (24px/30px on phones),
//      a 15px Kmong link, and 12px rows (nodes 4:39, 4:296, 18:5257).

const COVER_CARD = ".sp-grid .spc:has(.spc-img img)";

async function expectCardBodyVisible(page: import("@playwright/test").Page) {
  const card = page.locator(COVER_CARD).first();
  await expect(card.locator("h3 a")).toBeVisible();
  await expect(card.locator(".foot .link")).toBeVisible();

  // The cover must stay a 16/10 media box at the top of the card, not a
  // fill over the whole card.
  const cardBox = await card.boundingBox();
  const imgBox = await card.locator(".spc-img").boundingBox();
  expect(cardBox).not.toBeNull();
  expect(imgBox).not.toBeNull();
  const ratio = imgBox!.width / imgBox!.height;
  expect(ratio).toBeGreaterThan(1.55); // 16/10 = 1.6
  expect(ratio).toBeLessThan(1.65);
  expect(imgBox!.height).toBeLessThan(cardBox!.height * 0.75);

  // And the rendered <img> itself must be clipped to that box.
  const imgElBox = await card.locator(".spc-img img").boundingBox();
  expect(imgElBox!.height).toBeLessThanOrEqual(imgBox!.height + 1);
}

test.describe("WOS-393: cards show their body, cover stays 16/10", () => {
  test("Work › Service Products grid", async ({ page }) => {
    await page.goto("/en/work/service-products");
    await expect(page.locator(".sp-grid").first().locator(".spc")).toHaveCount(11);
    await expectCardBodyVisible(page);
  });

  test("Home preview", async ({ page }) => {
    await page.goto("/en");
    await expectCardBodyVisible(page);
  });

  test("a post's Other service products row", async ({ page }) => {
    await page.goto("/en/services/ai-document-image-automation");
    await expectCardBodyVisible(page);
  });
});

test.describe("WOS-393: list heads match Figma", () => {
  test("desktop: 32px/38px one-line h2, 15px Kmong link", async ({ page }) => {
    await page.goto("/en/work/service-products");
    const h2 = page.locator(".sp-list-head .section-head h2");
    await expect(h2).toHaveCSS("font-size", "32px");
    await expect(h2).toHaveCSS("line-height", "38px");
    const h2Box = await h2.boundingBox();
    expect(h2Box!.height).toBeLessThan(45); // one line, not two

    const oursH2 = page.locator(".sp-ours .section-head h2");
    await expect(oursH2).toHaveCSS("font-size", "32px");

    await expect(page.locator(".sp-kmong")).toHaveCSS("font-size", "15px");

    // Post pages keep the regular token (40px at the default viewport).
    await page.goto("/en/services/ai-document-image-automation");
    await expect(page.locator(".prod-sec .section-head h2").first()).toHaveCSS("font-size", "40px");
  });

  test("phone: 24px/30px h2", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto("/en/work/service-products");
    const h2 = page.locator(".sp-list-head .section-head h2");
    await expect(h2).toHaveCSS("font-size", "24px");
    await expect(h2).toHaveCSS("line-height", "30px");
  });
});

test.describe("WOS-393: Home phone carousel", () => {
  test("the .sp-home grid swipes horizontally with live dots", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto("/en");
    const section = page.locator(".sp-home");
    await expect(section).toHaveCount(1);

    const grid = section.locator(".sp-grid");
    await grid.scrollIntoViewIfNeeded();
    await expect(grid).toHaveCSS("display", "flex");
    const overflow = await grid.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeGreaterThan(100); // three cards overflow the row

    const dots = section.locator(".sp-dots button");
    await expect(dots).toHaveCount(3);
    await expect(dots.first()).toBeVisible();
  });

  test("desktop keeps the 3-column grid and hides the dots", async ({ page }) => {
    await page.goto("/en");
    const section = page.locator(".sp-home");
    await expect(section.locator(".sp-grid")).toHaveCSS("display", "grid");
    await expect(section.locator(".sp-dots")).toBeHidden();
    // Figma 10:724: the See-all link sits on the grid's right edge.
    await expect(section.locator(".sp-see")).toHaveCSS("text-align", "right");
  });
});
