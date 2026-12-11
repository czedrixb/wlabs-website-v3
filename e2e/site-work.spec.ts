import { test, expect } from "@playwright/test";

// WOS-332: Work's segmented panels, replacing the WOS-314 stub (a bare
// <h1> echoing the segment label). Each segment is a real route (SegNav),
// not a client-side tab.
//
// WOS-392: Services and Products merged into one Service Products panel —
// ServiceDetail's 5 svc-detail articles and ProductCard's standalone
// 5-product grid are both retired (the components stay in the tree,
// unreferenced, per that ticket's plan). This file's "services panel" and
// "products panel" describe blocks below were the old panels' own
// coverage; they're replaced with the merged panel's equivalent here, and
// e2e/wos392-service-products.spec.ts carries the rest of that panel's
// coverage (the 11 service-product cards, the Work ↔ Home link, the post
// template). The "cases panel" block is untouched by WOS-392.

test.describe("work: service products panel", () => {
  test("SegNav marks Service Products active and links to Projects", async ({ page }) => {
    await page.goto("/ko/work/service-products");
    await expect(page.locator('.seg a[aria-current="page"]')).toHaveText("서비스 상품");
    await page.locator(".seg a", { hasText: "프로젝트" }).click();
    await expect(page).toHaveURL(/\/ko\/work\/cases$/);
  });

  test("the 'Our products' row's card links resolve to the product detail page", async ({ page }) => {
    await page.goto("/ko/work/service-products");
    await page.locator(".sp-ours-row .card", { hasText: "UNDULIX" }).getByRole("link", { name: "UNDULIX" }).click();
    await expect(page).toHaveURL(/\/ko\/products\/skinarch$/);
  });
});

test.describe("work: cases panel", () => {
  test("renders all 8 projects (unlimited, unlike the Home strip) with a live count", async ({ page }) => {
    await page.goto("/ko/work/cases");
    await expect(page.locator(".pgrid .pcard")).toHaveCount(8);
    // Scoped to main: SiteChrome also mounts the toast, a page-level
    // role="status" singleton (WOS-336), so a bare [role=status] is ambiguous.
    await expect(page.locator('main [role="status"]')).toContainText("8");
  });

  test("filtering to one category updates both the grid and the count", async ({ page }) => {
    await page.goto("/ko/work/cases");
    await page.locator(".filters-track").getByRole("button", { name: "교육 & 학습" }).click();
    await expect(page.locator(".pgrid .pcard")).toHaveCount(2);
    await expect(page.locator('main [role="status"]')).toContainText("2");
  });
});

test.describe("work: /en translates", () => {
  test("service-products and cases render English copy", async ({ page }) => {
    await page.goto("/en/work/service-products");
    await expect(page.locator(".sp-ours-row .card").first()).toContainText("Imaging");

    await page.goto("/en/work/cases");
    await expect(page.locator(".pgrid .pcard")).toHaveCount(8);
  });
});
